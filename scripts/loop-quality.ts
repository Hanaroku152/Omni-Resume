import { createHash } from "node:crypto";
import type { Note } from "../src/eval/manuscript";
import type { Facts } from "../src/eval/engine";

const hash = (data: unknown) =>
  createHash("sha256").update(JSON.stringify(data)).digest("hex");
const clean = (s = "") => s.replace(/\s+/g, "").normalize("NFKC");
const rate = (count: number, total: number) =>
  total ? Number((count / total).toFixed(4)) : null;
type Run = {
  input: { facts: Facts };
  report: {
    notes?: Note[];
    edits?: { entry: number; point: number; action: string; draft?: string }[];
    readings?: { evidenceIds: string[]; recommendation?: string }[];
    comments?: unknown;
  };
  trace: {
    elapsedMs?: number;
    calls: { model: string; status: string; tokens?: number; ms?: number }[];
  };
  prompts: { instruction: string }[];
};
function noteKeys(run: Run) {
  return (run.report.notes ?? []).map((n) =>
    hash([
      n.rule,
      n.type,
      n.entry,
      n.lineId,
      n.targets?.map((t) => [t.id, t.exact]),
      clean(n.title),
      clean(n.body),
    ]),
  );
}
export function audit(run: Run) {
  const { report, trace, prompts } = run;
  const notes = report.notes ?? [],
    edits = report.edits ?? [],
    readings = report.readings ?? [];
  const entries = run.input.facts.entries;
  const point = (e: number, p: number) => entries[e]?.points[p];
  const duplicates: number[] = [],
    unlocated: number[] = [],
    invalidEvidence: string[] = [],
    unsupportedDrafts: number[] = [];
  const seen = new Set<string>();
  noteKeys(run).forEach((k, i) => {
    if (seen.has(k)) duplicates.push(i);
    seen.add(k);
    const n = notes[i];
    if (!n.targets?.some((t) => t.boxes?.length)) unlocated.push(i);
  });
  const refs = readings.flatMap((r) => r.evidenceIds ?? []);
  for (const ref of refs) {
    const m = /^(\d+)\.(\d+)$/.exec(ref);
    if (!m || !point(+m[1], +m[2])) invalidEvidence.push(ref);
  }
  const compact = (s: string) => clean(s).replace(/[。;,]/g, "");
  edits.forEach((edit, i) => {
    if (!edit.draft) return;
    const original = compact(point(edit.entry, edit.point) ?? "");
    let cursor = 0;
    for (const part of edit.draft
      .split(/[。；]/)
      .map(compact)
      .filter(Boolean)) {
      const at = original.indexOf(part, cursor);
      if (at < 0) {
        unsupportedDrafts.push(i);
        break;
      }
      cursor = at + part.length;
    }
  });
  const actions = [
    ...edits.map((e) => e.action),
    ...readings.map((r) => r.recommendation),
  ]
    .map((s) => clean(s))
    .filter(Boolean);
  const calls = trace.calls ?? [],
    known = calls.filter((c) => Number.isFinite(c.tokens));
  const versions = [...new Set(prompts.map((p) => hash(p.instruction)))].sort();
  return {
    notes: notes.length,
    duplicateRate: rate(duplicates.length, notes.length),
    unlocatedRate: rate(unlocated.length, notes.length),
    references: refs.length,
    invalidReferenceRate: rate(invalidEvidence.length, refs.length),
    suggestions: actions.length,
    repeatedSuggestionRate: rate(
      actions.length - new Set(actions).size,
      actions.length,
    ),
    drafts: edits.filter((e) => e.draft).length,
    flags: { duplicates, unlocated, invalidEvidence, unsupportedDrafts },
    models: [...new Set(calls.map((c) => c.model))].sort(),
    promptHashes: versions,
    calls: calls.length,
    unparsed: calls.filter((c) => c.status !== "parsed").length,
    knownTokens: known.length ? known.reduce((s, c) => s + c.tokens!, 0) : null,
    missingUsage: calls.length - known.length,
    elapsedMs: trace.elapsedMs ?? null,
    requestMsSum: calls.reduce((s, c) => s + (c.ms ?? 0), 0),
  };
}
export function reviewDiff(a: Run, b: Run) {
  const left = noteKeys(a),
    right = noteKeys(b);
  const unmatched = (keys: string[], other: string[]) => {
    const remaining = [...other];
    return keys.flatMap((key, i) => {
      const j = remaining.indexOf(key);
      if (j < 0) return [i];
      remaining.splice(j, 1);
      return [];
    });
  };
  return {
    removedNoteIndexes: unmatched(left, right),
    addedNoteIndexes: unmatched(right, left),
    changedSections: ["notes", "edits", "comments", "readings"].filter(
      (k) =>
        JSON.stringify(a.report[k as keyof Run["report"]]) !==
        JSON.stringify(b.report[k as keyof Run["report"]]),
    ),
  };
}
