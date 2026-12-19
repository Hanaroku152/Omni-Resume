export function reversedConditions(text: string, source: string) {
  // Reject reversed comparisons only when both conditions can be located
  // on opposite sides of a before/after boundary in the cited source.
  const pairs =
    /前后分别(?:在|用|采用|是|使用|为)?([\p{L}\d]{2,12}?)(?:和|与|、)([\p{L}\d]{2,12})|前(?:在|用|采用|是|使用|为)([^，。；]{2,18})[，；][^，。；]{0,8}?后(?:在|用|采用|是|使用|为)([^，。；]{2,18})/gu;
  for (const match of text.matchAll(pairs)) {
    const first = match[1] || match[3],
      second = match[2] || match[4];
    for (const comparison of source.matchAll(
      /前(?:在|用|采用|是|使用|为)?([^。；]{2,45}?)后(?:在|用|采用|是|使用|为)?([^。；]{2,45})/gu,
    )) {
      const [, before, after] = comparison;
      const exclusive = (token: string, own: string, other: string) => {
        for (let n = 2; n <= token.length; n++) {
          if (
            own.includes(token.slice(0, n)) &&
            !other.includes(token.slice(0, n))
          )
            return true;
        }
        return false;
      };
      if (exclusive(first, after, before) && exclusive(second, before, after))
        return true;
    }
  }
  return false;
}

// Compare only adjacent statements describing a feature and a time split.
// This is a question about the cut-off, never a finding of actual leakage.
export function windowCheck(points: string[]) {
  const split =
    /(?:按|基于).{0,8}(?:时间|日期|先后|月份).{0,5}(?:切分|划分)|(?:最后|末尾|最近).{1,6}(?:天|日|周|月).{0,4}(?:验证|测试|留出)集/;
  const aggregate =
    /(?:全量|全周期|全时段|整月|整周|全年|全表).{0,35}(?:特征|画像|偏好)/;
  const guarded =
    /(?:截止|截至|之前|历史窗口|逐日回溯|仅用历史|只用历史|曝光前|预测前|不含未来|不含验证|上(?:一|个)月|上周|未使用|不使用|避免|另一|另一个)/;
  for (const [i, point] of points.entries()) {
    if (!aggregate.test(point)) continue;
    for (const j of [i, i - 1, i + 1]) {
      if (
        !points[j] ||
        !split.test(points[j]) ||
        guarded.test(point + points[j])
      )
        continue;
      return [...new Set([i, j])];
    }
  }
}

// Ignore unrelated neighbouring experiments. Only an explicit continuation
// can provide extra evidence for the local fallback. Broader links are for the model.
export function conflictsWithText(
  message: string,
  points: string[],
  idx: number,
) {
  const here = points[idx] ?? "";
  const previous = points[idx - 1] ?? "",
    next = points[idx + 1] ?? "";
  const continuation =
    /^(?:本次|同一|此次|上述|该轮|这轮|该项|该实验|本轮|其中|尚未上线|暂未上线)/;
  const context = [
    continuation.test(here) ? previous : "",
    here,
    continuation.test(next) ? next : "",
  ].join("。");
  if (reversedConditions(message, here)) return true;
  if (
    /(?:未上线|未发布|未部署|仅离线|未做线上)/.test(context) &&
    !/(?:已经|已在|正式)上线/.test(context) &&
    /(?:已上线并|线上[A-Za-z\u4e00-\u9fa5 ]{0,8}(?:已经|已)(?:提升|增长|提高|改善)|已在生产环境验证)/i.test(
      message,
    )
  )
    return true;
  if (
    /(?:未说明|没有说明|未交代|缺少|未提供).{0,4}并发(?:数|量)/.test(message) &&
    /并发(?:数|量)?(?:为|是|[:：])?\s*\d+|\d+\s*(?:路)?并发/.test(context) &&
    !/峰值|范围|如何|上限|是否|不同|变化/.test(message)
  )
    return true;
  const group = message.match(
    /(?:没有|未)(?:说明|交代).{0,5}(同一[\u4e00-\u9fa5]{1,8})是否跨/,
  )?.[1];
  if (
    group &&
    previous.includes(group) &&
    /(?:归入|放入|留在).{0,5}同一(?:集合|分区|集)/.test(previous) &&
    /(?:测试集|验证集)/.test(here) &&
    !/另|其他|不同/.test(here)
  )
    return true;
  if (
    /(?:没有|未)(?:说明|交代).{0,12}是否跨/.test(message) &&
    /同一.{1,12}(?:归入|放入|留在).{0,5}同一(?:集合|分区|集)/.test(context)
  )
    return true;
  return false;
}
