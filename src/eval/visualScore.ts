import type { Decision, Facts, VisualAxis } from "./engine";
import { scanLoad } from "./scanLoad";
import { groups, type RuleId, type Observation } from "./visualRules";

const round = (n: number) => Math.round(n * 10) / 10;
const defaultRule: Record<VisualAxis, RuleId> = {
  hierarchy: "section",
  spacing: "gap",
  alignment: "left",
  contrast: "contrast",
  finish: "rhythm",
};
const direct: Partial<Record<string, RuleId>> = {
  D1: "size",
  D2: "leading",
  D3: "bold",
  D4: "tracking",
  D5: "font",
  D6: "font",
  D7: "leading",
  D8: "mixed",
  D9: "style",
  L3: "balance",
};
const active = (c: Decision) => c.state === "partial" || c.state === "fail";
export function visualScore(
  checks: Decision[],
  facts: Facts,
  repairs?: ReadonlySet<string>,
) {
  const pages = facts.pageFills?.length ?? 0;
  const observations: Observation[] =
    facts.stable || facts.scanPages?.length
      ? [...(facts.visualFacts ?? [])]
      : [];
  const ramp = (n: number) => Math.min(1, Math.max(0, n));
  const scan = scanLoad(facts);
  const record = (id: RuleId, loss: number, note: string) =>
    observations.push({ id, loss, note });
  for (const c of checks) {
    if (c.state === "unknown" || c.state === "na") continue;
    if (c.id === "L1") {
      if (!facts.pdfSource) record("clip", 0, "预览未发现越界。");
      if (active(c))
        for (const message of facts.layout.length ? facts.layout : [c.note]) {
          const id = /超出|裁切|越界|截断/.test(message)
            ? "clip"
            : /图片|图标/.test(message)
              ? "assets"
              : /标题/.test(message)
                ? "orphan"
                : /空白页|没有可见内容/.test(message)
                  ? "balance"
                  : /重叠|遮挡/.test(message)
                    ? "overlap"
                    : "clip";
          record(
            id,
            id === "clip"
              ? 1
              : id === "assets"
                ? 0.8
                : id === "overlap"
                  ? 0.6
                  : 0.5,
            message,
          );
        }
    }
    const id = direct[c.id];
    if (!id || (id === "balance" && pages < 2)) continue;
    let loss = active(c) ? (c.state === "fail" ? 0.8 : 0.2) : 0;
    // Thresholds in the editor are prompts, not jumps in the grade.
    if (c.id === "D1" && facts.bodyPt != null)
      loss = Math.max(ramp((9 - facts.bodyPt) / 2), scan?.smallType ?? 0);
    if (c.id === "D2" && facts.lineRatio != null)
      loss = Math.max(ramp((1.3 - facts.lineRatio) / 0.36), scan?.dense ?? 0);
    if (c.id === "D3" && facts.boldRatio != null)
      loss = Math.max(ramp((facts.boldRatio - 40) / 20), scan?.emphasis ?? 0);
    if (c.id === "L3" && loss && facts.pageFills?.length)
      loss = ramp((0.24 - facts.pageFills!.at(-1)!) * 3);
    record(
      id,
      loss,
      c.note +
        (loss && !active(c)
          ? id === "size"
            ? " 多行正文较密，可适当增大字号。"
            : id === "leading"
              ? " 长段落行距偏紧。"
              : " 加粗较集中，可减少次要强调。"
          : ""),
    );
  }
  if (scan) {
    // Redistribute the wrapping penalty, so a cluster never charges the same long bullets twice.
    const clusters = observations.filter((e) => e.id === "cluster");
    const peak = Math.max(0, ...clusters.map((e) => e.loss));
    const shared = Math.min(scan.load * 4, peak * 3);
    if (shared > 0) {
      for (const e of clusters)
        if (e.loss)
          observations[observations.indexOf(e)] = { ...e, loss: shared / 3 };
    }
    const average = clusters.length
      ? clusters.filter((e) => e.loss).length / clusters.length
      : 0;
    record(
      "length",
      Math.max(0, scan.load - (shared * average) / 4),
      scan.reason,
    );
  } else if (facts.stable) {
    const counts = facts.entries
      .flatMap((e) => e.pointRows ?? [])
      .filter((n) => n > 0);
    if (
      counts.length &&
      !observations.some((e) => e.id === "cluster" && e.loss)
    )
      record(
        "length",
        Math.max(...counts) > 5 ? 0.5 : counts.some((n) => n > 3) ? 0.2 : 0,
        "最长条目为 " + Math.max(...counts) + " 行。",
      );
  }
  if (repairs) {
    for (const [i, o] of observations.entries()) {
      if (
        repairs.has(o.id) &&
        [
          "clip",
          "overlap",
          "orphan",
          "assets",
          "contrast",
          "secondary",
          "margin",
          "balance",
        ].includes(o.id)
      )
        observations[i] = { ...o, loss: 0 };
    }
  }
  const images = checks.filter(
    (c) =>
      c.id === "M3" &&
      c.page &&
      c.page > 0 &&
      c.page <= pages &&
      c.lineId &&
      c.quote &&
      c.state !== "unknown" &&
      c.state !== "na",
  );
  const covered = new Map<RuleId, Set<number>>();
  const reasons: {
    page: number;
    quote?: string;
    note: string;
    counted: boolean;
  }[] = [];
  const seen = new Set<string>();
  for (const c of images) {
    const page = c.page!;
    for (const axis of Object.keys(defaultRule) as VisualAxis[]) {
      const state = c.visual?.[axis];
      if (state !== "pass") continue;
      const id = defaultRule[axis];
      covered.set(id, (covered.get(id) ?? new Set()).add(page));
    }
    for (const id of c.visualPasses ?? [])
      covered.set(id, (covered.get(id) ?? new Set()).add(page));
    if (!active(c)) continue;
    for (const comment of c.comments ?? []) {
      const ref = comment.refs[0],
        id = comment.rule;
      const key = page + "-" + ref?.id;
      const axis = comment.axis,
        state = axis && c.visual?.[axis];
      const reason = {
        page,
        quote: ref?.exact ?? c.quote,
        note: comment.note,
        counted: false,
      };
      if (
        id &&
        ref?.exact &&
        ref.id &&
        (state === "partial" || state === "fail") &&
        !seen.has(key)
      ) {
        seen.add(key);
        const local = observations.find(
          (x) => x.loss && x.id === id && (!x.page || x.page === page),
        );
        const repeated = observations.some(
          (x) => x.loss && x.anchor === ref.id && x.page === page,
        );
        const sameCause =
          (id === "density" && (scan?.load ?? 0) > 0.3) ||
          (id === "result" &&
            observations.some((x) => x.id === "bold" && x.loss >= 0.5));
        if (sameCause) {
          reasons.push(reason);
          continue;
        }
        if (local) covered.set(id, (covered.get(id) ?? new Set()).add(page));
        if (!local && !repeated) {
          covered.set(id, (covered.get(id) ?? new Set()).add(page));
          observations.push({
            id,
            loss: state === "fail" ? 1 : 0.5,
            note: comment.note,
            page,
            anchor: ref.id,
          });
          reason.counted = true;
        }
      }
      reasons.push(reason);
    }
  }
  const lines = groups.map(([name, rules]) => {
    const reviewed = new Set<number>();
    const parts = rules.map(([id, label, max]) => {
      const entries = observations.filter((o) => o.id === id);
      const coverage = covered.get(id);
      coverage?.forEach((p) => reviewed.add(p));
      const worst = entries
        .slice()
        .sort((a, b) => b.loss - a.loss || (a.page ?? 0) - (b.page ?? 0))[0];
      const available = !!worst || !!coverage?.size;
      // One charge per cause and page, including duplicate local and model reports.
      // Whole-document rules keep their own loss. Missing pages contribute nothing.
      const sampled = new Set(coverage);
      for (const e of entries) if (e.page) sampled.add(e.page);
      const perPage = Array.from(sampled, (p) =>
        Math.max(0, ...entries.filter((e) => e.page === p).map((e) => e.loss)),
      );
      const loss = Math.max(
        0,
        ...entries.filter((e) => !e.page).map((e) => e.loss),
        perPage.reduce((a, b) => a + b, 0) / (perPage.length || 1),
      );
      const hint = !loss && /请核对|请确认|可微调|已在/.test(worst?.note ?? "");
      const severity = worst?.loss ?? 0;
      const level = !available
        ? "未核验"
        : severity >= 0.7
          ? "严重"
          : severity >= 0.3
            ? "明显"
            : loss > 0
              ? "轻微"
              : hint
                ? "提示"
                : "通过";
      const note =
        (worst?.page ? "第 " + worst.page + " 页 · " : "") +
        (worst?.note ??
          (available
            ? "已审阅页面未发现明显问题。"
            : "缺少可核验的依据或不适用。")) +
        (loss && sampled.size > 1
          ? " " +
            perPage.filter((n) => n > 0).length +
            " 页有问题，共核验 " +
            sampled.size +
            " 页。"
          : "");
      return {
        id,
        name: label,
        max,
        earned: available ? round(max * (1 - loss)) : null,
        level,
        note,
      };
    });
    const max = parts.reduce((n, p) => n + p.max, 0);
    const available = parts.filter((p) => p.earned != null);
    const weight = available.reduce((n, p) => n + p.max, 0);
    const earned = weight
      ? round(available.reduce((n, p) => n + p.earned!, 0))
      : null;
    const issues = available.filter((p) => p.earned! < p.max);
    const reason = issues.length
      ? issues.map((p) => p.name).join("、") + "需要复核。"
      : available.length
        ? "已核验 " + available.length + " 项，未发现明显问题。"
        : "缺少可核验的依据，未计分。";
    return {
      name,
      max,
      weight,
      earned,
      parts,
      reason,
      reviewed: reviewed.size,
    };
  });
  // Positive evidence is page-specific. Merely returning more pass flags
  // cannot dilute a defect. The headroom belongs to hierarchy and rhythm.
  const verifiedPages = new Set(
    images.filter((c) => c.visual).map((c) => c.page!),
  );
  const strength = (id: RuleId) => {
    // Reserve excellence for complete, obstacle-free readings with concrete examples.
    const confirmed = new Set(
      images
        .filter(
          (c) =>
            c.state === "pass" &&
            c.visual?.hierarchy === "pass" &&
            c.visual?.finish === "pass" &&
            c.visual?.spacing === "pass" &&
            c.visual?.contrast === "pass" &&
            c.visual?.alignment === "pass" &&
            c.visualPasses?.includes(id),
        )
        .map((c) => c.page),
    );
    for (const issue of observations)
      if (issue.loss && issue.id === id) {
        if (!issue.page) return 0;
        confirmed.delete(issue.page);
      }
    return confirmed.size / Math.max(1, pages);
  };
  const focus =
    2 * strength("section") + 2 * strength("entry") + 2 * strength("result");
  const rhythm = 2 * strength("rhythm");
  const highlight =
    strength("section") === 1 && strength("entry") === 1
      ? strength("result") === 1
        ? "经历标题和关键成果都很醒目，保留现在的层次就好。"
        : "分区清楚，扫一眼就能找到每段经历的标题。"
      : rhythm === 2
        ? "段落之间留白自然，顺着读下来不容易跳行。"
        : undefined;
  const peak = (...ids: RuleId[]) =>
    Math.max(
      0,
      ...observations.filter((e) => ids.includes(e.id)).map((e) => e.loss),
    );
  const limit = Math.min(
    scan?.readingLimit ?? 100,
    100 - Math.round(20 * peak("clip", "overlap")),
    100 - Math.round(24 * peak("contrast")),
    100 - Math.round(20 * peak("size", "leading")),
    // Very small type within tightly packed lines compounds eye strain.
    100 - Math.round(36 * Math.sqrt(peak("size") * peak("leading"))),
    100 - Math.round(16 * peak("orphan")),
  );
  const measured = lines.some((l) => l.weight > 0);
  const scored = measured
    ? lines.map((l) => {
        const loss = l.weight - (l.earned ?? 0);
        const reserve = l.parts.some((p) => p.id === "section")
          ? 6 - focus
          : l.parts.some((p) => p.id === "rhythm")
            ? 2 - rhythm
            : 0;
        return {
          name: l.name,
          max: l.max,
          earned: round(Math.max(0, l.max - loss - reserve)),
          reason: l.reason,
        };
      })
    : [];
  const score = measured
    ? Math.min(limit, Math.round(scored.reduce((n, l) => n + l.earned, 0)))
    : null;
  const pageEvidence = images.filter(
    (c) =>
      c.visual && c.visual.hierarchy && c.visual.contrast && c.visual.spacing,
  );
  const completeImages =
    pages > 0 && new Set(pageEvidence.map((c) => c.page)).size === pages;
  const local =
    facts.stable &&
    (scan ||
      ([facts.bodyPt, facts.lineRatio, facts.boldRatio].filter(
        (n) => n != null && Number.isFinite(n),
      ).length >= 2 &&
        facts.entries.reduce((n, e) => n + e.points.length, 0) < 3) ||
      (facts.bodyPt != null &&
        observations.some(
          (o) => o.page && ["density", "overlap", "margin"].includes(o.id),
        )));
  const available =
    measured &&
    (!!local || (completeImages && (facts.stable || !!facts.pdfSource)));
  return {
    lines,
    scored,
    score,
    limit,
    reasons,
    pages,
    available,
    highlight,
    reviewed: verifiedPages.size,
  };
}
