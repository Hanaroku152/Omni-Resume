import {dimensionId} from "./domain/dimensions";
import { performanceScore } from "./abilityScale";
import { workScore, type WorkRecord } from "./experience";
const round = (v: number) => Math.round(v * 10) / 10;
export function compositeScore(core: number, bonus: number) {
  return round(core + bonus);
}

// Leave room for additional deliveries above 100, including in projected scores.
export function conversion(label: string, score: number, ceiling: number) {
  if (ceiling === 100) return score;
  // Keep the normal range linear and reserve the final tenth for distinction.
  if (dimensionId(label) === "education") return score <= 90 ? score : 90 + (score - 90) / 6;
  if (dimensionId(label) !== "experience" || score <= 110) return performanceScore(score);
  return Math.min(100, 96 + (score - 110) * 0.1);
}

export function credit(
  weight: number,
  score: number,
  ceiling: number,
  label: string,
) {
  return round((weight * conversion(label, score, ceiling)) / 100);
}

export function projectedDelivery(
  jobs: WorkRecord[],
  stage: string,
  role: string,
  campus: boolean,
) {
  // Model one relevant delivery at an unspecified employer using the normal stage rules.
  const scenario: WorkRecord = {
    title: role,
    entry: -1,
    type: campus ? "日常实习" : "工作",
    summary: "",
    relevant: true,
    owned: true,
    measured: true,
    live: true,
    platform: undefined,
    promotion: undefined,
    hasWorkEvidence: false,
    team: undefined,
    match: 20,
    depth: 10,
    quality: 40,
    merit: 11 + 6 + 20 + 40,
  };
  const projected = workScore(
    [...jobs, scenario].sort((a, b) => b.merit - a.merit).slice(0, 3),
    stage,
  );
  return projected;
}

type Group = {
  id?: string;
  label: string;
  earned: number;
  score: number | null;
  weight: number;
  ceiling: number;
  plan?: { stages: { target: number }[] };
};
export type PracticeBasis = {
  work: boolean;
  project: boolean;
  stageWeight: number;
  applicableWork: boolean;
  independentWork: boolean;
  independentProject: number;
  upstream: number;
};

// A second, distinct delivery can earn part of the remaining room, never
// another copy of the first delivery. Work and project scores stay intact.
export function practiceCredit(
  basis: PracticeBasis, pool: number, weighted: number,
  work: number | null, project: number | null,
) {
  if (!pool || work == null || project == null) return weighted;
  const w = basis.applicableWork ? conversion("experience", work, 150) : 0;
  const p = performanceScore(project);
  const share = basis.stageWeight / pool;
  // Raising the work share on delivery must not penalize a stronger project.
  const original = share * w + (1 - share) * p;
  const anchor = Math.max(weighted * 100 / pool, original,
    basis.work ? w : 0, basis.project ? p : 0, performanceScore(basis.upstream));
  // Only the upper half of each scale contributes additional evidence.
  // The harmonic mean needs both sides, varies with either one, and cannot
  // consume more than half the remaining room (the stage shares sum to one).
  const strength = (value: number) => Math.max(0, (value - 50) / 50);
  const x = basis.independentWork ? share * strength(w) : 0;
  // Routine projects add little alongside a proven delivery. Apply this
  // discount only to their incremental value, never to the project floor.
  const y = (1 - share) * strength(performanceScore(Math.min(project, basis.independentProject))) ** 2;
  const support = x && y ? 2 * x * y / (x + y) : 0;
  return Math.min(pool, round(pool * (anchor + (100 - anchor) * support) / 100));
}

type Basis = {
  portfolio?: PracticeBasis;
  denominator: number;
  available: boolean;
  blocked: boolean;
  extraPoints: number;
};
function compute(
  basis: Basis,
  groups: Group[],
  scores: (number | null)[],
  bonusPoints: number,
  condition?: string,
) {
  const { denominator, available } = basis;
  const earned = groups.map((g, i) =>
    scores[i] == null || scores[i] === g.score
      ? g.earned
      : credit(g.weight, scores[i]!, g.ceiling, g.id ?? g.label),
  );
  const pool = groups[0].weight + groups[1].weight;
  const weighted = round(earned[0] + earned[1]);
  let practice = weighted;
  if (basis.portfolio) {
    const portfolio = { ...basis.portfolio };
    // The work plan raises its score only for a completed delivery. A
    // projected delivery must not grant credit to the current resume.
    if ((scores[0] ?? 0) > (groups[0].score ?? 0)) {
      portfolio.applicableWork = true;
      portfolio.work = true;
      portfolio.independentWork = true;
    }
    if (portfolio.independentProject > 0 && portfolio.independentProject === groups[1].score)
      portfolio.independentProject = scores[1] ?? 0;
    practice = practiceCredit(portfolio, pool, weighted, scores[0], scores[1]);
  }
  const protection = round(practice - weighted);
  const core = available
    ? round((round(earned.reduce((a, b) => a + b, protection)) * 100) / denominator)
    : null;
  const raw = core == null ? null : compositeScore(core, bonusPoints);
  const total = raw;
  return { scores, earned, protection, core, raw, total, bonusPoints, condition };
}

export function forecast(
  basis: Basis,
  planned: Group[],
  possibleBonus: number,
  pending?: { name: string },
) {
  const { extraPoints } = basis;
  return [-1, 0, 1, 2].map((index) => {
    const scores = planned.map((g) => g.plan?.stages[index]?.target ?? g.score);
    const bonusPoints = extraPoints;
    const condition =
      index === 2 && pending && possibleBonus > extraPoints
        ? "若「" +
          pending.name +
          "」的 PR 仍在评审中，可补充回归用例和复现步骤。合并结果未计入预测。"
        : undefined;

    return compute(basis, planned, scores, bonusPoints, condition);
  });
}

// Compare one investment at a time. Do not take credit for unrelated projects or PRs.
export function alternatives(
  basis: Basis,
  groups: Group[],
  role: string,
  options: { summerPlacement?: boolean; room: boolean; campus: boolean; limited: boolean; depth: boolean },
  skills: string[],
  verified?: string,
) {
  const routes: {
    kind: string;
    name: string;
    description: string;
    result: ReturnType<typeof compute>;
  }[] = [];
  if (!basis.available || options.limited) return routes;
  const material = groups.map((g) => g.plan?.stages[0]?.target ?? g.score);
  const add = (
    kind: string,
    name: string,
    description: string,
    scores: (number | null)[],
  ) => {
    routes.push({
      kind,
      name,
      description,
      result: compute(basis, groups, scores, basis.extraPoints),
    });
  };
  const selected = [...skills, ...(verified ? [verified] : [])];
  const work = groups[0],
    project = groups[1],
    fit = groups[4];
  if (
    options.campus &&
    (options.room || options.summerPlacement) &&
    !options.depth &&
    work.score != null &&
    role
  ) {
    const projected = work.plan?.stages[2].target ?? work.score;
    if (projected > work.score) {
      const scores = material.slice();
      scores[0] = projected;
      // A delivery only improves fit if it demonstrates the same missing skills.
      if (skills.length) scores[4] = fit.plan?.stages[1].target ?? fit.score;
      add(
        "placement",
        "对口实习",
        "假设完成一段" +
          role +
          "实习，独立交付并上线一项任务，保留同条件对照结果。" +
          (skills.length ? "同时实际应用「" + skills.join("、") + "」。" : "") +
          "重点是实际交付。",
        scores,
      );
    }
  }
  if (
    project.score != null &&
    project.plan &&
    project.plan.stages[2].target > project.score
  ) {
    const scores = material.slice();
    scores[1] = project.plan.stages[2].target;
    scores[4] = fit.plan?.stages[2].target ?? fit.score;
    add(
      "project",
      "深化项目",
      "完成项目质量页列出的验证任务" +
        (selected.length
          ? "，并按方向匹配页补齐「" +
            selected.join("、") +
            "」的实践和验证记录"
          : "") +
        "。",
      scores,
    );
  }
  if (!routes.length && options.campus && !options.room && selected.length &&
      fit.score!=null && fit.plan && fit.plan.stages[2].target>fit.score) {
    const scores=material.slice();
    scores[4]=fit.plan.stages[2].target;
    add("practice","技术深挖","用现有经历补足「"+selected.join("、")+"」的实践与验证记录。",scores);
  }
  if (routes.length)
    add(
      "material",
      "仅改简历",
      "先调整现有内容和排版。",
      material,
    );
  return routes;
}
