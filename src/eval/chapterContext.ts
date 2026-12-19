import type { Evaluation } from "./engine";
import type { Finding } from "./proofIssues";
import { mask, type Packet } from "./judge";
import { reviewQueue } from "./proofReview";
import { ambiguousLatency, cachePromise } from "./proofAdvice";
import { windowCheck } from "./proofContext";

// One bounded, masked set of evidence for the two independent requests.
// These are hypotheses to check, never extra scoring inputs.
export function chapterContext(
  packet: Packet,
  r: Evaluation,
  findings: Finding[],
) {
  const signals = reviewQueue(r.checks, findings)
    .filter((f) => !f.keep)
    .map((f) => ({ ref: f.refs.join(","), risk: mask(f.body).slice(0, 76) }));
  const risks: typeof signals = [];
  for (const e of packet.entries) {
    const window = windowCheck(e.points);
    if (window)
      risks.push({
        ref: window.map((i) => e.entry + "." + i).join(","),
        risk: "特征统计窗口是否晚于预测时点？",
      });
    for (const [i, text] of e.points.entries()) {
      const risk = ambiguousLatency(text)
        ? "延迟的计时边界是否明确？"
        : cachePromise(text, e.points)
          ? "异步更新是否有失败恢复依据？"
          : "";
      if (risk) risks.push({ ref: e.entry + "." + i, risk });
    }
  }
  const required = r.abilities.filter((a) => a.sources.includes("JD 要求"));
  const concerns = [...risks, ...signals];
  const seen = new Set<string>();
  const first = concerns.filter(({ ref }) => {
    const entry = ref.split(".")[0];
    if (seen.has(entry)) return false;
    seen.add(entry);
    return true;
  });
  return {
    mustConfirm: required
      .filter((a) => a.level < 0.75)
      .slice(0, 6)
      .map((a) => mask(a.name)),
    checks: [...new Set([...first, ...concerns])].slice(0, 10),
  };
}
export type ChapterContext = ReturnType<typeof chapterContext>;
export const consistencyGuide =
  "共同口径：cross.checks 是待核实线索（经历.要点），不是既定错误。只在同一任务内核对，判断有无验证、支持多大范围的结论。保留真实动作和有效对照，区分机制与承诺、离线与线上、实测与推断、取舍与全面改善。同段的其他成果可独立成立。cross.mustConfirm 为未见直接实践的必备项，不能据此说候选人不会，也不要说所有条件都已满足。";
