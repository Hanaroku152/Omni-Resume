import { parseJD, type Need } from "../profiles";

const key = (s: string) => s.replace(/\s/g, "").toLowerCase();

// User-edited chips own all locally recognised terms. Additional verbatim
// clauses are context for the reviewer, not new numerical weights.
export function mergeRequirements(
  jd: string,
  confirmed: Need[],
  extracted: Need[],
): Need[] {
  const needs: Need[] = [];
  const known = parseJD(jd)
    .flatMap((n) => n.label.split(" 或 "))
    .map(key);
  for (const n of confirmed) {
    if (!needs.some((item) => key(item.label) === key(n.label)))
      needs.push({ ...n });
  }
  for (const n of extracted) {
    const label = n.label.trim(),
      k = key(label);
    if (
      k.length < 2 ||
      !jd.includes(label) ||
      label.includes("[隐藏]") ||
      known.some((term) => k.includes(term)) ||
      needs.some(
        (item) => key(item.label).includes(k) || k.includes(key(item.label)),
      )
    )
      continue;
    needs.push({ label, bonus: n.bonus, semantic: true });
  }
  return needs;
}
