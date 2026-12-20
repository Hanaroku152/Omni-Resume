import type { Finding } from "./proofIssues";
import { issueCode } from "./proofAdvice";
// Combine the specific review with the cross-entry pass without suppressing
// a second metric, a second location, or a genuine multi-source conflict.
export function mergeFindings(items: Finding[]) {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = JSON.stringify([
      !!item.highlight,
      issueCode(item) || item.title.trim(),
      item.refs.map((r) => JSON.stringify([r.entry, r.point, r.quote])).sort(),
    ]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
