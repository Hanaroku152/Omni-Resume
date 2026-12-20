import { originalQuote } from "./anchors";
import { pointRole } from "./structure";

// Only the selected lens is sent. These are examples, not prerequisites or keyword rules.
const lenses = new Map([
  ["后端开发","并发和故障约束下的数据完整性、服务边界与恢复策略"],
  ["前端开发","交互复杂度、可访问性、渲染成本与状态一致性"],
  ["Agent 开发","工具执行边界、上下文选择、失败恢复与任务成功率"],
  ["AI Infra","硬件与负载约束下的吞吐、尾延迟、显存和通信取舍"],
  ["推荐算法","样本偏差、召回排序目标、离线评估与线上归因"],
  ["测试开发","风险建模、断言有效性、可复现性与缺陷发现成本"],
  ["大模型算法","数据隔离、训练策略、对照实验与泛化边界"],
]);
const expectations = new Map([
  ["日常实习","看能否独立完成具体功能、理解边界并做基本验证"],
  ["暑期实习","看能否在约束下独立设计关键机制并解释协作或失败路径，不要求生产规模"],
  ["应届校招","看端到端解决问题、取舍和可复验交付的完整性"],
  ["社招","按职责范围看决策代价、可维护性与实际影响，区分团队和个人"],
  ["转岗","看迁移的机制能否解决目标领域问题，不以原岗位头衔推断水平"],
]);
export function projectLens(role:string, stage:string) {
  return {
    discipline:lenses.get(role) ?? "按项目实际领域辨认关键约束和验证方法",
    expectation:expectations.get(stage) ?? "按所述经验判断个人实现与交付边界",
  };
}

export const projectExample = {
  overall:65,
  scores:[70,75,60,72], method:1, support:[2], test:null, impact:{point:1,score:45}, sameTask:true,
};

export const projectGuide =
  "项目或开源贡献在对应review内填project，与M6同级。无本人实施依据填null。按项目性质、stage和projectContext的阶段要求及专业视角评价全貌，不把岗位示例当清单，不重复奖惩方向匹配。"+
  "overall必填，直接作为项目展示分（0至100整数）。独立判断项目本身，不因其他经历调分，六维仅解释与校验。参照：简单照搬30–45，常规完整功能45–60，自主解决难点60–70，深入处理约束或多机制实质协作70–80，扎实验证的高难实现80–90，罕见可复核成果90以上。单点深度同样有价值，不凭模块数量定档。"+
  "scores仅含需求价值、技术深度、设计取舍、本人贡献四项，各给0至100整数：0无证据，30笼统，60具体常规，75应对关键约束，90深入可核对，100罕见。示例仅示格式。"+
  "看具体需求、本人机制与协作边界。取舍可由约束与实现推知，在M1.note区分推断与明示。贡献看动作与职责，不凭头衔。验证接受验收、回放、测试或实验。已实现功能解决具体用途可获中等使用价值，采纳或效果支持更高分，只有目标不得分。缺验证只将验证置零。"+
  "project引用用bodyIndex原始整数下标，method选主要实现，support最多两条其他实现，首选取舍证据。另填test验证、impact使用价值，格式为{point:正文下标,score:百分制整数}，没证据填null。只有功能实现时test填null，impact可引用method同一行，不能引用背景。sameTask:true确认各结论归属各自任务，禁止挪用收益。"+
  "按projectContext.weights百分比估算加权分，与整体印象双向复核。差异明显时核对重复扣分、个人动作、取舍与验证归属。仅据原文修正，允许合理差距，禁止凑分。M2.assessment简述核心依据和边界。";

type Span = { point: number; quote: string };
type TaskReview = {
  sameTask?: boolean;
  levels: number[];
  overall?: number;
  scores?: number[];
  support?: Span[];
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
  issue?: (reason:string)=>void,
): TaskReview | undefined {
  if (!raw || typeof raw !== "object") return;
  const { overall, levels: legacy, support, method, sameTask } = raw as Record<string, unknown>;
  let {scores,test,impact}=raw as Record<string,unknown>;
  // Keep the internal six-axis representation and read older numeric replies.
  if (Array.isArray(scores) && scores.length===4) {
    const axes=[test,impact];
    for (const [i,v] of axes.entries()) {
      if (v===null) continue;
      if (!v || typeof v!=="object" || !("point" in v) || !Number.isInteger(v.point) ||
          !("score" in v) || !Number.isInteger(v.score)) {
        issue?.(i===0?"testShape":"impactShape"); return;
      }
    }
    const bound=axes as ({point:number;score:number}|null)[];
    [test,impact]=bound.map(v=>v?.point);
    scores=[...scores,...bound.map(v=>v?.score??0)];
  }
  if (scores !== undefined && (!Array.isArray(scores) || scores.length!==6 ||
      !scores.every(n=>Number.isInteger(n) && n>=0 && n<=100))) {
    issue?.("scores"); return;
  }
  if (Array.isArray(scores) && sameTask!==true) { issue?.("task"); return; }
  // Keep coarse bands for existing eligibility checks only. Never round the score through them.
  const levels = Array.isArray(scores)
    ? scores.map(n=>n===0 ? 0 : n<50 ? 1 : n<75 ? 2 : n<90 ? 3 : 4)
    : legacy;
  if (
    !Array.isArray(levels) ||
    levels.length !== 6 ||
    !levels.every((n) => Number.isInteger(n) && n >= 0 && n <= 5)
  ) { issue?.("levels"); return; }
  function span(value: unknown): Span | undefined {
    if (Array.isArray(scores) && typeof value==="number" && Number.isInteger(value)) {
      const quote=points[value];
      if (!quote || quote.trim().length<4 || quote.includes("[隐藏]") || pointRole(quote)!=="正文") return;
      return {point:value,quote};
    }
    if (typeof value === "string") {
      const quote = value;
      if (quote.length>96 || quote.trim().length<4 || quote.includes('[隐藏]')) return;
      const hits = points.flatMap((p, i) =>
        originalQuote(p, quote) ? [i] : [],
      );
      if (hits.length !== 1) return;
      value = [hits[0], value];
    }
    if (value && typeof value === "object" && !Array.isArray(value)) {
      const { point, quote } = value as Record<string, unknown>;
      value = [point, quote];
    }
    if (!Array.isArray(value) || value.length !== 2) return;
    const [point, text] = value;
    if (
      !Number.isInteger(point) ||
      !points[point] ||
      pointRole(points[point]) !== "正文" ||
      typeof text !== "string" ||
      text.includes("[隐藏]") || text.trim().length < 4 ||
      text.length > 96
    )
      return;
    const quote = originalQuote(points[point], text);
    if (quote) return { point, quote };
  }
  const action = span(method);
  if (!action) { issue?.("method"); return; }
  const proof = span(test),
    value = span(impact);
  if (test != null && !proof) { issue?.("test"); return; }
  if (impact != null && !value) { issue?.("impact"); return; }
  if (sameTask!=null && sameTask!==true) { issue?.("task"); return; }
  if (sameTask && !levels[3]) { issue?.("owner"); return; }
  if (sameTask && levels[4] && !proof) { issue?.("test"); return; }
  if (sameTask && levels[5] && !value) { issue?.("impact"); return; }
  if (Array.isArray(scores)) {
    if (support!=null && (!Array.isArray(support) || support.length>2)) { issue?.("method"); return; }
    const refs:Span[]=[];
    for (const v of Array.isArray(support) ? support : []) {
      const ref=span(v);
      if (!ref) { issue?.("method"); return; }
      refs.push(ref);
    }
    // Legacy stored judgments may lack overall; live reviews require it in readItem.
    const estimate = typeof overall==="number" && Number.isInteger(overall) && overall>=0 && overall<=100 ? overall : undefined;
    return {overall:estimate,scores:scores.slice(),support:refs,sameTask:true,levels,method:action,test:proof,impact:value};
  }
  return { ...(sameTask===true && {sameTask:true}), levels: levels.slice(), method: action, test: proof, impact: value };
}

export function projectReview(raw: unknown, points:string[], issue?: (reason:string)=>void):ProjectReview | undefined {
  const main=readTask(raw,points,issue);
  if(!main) return;
  if(main.scores) return main;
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
    [review.method, review.test, review.impact, ...(review.support??[])].some((s) => s && !keep[s.point])
  )
    return;
  return {
    sameTask:review.sameTask,
    levels:review.levels, overall:review.overall, scores:review.scores, support:review.support?.map(map),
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
