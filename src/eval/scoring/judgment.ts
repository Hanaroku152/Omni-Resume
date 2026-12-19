import type { Decision } from "../engine";
import { pointRole } from "../structure";
import { issueCode } from "../proofAdvice";

import { judgeRules } from "./policy";

// A cached opinion must still identify the same active point after attribution.
export function reviewAnchor(c: Decision, entry: number, points: string[]) {
  const ref = c.comments?.[0]?.refs[0],
    quote = c.quote;
  if (
    c.entry !== entry ||
    !quote?.trim() ||
    (ref?.source != null && ref.source !== entry)
  )
    return -1;
  const index = points.findIndex((p) => p.includes(quote));
  if (
    index < 0 ||
    (ref?.point != null && ref.point !== index) ||
    (ref?.exact != null && ref.exact !== quote) ||
    points[index].split(quote).length !== 2 ||
    points.some((p, i) => i !== index && p.includes(quote)) ||
    pointRole(points[index]) !== "正文"
  )
    return -1;
  return index;
}

export function reviewLimits(
  checks: Decision[],
  entry: number,
  points: string[],
  focus?: Partial<Record<"design" | "validation" | "ownership", number>>,
) {
  const limits = { design: 1, validation: 1, ownership: 1 };
  const used = new Set<string>();
  for (const c of checks) {
    if (
      c.entry !== entry ||
      (c.state !== "fail" && c.state !== "partial") ||
      (c.id !== "M1" && c.id !== "M2" && c.id !== "M6") ||
      !c.quote
    )
      continue;
    const index = reviewAnchor(c, entry, points);
    const channel = judgeRules[c.id].channel;
    if (index < 0 || (focus?.[channel] != null && index !== focus[channel]))
      continue;
    const cause =
      issueCode({ title: c.title, body: c.note }) ||
      c.note.replace(/[\s，。；、,.]/g, "");
    const key = index + "|" + cause;
    if (used.has(key)) continue;
    used.add(key);
    // Cap only the existing component. A lower local estimate stays lower.
    limits[channel] = Math.min(
      limits[channel],
      c.state === "fail" ? 0.5 : 0.75,
    );
  }
  return limits;
}
export type ReviewLimits = ReturnType<typeof reviewLimits>;
