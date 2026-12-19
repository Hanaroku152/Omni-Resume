// Compare a conservative normal form of the two phrasings. Content tokens stay
// ordered, so references, roles, conditions and metric/value pairs cannot swap.
export function compactRewrite(source: string, draft: string) {
  if (
    !draft ||
    draft === source ||
    draft.length > source.length + 4 ||
    /[\[\]【】<>\x60*{}]|待填|待补/.test(draft)
  )
    return false;
  // Punctuation or spaces between numbers can be significant (8, 16 vs 816).
  const values = (s: string) => s.match(/\d+(?:\.\d+)?/g)?.join("|");
  if (values(source) !== values(draft)) return false;
  const normalize = (text: string) =>
    text
      .trim()
      .replace(/^(?:在此过程中|在这一过程中|在本项目中|在该项目中)[，,]/, "")
      .replace(/^在([^，。；]{2,16})(?:中|上)[，,]我负责/, "负责$1")
      .replace(
        /^(?:本人|我)(?=负责|参与|完成|实现|使用|采用|基于|设计|开发)/,
        "",
      )
      .replace(
        /(?:负责|完成|实现|使用|采用|设计|开发|参与|支持|提供)了/g,
        (m) => m.slice(0, -1),
      )
      .replace(/相关(?:的)?(功能|页面|模块|接口)/g, "$1")
      .replace(
        /(开发|维护|测试|优化|设计|编写|实现|处理|部署)(?:相关)?工作(?=[。，；]|$)/g,
        "$1",
      )
      .replace(
        /对([^，。；]{2,32}?)进行(?:了)?(优化|去重|测试|处理|校验|分析|验证|改造|重构|压缩|拆分|排查)/g,
        "$1$2",
      )
      .replace(/(去重|校验|压缩)处理/g, "$1")
      .replace(
        /(接口|页面|功能|模块|数据|系统|请求|回调|服务|工具|文件|用例|缓存|链路|事件|重复)的/g,
        "$1",
      )
      .replace(/以及/g, "和")
      .replace(/[，；。,\s]/g, "");
  const reduced = normalize(source);
  return reduced.length >= 5 && reduced === normalize(draft);
}

// A review may identify an unsupported conclusion but suggest new, unverified
// procedures. Only offer the verbatim observation, never those procedures.
export function observedOnly(original: string, action: string) {
  if (!/删去|删除|去掉|去除|收窄|限定|只保留|仅保留|暂不|移除/.test(action))
    return;
  const split = original.match(
    /^(.{8,})[，；。]((?:由此|据此|因此|从而)?(?:证明|表明|保证|确保|说明|确认|认为|可见|直接带动|足以说明)[^，；。]+)。?$/,
  );
  if (
    !split ||
    /未|并非|不能|不代表|无法|尚|仅|只适用|但是|前提|条件|局限|范围|暂时|限于|\d/.test(
      split[2],
    ) ||
    /^(?:若|如|计划|预计|目标)/.test(split[1])
  )
    return;
  return split[1] + "。";
}

// Restore all emphasis or decline the suggestion. Never guess between duplicates.
export function restoreCompact(source: string, draft: string) {
  const plain = source.replace(/\*\*([^*\n]+)\*\*/g, "$1");
  if (!compactRewrite(plain, draft) && observedOnly(plain, "收窄") !== draft)
    return;
  let start = 0,
    out = "";
  for (const match of source.matchAll(/\*\*([^*\n]+)\*\*/g)) {
    const i = draft.indexOf(match[1]);
    if (i < start || draft.lastIndexOf(match[1]) !== i) return;
    out += draft.slice(start, i) + match[0];
    start = i + match[1].length;
  }
  return out + draft.slice(start);
}
