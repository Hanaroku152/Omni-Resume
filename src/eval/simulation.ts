import {dimensionId} from "./domain/dimensions";
import { performanceScore } from "./abilityScale";
import { workShare } from "./competitionPolicy";
import { workScore, type WorkRecord } from "./experience";
const round = (v: number) => Math.round(v * 10) / 10;
export function compositeScore(core: number, bonus: number) {
  return round(core + bonus);
}

// Leave room for additional deliveries above 100, including in projected scores.
export function conversion(label: string, score: number, ceiling: number) {
  if (ceiling === 100) return score;
  // Keep the normal range linear and reserve the final tenth for distinction.
  if (dimensionId(label) === "education")
    return score <= 80 ? score : score <= 100 ? 80 + (score - 80) / 2 : 90 + (score - 100) / 5;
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
  core: boolean,
) {
  // Model one relevant delivery at an unspecified employer using the normal stage rules.
  // Only a completed task is simulated, with no platform or production credit.
  const quality = core ? 34 : 27;
  const match = core ? 20 : 17;
  const scenario: WorkRecord = {
    title: role,
    entry: -1,
    type: stage === "暑期实习" ? stage : "日常实习",
    summary: "",
    relevant: true,
    owned: true,
    measured: true,
    live: false,
    delivered: true,
    integrated: false,
    platform: undefined,
    promotion: undefined,
    hasWorkEvidence: true,
    team: undefined,
    match,
    depth: core ? 9 : 6,
    quality,
    merit: Math.round(4 + 6 + match * .6 + quality * 4/3),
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
  projectFloor: number;
  projectedFloor?: number;
  transfer?: boolean;
  deliveries: number;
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
  // A placement can stand on its own. An independent project substitutes
  // only to the extent evidenced by that project, never by an adjacent one.
  const anchor = Math.max(share * w + (1 - share) * p,
    basis.work ? w : basis.transfer ? w * .8 : 0, basis.project ? p : 0, basis.projectFloor);
  // Only the upper half of each scale contributes additional evidence.
  // The harmonic mean needs both sides, varies with either one, and cannot
  // consume more than half the remaining room (the stage shares sum to one).
  const strength = (value: number) => Math.max(0, (value - 50) / 50);
  const confidence = .75 + .25 * Math.min(3, basis.deliveries) / 3;
  const x = basis.independentWork ? share * strength(w) * confidence :
    basis.transfer ? share * .5 * (w / 100) : 0;
  // Routine projects add little alongside a proven delivery. Apply this
  // discount only to their incremental value, never to the project floor.
  const y = (1 - share) * strength(performanceScore(Math.min(project, basis.independentProject))) ** 2;
  const support = x && y ? 2 * x * y / (x + y) : 0;
  return Math.min(pool, round(pool * (anchor + (100 - anchor) * support) / 100));
}

type Basis = {
  portfolio?: PracticeBasis;
  placementStage?: string;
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
  const pool = groups[0].weight + groups[1].weight;
  const placement = groups[1].weight > 0 && basis.placementStage && basis.portfolio &&
    (scores[0] ?? 0) > (groups[0].score ?? 0) && scores[1] != null;
  const workWeight = placement
    ? Math.max(basis.portfolio!.stageWeight, Math.round(pool * workShare(basis.placementStage!, basis.portfolio!.deliveries + 1)))
    : groups[0].weight;
  const earned = groups.map((g, i) =>
    placement && i < 2
      ? credit(i === 0 ? workWeight : pool - workWeight, scores[i]!, g.ceiling, g.id ?? g.label)
      : scores[i] == null || scores[i] === g.score
      ? g.earned
      : credit(g.weight, scores[i]!, g.ceiling, g.id ?? g.label),
  );
  const weighted = round(earned[0] + earned[1]);
  let practice = weighted;
  if (basis.portfolio && groups[1].weight > 0) {
    const portfolio = { ...basis.portfolio };
    // The work plan raises its score only for a completed delivery. A
    // projected delivery must not grant credit to the current resume.
    if (placement) {
      portfolio.applicableWork = true;
      portfolio.work = true;
      portfolio.independentWork = true;
      portfolio.deliveries += 1;
    }
    if ((scores[1] ?? 0) > (groups[1].score ?? 0))
      portfolio.projectFloor = portfolio.projectedFloor ?? portfolio.projectFloor;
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
    const scores = planned.map((g) =>
      g.score == null && index < 2 ? null : g.plan?.stages[index]?.target ?? g.score);
    const bonusPoints = extraPoints;
    const condition =
      index === 2 && pending && possibleBonus > extraPoints
        ? "若「" +
          pending.name +
          "」的 PR 仍在评审中，可补充回归用例和复现步骤。合并结果未计入预测。"
        : undefined;

    const assumption = index === 2 && scores[0]!=null && scores[0] > (planned[0].plan?.stages[1]?.target ?? planned[0].score ?? 0)
      ? "预估以独立完成并验证新的岗位交付为前提，仅入职不加分。" : undefined;
    return compute(basis, planned, scores, bonusPoints, [condition,assumption].filter(Boolean).join(" ") || undefined);
  });
}
