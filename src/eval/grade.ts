import { rubric, standards } from "./rubric";
export { rubric };
import type { Evaluation } from "./engine";
export function grade(r: Evaluation, incomplete = false) {
  const dimensions = rubric.map(({ label, weight, ids, question }) => {
    const breakdown: {
      id: string;
      units: number;
      standard: string;
      value: number;
      items: { index: number; points: number; weight: number }[];
    }[] = [];
    for (const id of ids) {
      // Screenshot judgments provide annotations only. They must not alter
      // the measured denominator, including on PDFs with few available checks.
      if (id === "M3") continue;
      const [units, standard] = standards[id];
      if (id === "coverage") {
        if (r.coverage !== null)
          breakdown.push({ id, units, standard, value: r.coverage, items: [] });
        continue;
      }
      const items = r.checks.flatMap((c, index) => {
        if (c.id !== id || c.state === "na" || c.state === "unknown") return [];
        return [
          {
            index,
            weight:
              c.entry == null
                ? 1
                : r.kinds?.[c.entry] === "开源贡献"
                  ? 1
                  : r.kinds?.[c.entry] === "工作实践"
                    ? 3
                    : 2,
            points: c.state === "pass" ? 100 : c.state === "partial" ? 50 : 0,
          },
        ];
      });
      if (!items.length) continue;
      const value =
        items.reduce((sum, item) => sum + item.points * item.weight, 0) /
        items.reduce((sum, item) => sum + item.weight, 0);
      breakdown.push({ id, value, items, units, standard });
    }
    const units = breakdown.reduce((sum, b) => sum + b.units, 0);
    const score = breakdown.length
      ? Math.round(
          breakdown.reduce((sum, rule) => sum + rule.value * rule.units, 0) /
            units,
        )
      : null;
    const directional =
      ids.includes("coverage") && !r.target.needs.some((n) => !n.bonus);
    return {
      label: directional ? "方向覆盖" : label,
      weight,
      score,
      ids,
      breakdown,
      question: directional ? "目标方向有哪些能力能在经历中找到？" : question,
      units,
    };
  });
  const known = dimensions.filter((d) => d.score !== null);
  const denominator = known.reduce((s, d) => s + d.weight, 0);
  const sufficient =
    !incomplete &&
    (!r.pdfSource || r.checks.some(c => c.id === "B1" && c.state !== "unknown" && c.state !== "na")) &&
    !r.checks.some((c) => c.id !== "M3" && c.id.startsWith("M") && c.state === "unknown") &&
    known.length >= 4 &&
    dimensions
      .filter((d) => !d.ids.includes("coverage") && !d.ids.includes("B3") && !(r.pdfSource && d.ids.includes("L1")))
      .every((d) => d.score !== null) &&
    !r.checks.some((c) => c.id === "L1" && c.state === "unknown");
  const raw = sufficient
    ? Math.round(
        known.reduce((s, d) => s + d.weight * d.score!, 0) / denominator,
      )
    : null;
  const total =
    raw === null ? null : r.blockers.length ? Math.min(65, raw) : raw;
  const unknown = r.checks.filter((c) => c.state === "unknown").length,
    skipped = r.checks.filter((c) => c.state === "na").length;
  const applicable = r.checks.length - skipped;
  return {
    dimensions,
    raw,
    total,
    denominator,
    incomplete,
    unknown,
    skipped,
    completed: applicable - unknown,
    completeness: applicable
      ? Math.floor(((applicable - unknown) * 100) / applicable)
      : 0,
  };
}
