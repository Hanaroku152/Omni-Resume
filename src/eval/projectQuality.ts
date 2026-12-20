import { originalQuote } from "./anchors";
import { asserted, heldOutSamples } from "./claims";
import type { Decision, Entry } from "./engine";
import { hasConcreteNeed } from "./engine";
import { continuation, type EntryEvidence } from "./practice";
import type { ProjectReview } from "./projectReview";
import { pointRole } from "./structure";
import { reviewLimits } from "./scoring/judgment";

const axes = [
  "实际需求",
  "技术难度",
  "架构取舍",
  "独立完成度",
  "测试验证",
  "使用价值",
];
const weights = [2, 6, 3, 3, 4, 2];
const credit = [0, 0.3, 0.65, 0.85, 1, 1];
// Each row totals 20, matching the existing report scale. No inference from resume text.
const stageWeights = new Map<string,number[]>([
  ["首次实习",[2,6,3,5,3,1]], ["日常实习",[2,6,3,5,3,1]],
  ["暑期实习",[2,6,4,4,3,1]], ["应届校招",[2,6,3,3,4,2]],
  ["社招",[2,5,4,3,3,3]], ["转岗",[2,5,3,5,3,2]],
]);
export function projectWeights(stage:string) {
  return stageWeights.get(stage) ?? weights;
}
function weightedValue(scores:number[], scale:number[]) {
  return Math.round(scores.reduce((sum,n,i)=>sum+n*scale[i],0)/20);
}
type Grade = {
  scores?: number[];
  overall?: number;
  support?: number[];
  need?: number;
  levels: number[];
  method: number;
  test?: number;
  impact?: number;
};

function grounded(
  e: Entry,
  review: ProjectReview,
  evidence: EntryEvidence,
): Grade | undefined {
  const { method, test, impact } = review;
  const levels = review.levels.slice();
  if (
    levels.length !== 6 ||
    levels.some((l) => !Number.isInteger(l) || l < 0 || l > 5)
  )
    return;
  if (review.sameTask) {
    if ([method,test,impact,...(review.support??[])].some(s=>s && !originalQuote(e.points[s.point]??"",s.quote))) return;
    if (!levels[3] || (levels[4] && !test) || (levels[5] && !impact)) return;
    return {levels,overall:review.overall,scores:review.scores,support:review.support?.map(s=>s.point),method:method.point,test:test?.point,impact:impact?.point};
  }
  // Compatibility with saved judgments without task attribution.
  function usable(span: typeof method) {
    const line = e.points[span.point];
    if (!line || pointRole(line) !== "正文" || !originalQuote(line, span.quote))
      return false;
    return !!originalQuote(asserted(heldOutSamples(line)), heldOutSamples(span.quote));
  }
  if (!usable(method)) return;
  const raw = e.points[method.point];
  if (
    /^(?:熟悉|了解|掌握|学习|计划|拟于|拟在|预计|目标是)/.test(raw.trim()) &&
    !/(?:本人|我已|我负责|我实现|已完成)/.test(raw)
  )
    return;
  // Only explicit changes of subject override the reader's task assignment.
  const sameTask = (span: typeof method) => {
    if (!usable(span)) return false;
    const point = e.points[span.point];
    if (span.point !== method.point)
      return (
        !/^(?:另一|另有|其他|另外|其它)/.test(point) &&
        (continuation.test(point) || !/^[^：:，。]{2,20}[：:]/.test(point))
      );
    const between = raw.slice(
      Math.min(raw.indexOf(method.quote), raw.indexOf(span.quote)),
      Math.max(raw.indexOf(method.quote), raw.indexOf(span.quote)),
    );
    return !/[。；，]\s*(?:另一|另有|其他|另外|其它)/.test(between);
  };
  const task = evidence.tasks.find(
    (t) => t.index === method.point && t.text.includes(method.quote),
  );
  const statusOnly =
    /^(?:仅在本地部署|(?:PR#?\d+)?(?:已上线|已发布|已部署|已合并|已采纳|合入主干|已提交)?|(?:仓库)?[\d,.]+[kKmM万+]*stars?)[。！]?$/i;
  const verified =
    test &&
    sameTask(test) &&
    test.quote !== method.quote &&
    !task?.leakage &&
    !statusOnly.test(test.quote.replace(/\s/g, ""));
  const used = impact && sameTask(impact) && !/stars?\b/i.test(impact.quote);
  if (!verified) levels[4] = 0;
  if (!used) levels[5] = 0;
  if (
    used &&
    test &&
    (test.quote.includes(impact.quote) || impact.quote.includes(test.quote))
  )
    levels[5] = Math.min(levels[5], levels[4] < 2 ? 1 : 2);
  if (
    used &&
    /^(?:仅在本地部署|已部署|已上线)[。！]?$/.test(impact.quote.trim())
  )
    levels[5] = Math.min(levels[5], 1);
  if (used && /已合并|被采纳|合入主干/i.test(impact.quote))
    levels[5] = Math.min(levels[5], 2);
  if (/仅协助|只协助|仅参与/.test(raw)) levels[3] = Math.min(levels[3], 2);
  if (!levels[3]) levels.fill(0, 1);
  // A single short result without an independent description of the change
  // cannot unlock the exceptional range.
  if (
    test &&
    (method.quote.includes(test.quote) || test.quote.includes(method.quote))
  ) {
    levels[4] = Math.min(levels[4], 3);
  }
  // Validation already has its own axis. Keep independently grounded design credit.
  return {
    levels,
    method: method.point,
    test: verified ? test.point : undefined,
    impact: used ? impact.point : undefined,
  };
}

// Offline/legacy reports and missing optional judgments use the same conservative
// rubric. No bonus for a project title, a choice of role or a deployment keyword.
function localGrade(
  e: Entry,
  fact: EntryEvidence,
  entry: number,
  checks: Decision[],
): Grade | undefined {
  const task = fact.best;
  const method = task?.index ?? 0;
  const text = task?.text ?? fact.body;
  const limits = reviewLimits(checks, entry, e.points, {
    design: method,
    validation: method,
    ownership: method,
  });
  const implemented = !!task?.mechanism;
  const action = implemented || fact.implementation || !!task;
  const boundary = /导致|重复编码|越界|竞态|断连|崩溃|不兼容/.test(text);
  const need = e.points.findIndex((p) =>
    hasConcreteNeed(
      p.replace(/为(?:了)?(?:降低|减少|提升)(?:开销|成本|效率|性能)[，,]/g, ""),
    ),
  );
  const specific = need >= 0 || boundary;
  if (fact.hasPR && !implemented && !boundary) return;
  if (!action && !specific) return;
  const proof =
    !!task?.verified &&
    !task.leakage &&
    (!task.accepted || task.measured || task.reproduced);
  const scoped = proof && (task.reproduced || task.measured);
  const choice =
    implemented &&
    /取舍|权衡|替代|放弃|改为|改用|代价|改成|避免重复|消融实验/.test(text);
  const owner = !action
    ? 0
    : /协助|配合/.test(text)
      ? 1
      : /独立|主导|牵头/.test(text)
        ? 4
        : /负责|本人|我(?:用|将|为|在|实现|设计)/.test(text)
          ? 3
          : 2;
  const users =
    /(?:日活|月活|活跃用户|服务|覆盖)\s*(?:达到|超过|约)?\s*[1-9]\d*|下游验证通过|团队使用|真实用户/.test(
      text,
    );
  const launch = /已上线|已投产|生产环境运行|已交付/.test(text);
  const check = proof
    ? scoped
      ? 4
      : 3
    : /通过(?:集成|回归|单元)测试|断言通过|测试通过/.test(text)
      ? 1
      : 0;
  const robust =
    scoped &&
    choice &&
    users &&
    owner === 4 &&
    !task.observational &&
    (task.controlled || task.reproduced || /故障注入/.test(text)) &&
    /回归测试|下游验证通过/.test(text);
  const levels = [
    specific ? 4 : 0,
    scoped ? 4 : proof ? 3 : implemented ? 2 : action ? 1 : 0,
    Math.min(
      choice ? (robust ? 4 : 3) : implemented ? 2 : 0,
      Math.floor((robust ? 4 : 3) * limits.design),
    ),
    Math.min(owner, 4 * limits.ownership),
    Math.min(check, 4 * limits.validation),
    robust
      ? 5
      : users
        ? 3
        : fact.adopted && implemented
          ? 2
          : launch || scoped
            ? 1
            : 0,
  ];
  if (!implemented && fact.hasPR) levels.splice(0, 6, 2, 0, 0, 1, 0, 0);
  return {
    levels,
    method,
    need: need >= 0 ? need : method,
    test: check ? method : undefined,
    impact: levels[5] ? method : undefined,
  };
}

export function projectValue(levels: number[]) {
  const [, depth, design, owner, test] = levels;
  const base = levels.reduce((s, l, i) => s + weights[i] * credit[l] * 5, 0);
  const exceptional = depth >= 4 && design >= 3 && owner >= 3 && test >= 4;
  const extra = exceptional
    ? levels.reduce((s, l, i) => s + (l === 5 ? weights[i] * 2.5 : 0), 0)
    : 0;
  return Math.round(base + extra);
}

export function assessProject(
  e: Entry,
  entry: number,
  checks: Decision[],
  fact: EntryEvidence,
  review?: ProjectReview,
  stage = '',
) {
  const primary = review && grounded(e, review, fact);
  const second = !primary?.scores && review?.alternative && grounded(e,review.alternative,fact);
  // Compare complete grounded tasks. Never sum modules or mix levels between them.
  const otherWins = second && (!primary || projectValue(second.levels)>projectValue(primary.levels));
  const model = otherWins ? second : primary;
  const grade = model ?? localGrade(e, fact, entry, checks);
  if (!grade) return;
  const { levels, method, test, impact } = grade;
  const scale = grade.scores ? projectWeights(stage) : weights;
  const checkValue = grade.scores ? weightedValue(grade.scores,scale) : projectValue(levels);
  const sources = [grade.need ?? method, method, grade.support?.[0] ?? method, method, test, impact];
  const reasons = [
    "具体需求或约束",
    "实现机制与难点",
    "方案选择及代价",
    "本人承担的工作",
    "验证条件与结果",
    "实际使用或采纳情况",
  ];
  const parts = axes.map((name, i) => ({
    name: i === 5 && fact.contribution ? "工程价值" : name,
    max: scale[i],
    earned: Number((scale[i] * (grade.scores ? grade.scores[i]/100 : credit[levels[i]])).toFixed(2)),
    reason:
      i === 5 && fact.contribution
        ? levels[i]
          ? "修改范围和验证结果有原文依据"
          : "现有材料还不能判断这项修改的实际使用效果"
        : levels[i]
          ? reasons[i]
          : "暂未说明" + reasons[i],
    quote: levels[i] && sources[i] != null ? e.points[sources[i]!] : undefined,
  }));
  return {
    entry,
    levels,
    parts,
    value: grade.overall ?? checkValue,
    checkValue,
    ...(grade.scores && {overall:grade.overall, scores:grade.scores, scale, support:grade.support}),
    method,
    evaluated: !!model,
    ...(model ? {modelLevels:otherWins ? review?.alternative?.levels : review?.levels} : {}),
  };
}

export type ProjectGrade = NonNullable<ReturnType<typeof assessProject>>;
export type ProjectPair = [number, number];

// A second independent, complementary delivery gives a small, bounded gain.
// Use the best pair or the best single project, including in simulations.
export function projectPortfolio(grades: ProjectGrade[], pairs: ProjectPair[]) {
  // Never add a local pair bonus to a model's project rating.
  const rated = grades.filter(g=>g.overall!=null);
  const ranked = (rated.length ? rated : grades)
    .slice()
    .sort((a, b) => b.value - a.value || a.entry - b.entry);
  let score = ranked[0]?.value ?? 0;
  let best = ranked.slice(0, 2);
  for (const pair of rated.length ? [] : pairs) {
    const eligible = ranked.filter(
      (g) =>
        pair.includes(g.entry) &&
        g.evaluated &&
        g.levels[1] >= 3 &&
        g.levels[3] >= 2 &&
        g.levels[4] >= 3,
    );
    if (eligible.length !== 2) continue;
    const [first, second] = eligible;
    const value = Math.min(
      first.value >= 100 ? 150 : 100,
      first.value + Math.min(4, Math.floor(second.value / 25)),
    );
    if (value > score) {
      score = value;
      best = eligible;
    }
  }
  function projectAfter(
    entry: number,
    channel: "design" | "validation",
    point?: number,
    onRevision?: (grade: ProjectGrade) => void,
  ) {
    return projectPortfolio(
      grades.map((g) => {
        if (
          g.entry !== entry ||
          // A future six-axis estimate cannot replace a direct model rating.
          g.overall != null ||
          (g.evaluated && point != null && point !== g.method && !g.support?.includes(point)) ||
          g.levels[1] < 1 ||
          g.levels[3] < 1
        )
          return g;
        const levels = g.levels.slice();
        const i = channel === "design" ? 2 : 4;
        levels[i] = Math.max(levels[i], 3);
        const scores = g.scores?.slice();
        if (scores) scores[i] = Math.max(scores[i], 85);
        const revised = { ...g, levels, scores, value: scores && g.scale ? weightedValue(scores,g.scale) : projectValue(levels) };
        onRevision?.(revised);
        return revised;
      }),
      pairs,
    ).score;
  }
  return { score, best, projectAfter };
}
