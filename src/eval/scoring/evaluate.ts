import { layoutMeasurements } from "../visualGeometry";
import { reconcile } from "../reconcile";
import { scoreReport } from "../competition";
import { candidateProfile, type PlanningOptions } from "../candidate";
import type { Target } from "../profiles";
import { pipeline } from "../registry";
import type { Facts, Decision } from "../engine";
import type { Sheet } from "../manuscript";
import { blocksScore, fallbackReviews, type Task } from "../pipeline/task";
export interface Context {
  study?: string;
  rotations?: import("../perspective").Portfolio["rotations"];
  projectLinks?: import("../perspective").Portfolio["projects"];
  facts: Facts;
  target: Target;
  sheets?: Sheet[] | null;
  planning: PlanningOptions;
}
export function beginEvaluation(context: Context, date = new Date()) {
  const { facts, target, sheets, planning } = context;
  const profile = candidateProfile(
    target,
    [facts.education, context.study].filter(Boolean).join("\n"),
    planning,
    date,
  );
  const visualFacts =
    sheets && (facts.stable || facts.scanPages?.length) ? layoutMeasurements(sheets,facts.scanPages) : facts.visualFacts;
  function assess(rows: Decision[] = [], tasks: Task[] = [], deep = false, growth?: import("../perspective").GrowthChoice) {
    const pageFills = sheets?.map((s) =>
      Math.max(0, ...s.regions.map((b) => b.y + b.h)),
    );
    const alignment = rows.filter((c) => c.id === "M5");
    // A positive role assessment is insufficient by itself. The specific
    // action must also have a verified source in this same entry.
    const fallbacks = fallbackReviews(tasks);
    const matches = fallbacks.includes("M5")
      ? []
      : alignment
          .flatMap((c) => c.matches ?? [])
          .filter((m) =>
            alignment.some((c) => c.entry === m.entry && (c.state === "pass" || (m.grade != null && c.state === "partial"))),
          );
    const alignmentGaps = deep && !fallbacks.includes("M5") &&
      alignment.some(c=>c.state==="partial" || c.state==="pass")
      ? alignment.flatMap(c=>c.alignmentGaps ?? []) : undefined;
    const r = pipeline.evaluate(
      { ...facts, pageFills, visualFacts, alignmentGaps },
      target,
      deep ? matches : undefined,
    );

    if (deep)
      r.checks.push(
        ...reconcile(
          r.checks,
          rows.filter((row) => row.id !== "M3" || row.state !== "unknown"),
          r.kinds,
        ),
      );
    const scorePending = tasks.some(blocksScore);
    const score = scoreReport(
      r,
      { ...facts, pageFills, visualFacts },
      scorePending,
      planning,
      date,
      profile, context.projectLinks, growth, context.rotations,
    );
    return { r: { ...r, fallbacks }, pageFills, scorePending, score };
  }
  return { assess, profile };
}
export type Assessment = ReturnType<
  ReturnType<typeof beginEvaluation>["assess"]
>;
