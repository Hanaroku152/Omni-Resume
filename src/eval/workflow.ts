import { chapterContext } from "./chapterContext";
import type { Finding } from "./proofIssues";
import { accumulate, summarizeUsage } from "./pipeline/usage";
import {extractEvidence,resolveEvidence} from "./verifiedFacts";
import { slotInput } from "./factSlots";
import {
  reviewSources,
  reviewPrompt,
} from "./technicalReading";
import { applyPitches, type Pitch } from "./applications";
import { perspectives } from "./perspective";
import { synthesize, type Synthesis } from "./synthesis";
import { runReview, visualFingerprint, type Task } from "./scheduler";
import { beginEvaluation, type Context } from "./scoring/evaluate";
import { mergeFindings } from "./report/assemble";
export { beginEvaluation, mergeFindings };
export { reviewSnapshot, assembleReport } from "./report/assemble";
export async function reviewDocument(
  context: Context,
  options: Parameters<typeof runReview>[0],
  previous?: Synthesis,
  skipSummary?: AbortSignal,
  previousTasks: Task[] = [],
) {
  const started = performance.now(),
    wallTime = Date.now();

  const { signal, progress } = options;
  const optionalSignal = skipSummary
    ? AbortSignal.any([signal, skipSummary])
    : signal;
  let primary: Task[] = [];
  const notify = () => {
    if (!signal.aborted)
      progress([...primary, ...extra.tasks].map((t) => ({ ...t })));
  };
  const extra = perspectives(
    options.data.text,
    options.models.text,
    options.cache,
    optionalSignal,
    notify,
    options.retryTransient,
  );
  const source = slotInput(context.facts, options.data.text);
  const input = reviewSources(source, options.data.text);
  const extraction = source.entries.length
    ? extra.run(
        "facts",
        "核对简历信息",
        reviewPrompt,
        input,
        (x,issue) => extractEvidence(x,input,issue),
        options.retryTransient ? 17000 : 8500,
        options.retryTransient,
      )
    : Promise.resolve(undefined);
  const reading = extra.analyze();
  const result = await runReview({
    ...options,
    confirmedRequirements: true,
    parallelReading: reading,
    parallelFacts: extraction,
    progress: (tasks) => {
      primary = tasks;
      notify();
    },
    combined: true,
    independentProof: true,
    entryIds: context.facts.entries.map((e) => e.id),
  });
  signal.throwIfAborted();
  const [analysis, extracted] = await Promise.all([reading, extraction]);
  const factTask=extra.tasks.find(t=>t.id==="facts");
  if(factTask) factTask.factCounts={
    points:input.entries.reduce((n,e)=>n+e.points.length,0),
    readings:extracted?.readingCount??0,
    grounded:extracted?.verified.length??0,
    metrics:extracted?.slots?.filter(s=>s[1]==="metric").length??0,
  };
  const { facts, evidence, study } = resolveEvidence(context.facts,extracted);
  // Only verified references influence relevance. Local rules own the weights.
  const { assess: baseAssess, profile } = beginEvaluation(
    { ...context, facts, study, rotations:analysis?.profile.rotations, projectLinks:analysis?.profile.projects, target:{...context.target,needs:result.goals} },
    new Date(wallTime),
  );
  // Keep note anchors intact, but never promote an unimplemented plan as a highlight.
  const supported = (f: Finding) =>
    !f.highlight ||
    !f.refs.some((ref) =>
      facts.entries[ref.entry]?.excluded.includes(ref.point),
    );
  result.findings = result.findings.filter(supported);
  signal.throwIfAborted();
  if (analysis?.finding && supported(analysis.finding))
    result.findings = mergeFindings([...result.findings, analysis.finding]);
  const reviewed = performance.now();
  let growth: import("./perspective").GrowthChoice | undefined;
  let picks:Pitch[] = [];
  let timeline:string[] | undefined;
  const decorate = (report:ReturnType<typeof baseAssess>)=>{
    if (report.score.career && picks.length)
      applyPitches(report.score.career,report.r.target.roles,report.score.applications,picks);
    const career=report.score.career;
    if (timeline && career && !career.limited && (!career.campus || career.graduation)) {
      career.steps=[career.steps[0]+timeline[0],timeline[1],timeline[2]+career.steps[2]];
    }
    return report;
  };
  const assess = (...args: Parameters<typeof baseAssess>) => decorate(baseAssess(args[0],args[1],args[2],growth));
  const scoringTasks = [...result.tasks, ...extra.tasks];
  let assessment = assess(result.rows, scoringTasks, true);
  const scored = performance.now();
  let synthesis: Synthesis | undefined;
  if (options.data.text.entries.length && !assessment.scorePending) {
    const task: Task = {
      id: "synthesis",
      title: "综合解读",
      state: "执行中",
      ms: 0,
      reuse: 0,
    };
    primary = [...result.tasks, task];
    notify();
    const cross=chapterContext(options.data.text,assessment.r,result.findings);
    const advice =
      assessment.score.career && options.data.text.roles.length
        ? extra.plan(assessment.score.career, analysis?.profile, assessment.score.growthOptions, assessment.score.applications, result.goals,cross)
        : undefined;
    try {
      synthesis = await synthesize(
        options.models.text,
        {...options.data.text,requirements:result.goals,entries:options.data.text.entries.map((e,i)=>({...e,kind:facts.entries[i]?.identity ?? e.kind}))},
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
        evidence.length ? evidence : undefined,
        extracted?.proofs.length ? extracted.proofs : undefined,
        facts.entries,
        cross,
        options.retryTransient,
      );
    } catch (error) {
      if (!skipSummary?.aborted) throw error;
      task.state = "本地补充";
      task.title = "综合解读（已跳过）";
    }
    signal.throwIfAborted();
    const strategy = await advice;
    signal.throwIfAborted();
    const plan=strategy?.advice;
    const anchor=plan && facts.entries[plan.ref.entry];
    const validPlan=anchor && plan && !anchor.excluded.includes(plan.ref.point) ? plan : undefined;
    timeline=validPlan?.timeline;
    picks = strategy?.picks.filter(p=>!facts.entries[p.entry]?.excluded.includes(p.point)) ?? [];
    if (strategy?.growth && !facts.entries[strategy.growth.ref.entry]?.excluded.includes(strategy.growth.ref.point)) {
      growth = strategy.growth;
      assessment = assess(result.rows, scoringTasks, true);
    } else decorate(assessment);
    if (validPlan)
      synthesis = {
        ...(synthesis ?? { key: "", dimensions: [] }),
        advice: validPlan,
      };
    result.tasks.push(task);
  }
  if (synthesis?.findings)
    synthesis = {
      ...synthesis,
      findings: synthesis.findings.filter(supported),
    };
  result.tasks.push(...extra.tasks);
  if (result.findings.length)
    synthesis = {
      ...(synthesis ?? { key: "", dimensions: [] }),
      pointFindings: result.findings,
    };
  const tasks = accumulate(previousTasks, result.tasks);
  const timings = {
    reviewMs: Math.round(reviewed - started),
    scoringMs: Math.round(scored - reviewed),
    synthesisMs: Math.round(performance.now() - scored),
    totalMs: Math.round(performance.now() - started),
    ...summarizeUsage(tasks),
  };
  return {
    ...result,
    tasks,
    currentTasks: result.tasks,
    assessment,
    synthesis,
    timings,
    assess,
  };
}
export async function retryVisual(
  prior: Awaited<ReturnType<typeof reviewDocument>>,
  options: Parameters<typeof runReview>[0],
) {
  const started = performance.now();
  const old = prior.rows.filter((r) => r.id === "M3");
  const missing = options.sheets.flatMap((_, i) =>
    old[i] && old[i].state !== "unknown" ? [] : [i],
  );
  if (!missing.length) throw Error("No pages to retry");
  // Only a complete retry has the same page indices and fingerprint as the original request.
  const full = missing.length === options.sheets.length;
  const visual = full
    ? options.data.visual
    : {
        ...options.data.visual,
        pages: missing.map((i, index) => ({
          ...options.data.visual.pages[i],
          index,
        })),
      };
  const cached = options.cache.get("M3");
  const patch = await runReview({
    ...options,
    combined: true,
    visual: true,
    visionOnly: true,
    retryTransient: false,
    cache: full ? options.cache : new Map(),
    data: { ...options.data, visual },
    sheets: missing.map((i) => options.sheets[i]),
  });
  const task = patch.tasks[0];
  const check = task.visualCheck!;
  check.pages = options.sheets.length;
  check.missing = check.missing.map((n) => missing[n - 1] + 1);
  check.firstMissing = check.firstMissing?.map((n) => missing[n - 1] + 1);
  if (check.missing.length && check.missing.length < check.pages)
    task.state = "部分完成";
  patch.rows.forEach((row, j) => {
    const i = missing[j];
    row.comments?.forEach((c) =>
      c.refs.forEach((r) => {
        if (r.source != null) r.source = missing[r.source];
      }),
    );
    old[i] = { ...row, page: i + 1, title: old[i]?.title ?? row.title };
  });
  // Publish only a full, verified set under its original key. Never replace
  // another run's cache or publish the subset with reindexed page numbers.
  if (!full && cached && !check.missing.length &&
      cached.key === await visualFingerprint(options.models.vision,options.data.visual,options.sheets)) {
    options.signal.throwIfAborted();
    if (options.cache.get("M3")===cached && old.every((r,i)=>r.page===i+1 && r.state!=="unknown") &&
        old.length===options.sheets.length && old.every((r,i)=>missing.includes(i)||cached.rows[i]===r))
      options.cache.set("M3",{...cached,rows:old});
  }
  const rows = [...prior.rows.filter((r) => r.id !== "M3"), ...old];
  const [merged] = accumulate(prior.tasks, [task]);
  const tasks = prior.tasks.map((t) => (t.id === "M3" ? merged : t));
  const reviewed = performance.now();
  const assessment = prior.assess(rows, tasks, true);
  const end = performance.now();
  const timings = {
    ...prior.timings,
    ...summarizeUsage(tasks),
    reviewMs: prior.timings.reviewMs + Math.round(reviewed - started),
    scoringMs: prior.timings.scoringMs + Math.round(end - reviewed),
    totalMs: prior.timings.totalMs + Math.round(end - started),
  };
  return {
    ...prior,
    rows,
    tasks,
    currentTasks: patch.tasks,
    assessment,
    timings,
  };
}
