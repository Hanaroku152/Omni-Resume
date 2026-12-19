import {layoutMeasurements} from "./visualGeometry";
import {adaptFacts,decodeSlots,slotInput} from "./factSlots";
import {reviewSources,reviewPrompt,technicalExamples} from "./technicalReading";
import {perspectives} from "./perspective";
import type { Finding } from "./proofIssues";
import { distribute } from "./editorial";
import { issueCode } from "./proofAdvice";
import { curate } from "./curate";
import { prepareProof } from "./proofReading";
import { sourceOrder } from "./proofIssues";
import { resolveAnchor } from "./anchors";
import { synthesize, type Synthesis } from "./synthesis";
import { reconcile } from "./reconcile";
import type { Decision } from "./engine";
import { recheckNotes, annotate, type Sheet, type Note } from "./manuscript";
import { scoreReport } from "./competition";
import { candidateProfile, type PlanningOptions } from "./candidate";
import type { Facts, Snapshot } from "./engine";
import { compare, snapshot } from "./engine";
import type { Target } from "./profiles";
import { blocksScore, runReview, type Task, type Models } from "./scheduler";
import type { Packet, Comment } from "./judge";
import { pipeline } from "./registry";
import type {ResumeDocument as Input, ReviewData} from "./document";
interface Context {
  study?: string;
  facts: Facts;
  target: Target;
  sheets?: Sheet[] | null;
  planning: PlanningOptions;
}
// Combine the specific review with the cross-entry pass without suppressing
// a second metric, a second location, or a genuine multi-source conflict.
export function mergeFindings(items:Finding[]){
  const seen=new Set<string>();
  return items.filter(item=>{
    const key=JSON.stringify([!!item.highlight,issueCode(item)||item.title.trim(),
      item.refs.map(r=>JSON.stringify([r.entry,r.point,r.quote])).sort()]);
    if(seen.has(key))return false;
    seen.add(key);
    return true;
  });
}
export function beginEvaluation(context: Context, date = new Date()) {
  const { facts, target, sheets, planning } = context;
  const profile = candidateProfile(
    target,
    [facts.education,context.study].filter(Boolean).join("\n"),
    planning,
    date,
  );
  const visualFacts = facts.stable && sheets ? layoutMeasurements(sheets) : facts.visualFacts;
  function assess(rows: Decision[] = [], tasks: Task[] = [], deep = false) {
    const pageFills = sheets?.map((s) =>
      Math.max(0, ...s.regions.map((b) => b.y + b.h)),
    );
    const r = pipeline.evaluate(
      { ...facts, pageFills, visualFacts },
      target,
      deep ? rows.find((c) => c.matches)?.matches : undefined,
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
      profile,
    );
    return { r, pageFills, scorePending, score };
  }
  return { assess, profile };
}
type Assessment = ReturnType<ReturnType<typeof beginEvaluation>["assess"]>;
export async function reviewDocument(
  context: Context,
  options: Parameters<typeof runReview>[0],
  previous?: Synthesis,
  skipSummary?: AbortSignal,
) {
  const started=performance.now(),wallTime=Date.now();

  const { signal, progress } = options;
  const optionalSignal=skipSummary ? AbortSignal.any([signal,skipSummary]) : signal;
  let primary:Task[]=[];
  const notify=()=>{if(!signal.aborted)progress([...primary,...extra.tasks].map(t=>({...t})))};
  const extra=perspectives(options.data.text,options.models.text,options.cache,optionalSignal,notify);
  const source=slotInput(context.facts,options.data.text);
  const input=reviewSources(source,options.data.text);
  const extraction=source.entries.length
    ? extra.run("facts","核对简历信息",reviewPrompt,input,x=>{
        const slots=decodeSlots(x,source);
        const proofs=technicalExamples(x,input);
        return slots || proofs.length ? {slots,proofs} : undefined;
      },8500)
    : Promise.resolve(undefined);
  const reading=extra.analyze();
  const result = await runReview({
    ...options,
    parallelReading:reading,
    parallelFacts:extraction,
    progress:tasks=>{primary=tasks;notify()},
    combined: true,
    entryIds: context.facts.entries.map((e) => e.id),
  });
  signal.throwIfAborted();
  const [analysis,extracted]=await Promise.all([reading,extraction]);
  const {facts,evidence,study}=adaptFacts(context.facts,extracted?.slots);
  for(const {ref,method,quote,...reading} of extracted?.proofs??[]){
    const [i,index]=ref.split(".").map(Number);
    const entry=facts.entries[i];
    if(entry?.points[index]?.includes(method)&&entry.points[index].includes(quote))
      (entry.technicalProof??=[]).push({index,method,quote,...reading});
  }
  const { assess,profile }=beginEvaluation({...context,facts,study},new Date(wallTime));
  // Keep note anchors intact, but never promote an unimplemented plan as a highlight.
  const supported=(f:Finding)=>!f.highlight||!f.refs.some(ref=>facts.entries[ref.entry]?.excluded.includes(ref.point));
  result.findings=result.findings.filter(supported);
  signal.throwIfAborted();
  if(analysis?.finding && supported(analysis.finding))result.findings=mergeFindings([...result.findings,analysis.finding]);
  const reviewed=performance.now();
  const assessment = assess(result.rows, result.tasks, true);
  const scored=performance.now();
  let synthesis: Synthesis | undefined;
  if (options.data.text.entries.length && !assessment.scorePending) {
    const task: Task = {
      id: "synthesis",
      title: "综合解读",
      state: "执行中",
      ms: 0,
      reuse: 0,
    };
    primary=[...result.tasks,task];
    notify();
    const advice=assessment.score.career && options.data.text.roles.length
      ? extra.plan(assessment.score.career,analysis?.profile) : undefined;
    try {
      synthesis = await synthesize(
        options.models.text,
        options.data.text,
        assessment.r,
        result.goals,
        skipSummary ? AbortSignal.any([signal, skipSummary]) : signal,
        task,
        previous,
        assessment.score,
        result.findings,
        assessment.score.career?.room ?? profile.room,
        result.ledger,
        analysis?.profile,
        evidence.length?evidence:undefined,
        extracted?.proofs.length?extracted.proofs:undefined,
      );
    } catch (error) {
      if (!skipSummary?.aborted) throw error;
      task.state = "本地补充";
      task.title = "综合解读（已跳过）";
    }
    signal.throwIfAborted();
    const strategy=await advice;
    signal.throwIfAborted();
    if(strategy)synthesis={...(synthesis??{key:"",dimensions:[]}),advice:strategy};
    result.tasks.push(task);
  }
  if(synthesis?.findings)synthesis={...synthesis,findings:synthesis.findings.filter(supported)};
  result.tasks.push(...extra.tasks);
  if (result.findings.length)
    synthesis = {
      ...(synthesis ?? { key: "", dimensions: [] }),
      pointFindings: result.findings,
    };
  const timings={
    reviewMs:Math.round(reviewed-started),
    scoringMs:Math.round(scored-reviewed),
    synthesisMs:Math.round(performance.now()-scored),
    totalMs:Math.round(performance.now()-started),
    requests:result.tasks.reduce((n,t)=>n+(t.attempts??Number(!!t.requested)),0),
    reused:result.tasks.filter(t=>t.state==="复用").length,
    reportedTokens:result.tasks.reduce((n,t)=>n+(t.tokens??0),0),
    missingUsage: result.tasks.reduce((n,t) => n + Math.max(0,(t.attempts ?? Number(!!t.requested)) - (t.usage?.length ?? 0)),0),
    tokenUsage: result.tasks.map(t => ({
      stage: t.id, reused: t.reuse, calls: t.usage ?? [],
      retryTokens: t.usage?.filter(u => u.attempt > 1).reduce((sum,u) => sum + u.total,0),
    })),
  };
  return { ...result, assessment, synthesis,timings, assess };
}
function coverage(tasks:Task[]){
  const check=tasks.find(t=>t.id==="M3")?.visualCheck;
  if(check?.missing.length)return {total:check.pages,missing:check.missing};
}
export function reviewSnapshot(facts: Facts, r: Parameters<typeof snapshot>[1], models: Models, privateMode: boolean, jd: string, goals: {label:string;bonus:boolean}[]) {
  const last = snapshot(facts,r);
  const {text,vision} = models;
  last.key += JSON.stringify([text.model,text.baseUrl,vision.model,vision.baseUrl,privateMode,jd,goals,"deep-evidence-v2"]);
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
  const last = ai && deep ? reviewSnapshot(facts,r,models,privateMode,jd,goals) : snapshot(facts,r);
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
      ? mergeFindings([...(synthesis?.pointFindings ?? []), ...(synthesis?.findings ?? [])])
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
  notes = curate(distribute(notes, facts.entries).notes, target.roles, sheets?.length,input.originals);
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
      visualCoverage:visual ? coverage(tasks) : undefined,
      localLayout:
        deep &&
        (!visual ||
          tasks.some(
            (t) => t.id === "M3" && ["失败", "部分完成"].includes(t.state),
          )),
      readings: deep ? synthesis?.dimensions : undefined,
      narrative: deep ? synthesis?.value : undefined,
      advice:deep?synthesis?.advice:undefined,
      diff,
      comments: ai && comments ? comments : [],
      source: ai && comments ? config.model : "",
      deep: ai && deep,
    },
  };
  return { report, notes, last };
}

// Only retry missing pages. Keep verified pages, text results and the original scoring context.
export async function retryVisual(prior:Awaited<ReturnType<typeof reviewDocument>>,options:Parameters<typeof runReview>[0]){
  const old=prior.rows.filter(r=>r.id==="M3");
  const missing=options.sheets.flatMap((_,i)=>old[i]&&old[i].state!=="unknown"?[]:[i]);
  if(!missing.length)throw Error("No pages to retry");
  // Only a complete retry has the same page indices and fingerprint as the original request.
  const full = missing.length === options.sheets.length;
  const visual = full ? options.data.visual : {...options.data.visual,pages:missing.map((i,index)=>({...options.data.visual.pages[i],index}))};
  const patch=await runReview({...options,combined:true,visual:true,visionOnly:true,retryTransient:false,
    cache:full ? options.cache : new Map(),data:{...options.data,visual},sheets:missing.map(i=>options.sheets[i])});
  const task=patch.tasks[0];
  const check=task.visualCheck!;
  check.pages=options.sheets.length;
  check.missing=check.missing.map(n=>missing[n-1]+1);
  check.firstMissing=check.firstMissing?.map(n=>missing[n-1]+1);
  if(check.missing.length && check.missing.length<check.pages)task.state="部分完成";
  patch.rows.forEach((row,j)=>{
    const i=missing[j];
    row.comments?.forEach(c=>c.refs.forEach(r=>{if(r.source!=null)r.source=missing[r.source]}));
    old[i]={...row,page:i+1,title:old[i]?.title??row.title};
  });
  const rows=[...prior.rows.filter(r=>r.id!=="M3"),...old];
  const tasks=prior.tasks.map(t=>t.id==="M3"?task:t);
  return {...prior,rows,tasks,assessment:prior.assess(rows,tasks,true)};
}
