import type { Finding } from "./proofIssues";
import { accumulate, summarizeUsage } from "./pipeline/usage";
import { adaptFacts, decodeSlots, slotInput } from "./factSlots";
import {
  reviewSources,
  reviewPrompt,
  technicalExamples,
} from "./technicalReading";
import { perspectives } from "./perspective";
import { synthesize, type Synthesis } from "./synthesis";
import { runReview, type Task } from "./scheduler";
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
  );
  const source = slotInput(context.facts, options.data.text);
  const input = reviewSources(source, options.data.text);
  const extraction = source.entries.length
    ? extra.run(
        "facts",
        "核对简历信息",
        reviewPrompt,
        input,
        (x) => {
          const slots = decodeSlots(x, source);
          const proofs = technicalExamples(x, input);
          return slots || proofs.length ? { slots, proofs } : undefined;
        },
        8500,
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
    entryIds: context.facts.entries.map((e) => e.id),
  });
  signal.throwIfAborted();
  const [analysis, extracted] = await Promise.all([reading, extraction]);
  const { facts, evidence, study } = adaptFacts(
    context.facts,
    extracted?.slots,
  );
  // Auxiliary technical readings inform the explanation only. In particular
  // the model's "复杂" label cannot establish both implementation and outcome.
  const { assess, profile } = beginEvaluation(
    { ...context, facts, study, target:{...context.target,needs:result.goals} },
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
  const assessment = assess(result.rows, [...result.tasks, ...extra.tasks], true);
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
    const advice =
      assessment.score.career && options.data.text.roles.length
        ? extra.plan(assessment.score.career, analysis?.profile)
        : undefined;
    try {
      synthesis = await synthesize(
        options.models.text,
        {...options.data.text,requirements:result.goals},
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
      );
    } catch (error) {
      if (!skipSummary?.aborted) throw error;
      task.state = "本地补充";
      task.title = "综合解读（已跳过）";
    }
    signal.throwIfAborted();
    const strategy = await advice;
    signal.throwIfAborted();
    if (strategy)
      synthesis = {
        ...(synthesis ?? { key: "", dimensions: [] }),
        advice: strategy,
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
