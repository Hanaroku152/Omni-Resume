import {conflictsWithText} from "../proofContext";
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

export function finalizeProof(notes:Note[], facts:Facts, originals:Map<string,string>, target:Assessment["r"]["target"], pages?:number, trace?:import("../diagnostics").Trace) {
  const prepared = prepareProof(notes, facts.entries, originals, target.tone);
  const distributed = distribute(prepared, facts.entries).notes;
  const funnel = [notes.length,prepared.length];
  const selected = curate(distributed, target.roles, pages, originals, funnel);
  if(trace) {
    // candidates, prepared, distributed, admissible, duplicate skips, selected
    trace.funnel=funnel;
    const labels=["经历价值","方案取舍","成果说服力","岗位匹配","表达质量","视觉与排版","基础检查","语言表达","叙事逻辑","技术合理性","前后一致性","内容价值"];
    trace.dimensions=[...labels,"其他"].map(d=>
      [notes,distributed,selected].map(list=>list.filter(n=>d==="其他" ? !labels.includes(n.dimension??"") : n.dimension===d).length));
  }
  sourceOrder(selected);
  for(const note of selected) delete note.impact;
  return selected;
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
          ...(synthesis?.pointFindings ?? []).map((f,i)=>({...f,reviewId:"f"+i})),
          ...(synthesis?.findings ?? []),
        ])
      : undefined,
    input.originals,
    facts.skills,
  );

  const verdicts=synthesis?.verdicts;
  if(deep && verdicts) notes=notes.filter(n=>{
    const decision=n.reviewId && verdicts[n.reviewId];
    if(!decision || n.type==="核对" || n.dimension==="前后一致性" || n.severity==="优先")return true;
    if(decision==="omit")return false;
    n.impact=decision;
    if(n.type!=="亮点")n.severity=decision==="critical"?"优先":decision==="minor"?"优化":"建议";
    return true;
  });
  if (deep)
    synthesis?.edits?.forEach(({ entry, point, action, draft, reviewId }, order) => {
      if(reviewId && verdicts?.[reviewId]==="omit")return;
      const source = facts.entries[entry];
      const original = source?.points[point],
        id = source?.pointIds?.[point];
      if (!id || !original || original !== packet.entries[entry]?.points[point])
        return;
      if (conflictsWithText(action,source.points,point)) return;
      if (reviewId && !notes.some(n=>n.reviewId===reviewId && n.lineId===id && n.type==="AI" &&
        n.targets?.length===1 && !n.edit && n.severity!=="优先")) return;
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
      // Keep an unambiguous writing edit on its own anchored annotation.
      const prose = notes.filter(n=>n.rule==="M4" && !n.edit && n.type!=="亮点" &&
        n.entry===entry && n.lineId===id && n.targets?.length===1);
      const linked=reviewId && notes.find(n=>n.reviewId===reviewId && n.lineId===id);
      const note = linked || (matches.length === 1 ? matches[0] :
        !matches.length && !code && prose.length===1 && draft ? prose[0] : undefined);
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
  notes=notes.filter(n=>{
    if(n.type!=="AI" || !n.lineId || n.entry==null || n.targets?.length!==1)return true;
    const idx=facts.entries[n.entry]?.pointIds?.indexOf(n.lineId)??-1;
    if(idx>=0 && conflictsWithText(n.title+" "+n.body,facts.entries[n.entry].points,idx))return false;
    return true;
  });
  for(const note of notes) {
    delete note.reviewId;
    if(note.type==="AI")note.body=note.body.replace(/(^|[。！？])\s*最小改法[：:]\s*/g,"$1");
  }
  const trace:import("../diagnostics").Trace={};
  notes = finalizeProof(notes, facts, input.originals, target, sheets?.length,trace);
  if (!deep) last.key += ai ? "comment" : "local";
  const diff = assessment.scorePending || score.total == null || previous?.score == null
    ? null : compare(previous.last, last);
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
      sources: deep ? synthesis?.sources : undefined,
      narrative: deep ? synthesis?.value : undefined,
      advice: deep ? synthesis?.advice : undefined,
      diff,
      comments: ai && comments ? comments : [],
      source: ai && comments ? config.model : "",
      deep: ai && deep,
    },
  };
  return { report, notes, last, trace };
}

// Only retry missing pages. Keep verified pages, text results and the original scoring context.
