import type { Decision, Facts, VisualAxis } from "./engine";
import { scanLoad } from "./scanLoad";
import { groups, type RuleId, type Observation } from "./visualRules";

const round = (n: number) => Math.round(n * 10) / 10;
const defaultRule: Record<VisualAxis, RuleId> = {
  hierarchy: "section",
  spacing: "gap",
  alignment: "left",
  contrast: "contrast",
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
export function visualScore(checks: Decision[], facts: Facts) {
  const pages = facts.pageFills?.length ?? 0;
  const observations: Observation[] = facts.stable
    ? [...(facts.visualFacts ?? [])]
    : [];
  const scan = scanLoad(facts);
  const record = (id: RuleId, loss: number, note: string) =>
    observations.push({ id, loss, note });
  for (const c of checks) {
    if (c.state === "unknown" || c.state === "na") continue;
    if (c.id === "L1") {
      if (!facts.pdfSource) record("clip", 0, "预览未发现越界。");
      if (active(c))
        for (const message of facts.layout.length ? facts.layout : [c.note]) {
          const id = /图片|图标/.test(message)
            ? "assets"
            : /标题/.test(message)
              ? "orphan"
              : /空白页|没有可见内容/.test(message)
                ? "balance"
                : /重叠|遮挡/.test(message)
                  ? "overlap"
                  : "clip";
          record(id, id === "clip" ? 1 : id === "assets" ? 0.8 : 0.5, message);
        }
    }
    const id = direct[c.id];
    if (!id || (id === "balance" && pages < 2)) continue;
    let loss = active(c) ? (c.state === "fail" ? 0.8 : 0.2) : 0;
    if (c.id === "D1")
      loss = Math.max(
        loss && ((facts.bodyPt ?? 9) < 7.5 ? 0.8 : 0.4),
        scan?.smallType ?? 0,
      );
    if (c.id === "D2")
      loss = Math.max(
        loss && ((facts.lineRatio ?? 2) < 1.05 ? 0.7 : 0.4),
        scan?.dense ?? 0,
      );
    if (c.id === "D3")
      loss = Math.max(
        loss && ((facts.boldRatio ?? 0) > 65 ? 0.8 : 0.5),
        scan?.emphasis ?? 0,
      );
    if (c.id === "L3" && loss) loss = 0.4;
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
      scan.reason + (scan.readingLimit < 100 ? " 小字号与连续长段同时出现，排版最高 " + scan.readingLimit + " 分。" : "") + (shared ? " 连续长段已单列，扣分不叠加。" : ""),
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
  const scored = lines.flatMap((l) =>
    l.earned == null
      ? []
      : [{ name: l.name, max: l.weight, earned: l.earned, reason: l.reason }],
  );
  const total = scored.reduce((n, l) => n + l.max, 0);
  const limit =
    facts.stable &&
    facts.visualFacts?.some((e) => e.id === "clip" && e.loss === 1)
      ? Math.min(80, scan?.readingLimit ?? 100)
      : scan?.readingLimit ?? 100;
  const score = total
    ? Math.min(
        limit,
        Math.round((100 * scored.reduce((n, l) => n + l.earned, 0)) / total),
      )
    : null;
  return {
    lines,
    scored,
    score,
    limit,
    reasons,
    pages,
    reviewed: new Set(images.filter((c) => c.visual).map((c) => c.page)).size,
  };
}
