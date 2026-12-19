import type { ReviewData } from "./document";
import { asserted, hasOutcome } from "./claims";
import type { Note } from "./manuscript";

// A checked location, not a project name, connects a comment to a recommendation.
// Project names may repeat and PDF line ids can change across assessments.
export function chapterPriorities(data: ReviewData) {
  const { entries, notes = [], evaluation: e } = data;
  const slots = new Map<string, string>();
  entries.forEach((entry, i) =>
    entry.pointIds?.forEach((id, j) => {
      slots.set(id, slots.has(id) ? "" : i + "." + j);
    }),
  );
  const relevant = new Set(
    e?.abilities
      ?.filter((a) => a.level >= 0.75 && a.sources.includes(e.target.roles[0]))
      .map((a) => a.entry),
  );
  return notes
    .flatMap((n) => {
      if (
        n.type === "亮点" ||
        !n.body ||
        !n.title ||
        ["case", "wording", "A2", "L2"].includes(n.rule ?? "")
      )
        return [];
      const refs = [
        ...new Set(
          [n.lineId, ...(n.targets ?? []).map((t) => t.id)].flatMap((id) =>
            id && slots.get(id) ? [slots.get(id)!] : [],
          ),
        ),
      ];
      if (
        !refs.length ||
        (n.entry != null && !refs.some((ref) => ref.startsWith(n.entry + ".")))
      )
        return [];
      const critical = n.severity === "优先" || n.dimension === "前后一致性";
      const rank =
        (critical ? 100 : n.severity === "优化" ? 0 : 20) +
        (relevant.has(n.entry) ? 4 : 0) +
        (n.dimension === "成果说服力"
          ? 3
          : n.dimension === "技术合理性"
            ? 2
            : 0) +
        (n.rule === "proof" ? 1 : 0);
      return [{ n, refs, critical, rank }];
    })
    .sort((a, b) => b.rank - a.rank || a.refs[0].localeCompare(b.refs[0]));
}

function action(n: Note) {
  if (n.rule === "cachePromise")
    return "讲清异步更新的读写路径。若没有故障恢复记录，先说明已实现的机制，别承诺一定能恢复一致。";
  if (n.rule === "timing") return "先讲负载和延迟，再交代计时起点和终点。";
  if (n.rule === "featureWindow")
    return "按一次预测的时间点回溯，说明当时能拿到哪些特征。";
  return n.edit?.action;
}

// Work on a projection only. Editing, scoring, history and cached provider
// replies must not be mutated by generating an HTML report.
export function alignChapters(data: ReviewData): ReviewData {
  const { evaluation: e, score, entries } = data;
  if (!e || !score || !entries?.length) return data;
  const risks = chapterPriorities(data);
  const top = risks[0];
  const narrative = { ...e.narrative };
  const overlaps = (refs: string[], sources?: string[]) =>
    sources?.some((r) => refs.includes(r));
  const critical = risks.filter((r) => r.critical);
  const touched = new Set(critical.flatMap((r) => r.refs));
  // A flagged sentence can still establish an action. Restrict claims about
  // outcomes, without discarding a supported description of the work.
  const strength = narrative.strength ?? "";
  if (
    (hasOutcome(strength) ||
      /保证|始终|零故障|提升|降低|缩短|改善|增长|完全解决|全部归因/.test(
        asserted(strength),
      )) &&
    e.sources?.strength?.length &&
    e.sources.strength.every((s) => touched.has(s))
  )
    delete narrative.strength;
  if (
    top?.critical &&
    (!overlaps(top.refs, e.sources?.improvement) || !narrative.improvement)
  ) {
    const name =
      top.refs.length === 1
        ? entries[Number(top.refs[0].split(".")[0])]?.title
        : undefined;
    const issue = top.n.body.split(
      /(?<=[。！？])(?=建议|可以|请|删去|补充|改为)/,
    )[0];
    narrative.improvement =
      (name && !issue.includes(name) ? "「" + name + "」里，" : "") + issue;
  }
  const metrics = (s: string): string[] =>
    s.match(/\d+(?:\.\d+)?(?:%|ms|秒|倍|条|次)/g) ?? [];
  const reviews = score.entryReviews?.map((r) => {
    if (!r.text || !entries[r.entry]) return r;
    const values = new Set(metrics(r.text));
    const points = entries[r.entry].points;
    const conflict = critical.find((x) =>
      x.refs.some((ref) => {
        const [i, j] = ref.split(".").map(Number);
        if (i !== r.entry || !points[j]) return false;
        if (
          x.n.quote &&
          x.n.quote.length >= 4 &&
          points[j].includes(x.n.quote) &&
          r.text.includes(x.n.quote)
        )
          return true;
        return metrics(points[j]).some(
          (t) =>
            values.has(t) &&
            !points.some((p, k) => k !== j && metrics(p).includes(t)),
        );
      }),
    );
    return conflict
      ? {
          ...r,
          text:
            conflict.n.title.replace(/[。！？]$/, "") +
            "。核对原始记录后，再判断这项结果能说明什么。",
        }
      : r;
  });
  let career = score.career;
  if (Array.isArray(career?.pitches) && Array.isArray(career.steps)) {
    const pitches = career.pitches.map((p) => {
      const risk = risks.find(
        (r) =>
          r.refs.includes(p.entry + "." + p.point) &&
          (r.critical ||
            r.n.dimension === "成果说服力" ||
            r.n.dimension === "技术合理性"),
      );
      if (!risk) return p;
      // Preserve an interview question or scoped account. Avoid replacing a
      // concrete angle with editing instructions about an unrelated trade-off.
      if (
        p.angle &&
        !risk.critical &&
        !/保证|始终|全部归因|完全解决|一定能/.test(p.angle) &&
        (/核对|验证|能否|如何|是否|边界|未|取舍|对照/.test(p.angle) ||
          risk.n.rule === "M1")
      )
        return p;
      const focus = action(risk.n);
      const angle =
        focus && focus.length <= 86
          ? focus
          : "先讲「" +
            p.skill +
            "」的具体做法，面试前再核对原稿中“" +
            risk.n.title +
            "”这一处。";
      return { ...p, angle };
    });
    const steps = [...career.steps];
    if (top?.critical && steps[0]?.startsWith("先核对报告标出的关键信息。")) {
      const title = top.n.title.replace(/[。！？]$/, "");
      if (title && title.length <= 26)
        steps[0] = steps[0].replace(
          "先核对报告标出的关键信息。",
          "先处理原稿中“" + title + "”这一处。",
        );
    }
    // Keep calendar, ongoing work, application eligibility and JD constraints.
    // A concrete experiment can replace only an otherwise generic interview task.
    if (
      !career.limited &&
      career.activeEntry == null &&
      /^选一次实际交付准备技术追问/.test(steps[1] ?? "")
    ) {
      const growth = score.groups?.find(
        (g) =>
          g.id === "project" &&
          g.score != null &&
          (g.plan?.stages[1]?.target ?? 0) > g.score,
      )?.plan?.stages[1];
      if (growth?.title && growth.steps[0])
        steps[1] =
          "用「" +
          growth.title +
          "」准备面试，区分已验证的结果和准备补做的实验。";
    }
    career = { ...career, pitches, steps };
  }
  return {
    ...data,
    score: { ...score, career, entryReviews: reviews },
    evaluation: {
      ...e,
      narrative: Object.keys(narrative).length ? narrative : undefined,
    },
  };
}
