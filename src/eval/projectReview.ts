import { originalQuote } from "./anchors";
import { pointRole } from "./structure";

export const projectGuide =
  '每条 kind 为项目或开源贡献的 review 内必须同时返回 "project":{"levels":[2,2,1,2,1,0],"method":[0,"本人做法原文"],"test":null,"impact":null}。' +
  "六项固定顺序为问题价值、技术深度、设计取舍、本人贡献、验证质量、实际价值。逐项独立选整数等级：0无依据，1笼统或照做，2具体常规，3有约束且处理扎实，4有深入证据，5罕见且可复核。理由写在对应M项的assessment里，不输出等级到评语。" +
  "标尺：独立解决明确故障且有相同条件对照或异常回放，通常为[3,3,3,3,3,2]；兼顾边界或代价并验证可到4；重复调用现成API、缺少验证通常为[1,1,0,1,0,0]。以最有说服力的本人任务为准，method、test、impact分别摘其实现、验证结果、实际收益的[正文下标,连续唯一原文6至48字]，无则null且对应项为0。验证有效且解决原问题可给实际价值2并引用结果，不能据此推断业务收益。没有可靠验证深度最多2；限定条件下复现故障并回归也算强验证。测试条件改变、数据泄漏或重复用调试集不能证明改进。交付≠验证，合并仅能说明采纳。目标、技术名词、项目名、Stars、主导自称不证明难度或效果。按项目实际涉及的技术领域评，不受应聘方向、阶段、文风、栏目或其他项目影响。";

type Span = { point: number; quote: string };
export type ProjectReview = {
  levels: number[];
  method: Span;
  test?: Span;
  impact?: Span;
};

// Resolve once against the masked packet and again after attribution. Never
// search other entries to recover a missing citation.
export function projectReview(
  raw: unknown,
  points: string[],
): ProjectReview | undefined {
  if (!raw || typeof raw !== "object") return;
  const { levels, method, test, impact } = raw as Record<string, unknown>;
  if (
    !Array.isArray(levels) ||
    levels.length !== 6 ||
    !levels.every((n) => Number.isInteger(n) && n >= 0 && n <= 5)
  )
    return;
  function span(value: unknown): Span | undefined {
    if (typeof value === "string") {
      const quote = value;
      const hits = points.flatMap((p, i) =>
        originalQuote(p, quote) ? [i] : [],
      );
      if (hits.length !== 1) return;
      value = [hits[0], value];
    }
    if (!Array.isArray(value) || value.length !== 2) return;
    const [point, text] = value;
    if (
      !Number.isInteger(point) ||
      !points[point] ||
      pointRole(points[point]) !== "正文" ||
      typeof text !== "string" ||
      text.trim().length < 4 ||
      text.length > 96
    )
      return;
    const quote = originalQuote(points[point], text);
    if (quote) return { point, quote };
  }
  const action = span(method);
  if (!action) return;
  const proof = span(test),
    value = span(impact);
  if ((test != null && !proof) || (impact != null && !value)) return;
  return { levels: levels.slice(), method: action, test: proof, impact: value };
}

// The live editor retains original indices while the scoring view may drop
// duplicated tasks. A removed citation invalidates the entire linked verdict.
export function retainedReview(review: ProjectReview, keep: boolean[]) {
  function map(span: Span) {
    return { ...span, point: keep.slice(0, span.point).filter(Boolean).length };
  }
  if (
    [review.method, review.test, review.impact].some((s) => s && !keep[s.point])
  )
    return;
  return {
    ...review,
    method: map(review.method),
    test: review.test && map(review.test),
    impact: review.impact && map(review.impact),
  };
}
