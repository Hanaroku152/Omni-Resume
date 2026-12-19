import type { Finding } from "../proofIssues";
import { distribute } from "../editorial";
import { issueCode } from "../proofAdvice";
import { curate } from "../curate";
import { prepareProof } from "../proofReading";
import { sourceOrder } from "../proofIssues";
import { resolveAnchor } from "../anchors";

import { recheckNotes, annotate, type Sheet, type Note } from "../manuscript";
import type { Facts, Snapshot } from "../engine";
import { compare, snapshot } from "../engine";
import type { Packet, Comment } from "../judge";
import type { ResumeDocument as Input, ReviewData } from "../document";
import type { Assessment } from "../scoring/evaluate";
import type { Synthesis } from "../synthesis";
import type { Task, Models } from "../scheduler";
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
function coverage(tasks: Task[]) {
  const check = tasks.find((t) => t.id === "M3")?.visualCheck;
  if (check?.missing.length)
    return { total: check.pages, missing: check.missing };
}
export function reviewSnapshot(
  facts: Facts,
  r: Parameters<typeof snapshot>[1] & {fallbacks?:string[]},
  models: Models,
  privateMode: boolean,
  jd: string,
  goals: { label: string; bonus: boolean }[],
) {
  const last = snapshot(facts, r);
  const { text, vision } = models;
  last.key += JSON.stringify([
    text.model,
    text.baseUrl,
    vision.model,
    vision.baseUrl,
    privateMode,
    jd,
    goals,
    "deep-evidence-v2",
    ...(r.fallbacks?.length?[r.fallbacks]:[]),
  ]);
  return last;
}

export function assembleReport({
  assessment,
  input,
  models,
  mode,
  jd,
  goals,
  comments,
  previous,
  synthesis,
  privateMode,
  tasks,
  sheets,
  packet,
}: {
  assessment: Assessment;
  input: Input;
  models: Models;
  mode: string;
  jd: string;
  goals: { label: string; bonus: boolean }[];
  comments: Comment[] | null;
  previous?: { last: Snapshot; notes?: Note[]; score?: number | null };
  synthesis?: Synthesis;
  privateMode: boolean;
  tasks: Task[];
  sheets?: Sheet[] | null;
  packet: Packet;
}) {
  const { r, score } = assessment,
    { facts, data } = input,
    { text: config } = models,
    target = r.target;
  const ai = mode !== "local",
    visual = mode === "full",
    deep = visual || mode === "analysis";
  const last =
    ai && deep
      ? reviewSnapshot(facts, r, models, privateMode, jd, goals)
      : snapshot(facts, r);
  const extra = r.checks
    .filter(
      (c) =>
        ["partial", "fail"].includes(c.state) && !["A2", "L1"].includes(c.id),
    )
    .map((c) => ({
      location: c.entry === undefined ? c.area : facts.entries[c.entry].title,
      message: c.title + " · " + c.note,
    }));
  let notes = annotate(
    sheets ?? [],
    r,
    ai && comments ? comments : [],
    data.findings,
    facts.entries,
    deep
      ? mergeFindings([
          ...(synthesis?.pointFindings ?? []),
          ...(synthesis?.findings ?? []),
        ])
      : undefined,
    input.originals,
    facts.skills,
  );

  if (deep)
    synthesis?.edits?.forEach(({ entry, point, action, draft }, order) => {
      const source = facts.entries[entry];
      const original = source?.points[point],
        id = source?.pointIds?.[point];
      if (!id || !original || original !== packet.entries[entry]?.points[point])
        return;
      const candidates = notes.filter(
        (n) =>
          !n.edit &&
          !["proof", "wording", "case", "dates", "change"].includes(
            n.rule ?? "",
          ) &&
          n.type !== "亮点" &&
          n.severity !== "优先" &&
          (n.lineId === id || n.targets?.some((t) => t.id === id)),
      );
      const code = issueCode({ title: "", body: action });
      const matches = candidates.filter((n) => code && issueCode(n) === code);
      const note = matches.length === 1 ? matches[0] : undefined;
      const edit = { original, action, draft, order };
      if (note) note.edit = edit;
      else if (!notes.some((n) => n.lineId === id && n.severity === "优先")) {
        const ref = resolveAnchor(
          (sheets ?? []).flatMap((s) => s.regions),
          { id, exact: original },
        );
        notes.push({
          entry,
          edit,
          lineId: id,
          targets: [ref],
          title: "调整经历表述",
          dimension: "表达质量",
          type: "AI",
          severity: "建议",
          body: action,
        });
      }
    });
  notes = prepareProof(notes, facts.entries, input.originals, target.tone);
  notes = curate(
    distribute(notes, facts.entries).notes,
    target.roles,
    sheets?.length,
    input.originals,
  );
  sourceOrder(notes);
  if (!deep) last.key += ai ? "comment" : "local";
  const diff = compare(previous?.last, last);
  if (diff && previous?.notes)
    recheckNotes(previous.notes, notes, sheets ?? []);
  const report: ReviewData = {
    ...data,
    sheets: sheets ?? [],
    score,
    run: {
      mode: ai && deep ? "deep" : ai ? "comment" : "local",
      previous: diff ? previous?.score : null,
    },
    notes,
    findings: [...data.findings, ...extra],
    evaluation: {
      ...r,
      visualCoverage: visual ? coverage(tasks) : undefined,
      localLayout:
        deep &&
        (!visual ||
          tasks.some(
            (t) => t.id === "M3" && ["失败", "部分完成"].includes(t.state),
          )),
      readings: deep ? synthesis?.dimensions : undefined,
      narrative: deep ? synthesis?.value : undefined,
      advice: deep ? synthesis?.advice : undefined,
      diff,
      comments: ai && comments ? comments : [],
      source: ai && comments ? config.model : "",
      deep: ai && deep,
    },
  };
  return { report, notes, last };
}

// Only retry missing pages. Keep verified pages, text results and the original scoring context.
