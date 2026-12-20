import { originalQuote } from "./anchors";
import { pointRole } from "./structure";

export const projectGuide =
  "每项 project 及 alternative 用 sameTask 布尔值确认方法、验证与使用价值属于同一项本人已完成的工作。只保留属于该任务的引用，无验证或价值填 null 且对应等级为0。仅参与不推断主导。"+
  '仅项目或开源贡献在对应 reviews 数组元素内填写 project，与 M6 同级，不能放在根对象或单独成段。没有本人做法依据时填 null。' +
  "六项固定顺序为问题价值、技术深度、设计取舍、本人贡献、验证质量、实际价值。逐项独立选整数等级：0无依据，1笼统或照做，2具体常规，3有约束且处理扎实，4有深入证据，5罕见且可复核。理由写在对应M项的评语里，不输出等级到评语。" +
  "标尺：独立解决明确故障且有相同条件对照或异常回放，通常为[3,3,3,3,3,2]；兼顾边界或代价并验证可到4；重复调用现成API、缺少验证通常为[1,1,0,1,0,0]。通读项目全部任务，综合本人独立实现的模块判断技术广度，重复技术不累加。以最有说服力的本人任务为引用主线，验证与收益只归属于对应任务，单点性能无需改造前基线，method、test、impact分别摘其实现、验证结果、实际收益的[正文下标,连续唯一原文6至48字]，无则null且对应项为0。实际价值与测试分别判断。已实现可用功能且明确解决了具体使用问题可给实际价值1，impact引用功能落地的原句，不要求已有用户；只描述意图仍为0。验证有效且解决原问题可给实际价值2并引用结果，不能据此推断业务收益。实现难度与验证质量分开判。限定条件下复现故障并回归也算强验证。测试条件改变、数据泄漏或重复用调试集不能证明改进。交付≠验证，合并仅能说明采纳。目标、技术名词、项目名、Stars、主导自称不证明难度或效果。按项目实际涉及的技术领域评，不受应聘方向、阶段、文风、栏目或其他项目影响。";

type Span = { point: number; quote: string };
type TaskReview = {
  sameTask?: boolean;
  levels: number[];
  method: Span;
  test?: Span;
  impact?: Span;
};

export type ProjectReview = TaskReview & { alternative?: TaskReview };

// Resolve once against the masked packet and again after attribution. Never
// search other entries to recover a missing citation.
function readTask(
  raw: unknown,
  points: string[],
): TaskReview | undefined {
  if (!raw || typeof raw !== "object") return;
  const { levels, method, test, impact, sameTask } = raw as Record<string, unknown>;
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
  if (sameTask!=null && sameTask!==true) return;
  if (sameTask && (!levels[3] || (levels[4] && !proof) || (levels[5] && !value))) return;
  return { ...(sameTask===true && {sameTask:true}), levels: levels.slice(), method: action, test: proof, impact: value };
}

export function projectReview(raw: unknown, points:string[]):ProjectReview | undefined {
  const main=readTask(raw,points);
  if(!main) return;
  const alternative=readTask((raw as Record<string,unknown>).alternative,points);
  if(!alternative || main.method.point===alternative.method.point) return main;
  // Avoid borrowing another module's result even when both points lack headings.
  function isolate(task:TaskReview, other:number) {
    if(task.test?.point===other) delete task.test;
    if(task.impact?.point===other) delete task.impact;
  }
  isolate(main,alternative.method.point);
  isolate(alternative,main.method.point);
  return {...main,alternative};
}

// The live editor retains original indices while the scoring view may drop
// duplicated tasks. A removed citation invalidates the entire linked verdict.
function retainedTask(review: TaskReview, keep: boolean[]) {
  function map(span: Span) {
    return { ...span, point: keep.slice(0, span.point).filter(Boolean).length };
  }
  if (
    [review.method, review.test, review.impact].some((s) => s && !keep[s.point])
  )
    return;
  return {
    sameTask:review.sameTask,
    levels:review.levels,
    method: map(review.method),
    test: review.test && map(review.test),
    impact: review.impact && map(review.impact),
  };
}

export function retainedReview(review: ProjectReview, keep: boolean[]):ProjectReview | undefined {
  const main=retainedTask(review,keep);
  const alternative=review.alternative && retainedTask(review.alternative,keep);
  return main && alternative ? {...main,alternative} : main ?? alternative;
}
