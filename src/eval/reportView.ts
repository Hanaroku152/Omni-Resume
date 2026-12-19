import {fallbackNotice} from "./pipeline/task";
import {criterionId} from "./domain/criteria";
import {dimensionOf, type DimensionId} from "./domain/dimensions";
import type { ReviewData } from "./document";

type Score = NonNullable<ReviewData["score"]>;
type Line = Score["groups"][number]["lines"][number];

function lineView(line: Line, kind: DimensionId | undefined) {
  const { name, entry, work, majorLabel, summary, overallStar, parts } = line;
  const rule = criterionId(name);
  const reason =
    kind === "research" || rule === "scan" || rule === "degree"
      ? line.reason
      : undefined;
  return {
    rule, name,
    entry,
    reason,
    majorLabel,
    summary,
    overallStar,
    school:
      rule === "university" && line.reason.endsWith(" · 参考档位")
        ? line.reason.split(" · ")[0]
        : undefined,
    needsWork: line.earned < line.max,
    work: work && {
      title: work.title ?? name,
      relevant: work.relevant,
      owned: work.owned,
      type: work.type,
      measured: work.measured,
      substantial: work.merit > 0,
      verified: work.depth > 0,
      strong: work.quality >= 30,
      place: place(work.platform),
    },
    parts: parts
      ?.filter(
        (p) =>
          p.max > 0 && ["experiment", "delivery", "engineering"].includes(criterionId(p.name) ?? ""),
      )
      .map((p) => ({
        rule: criterionId(p.name), name: p.name,
        needsWork: p.earned < p.max,
        reason: criterionId(p.name) === "engineering" ? p.reason : undefined,
      })),
  };
}

function place(platform?: string) {
  if (platform === "S+" || platform === "S") return "大厂";
  if (platform === "A") return "知名企业";
  return platform === "基础模型"
    ? "基础模型公司"
    : platform === "研究机构"
      ? platform
      : "";
}

// Keep the offline report interactive without publishing the scoring worksheet.
// Historical sessions already allocated the practice floor to individual groups.
// Render their original totals without modifying the saved session.
function scoreView(score: Score, legacy: boolean) {
  const {
    groups,
    extra,
    visualReview,
    scenarios,
    routes,
    entryReviews,
    total,
    core,
    overview,
    career,
    specialtySummary,
    dimensions,
    incomplete,
    layoutBasis,
    projectFocus,
    directions,
    strategy,
    standing,
    portrait,
  } = score;
  function scenario({
    scores,
    earned,
    protection,
    total,
    condition,
  }: Score["scenarios"][number]) {
    const segments = [groups.slice(0, 4), groups.slice(4)].map(
      (part, index) => {
        const max = part.reduce((sum, g) => sum + g.weight, 0);
        const value = part.reduce(
          (sum, g) => sum + earned[groups.indexOf(g)],
          index || legacy ? 0 : (protection ?? 0),
        );
        return max ? Math.round((value * 1000) / max) / 10 : null;
      },
    );
    const hint = legacy
      ? condition?.replace(
          /，附加分由 .*?未计入预测。/,
          "，可在简历中更新合并状态。",
        )
      : condition;
    return { scores, segments, total, condition: hint };
  }
  const workSource = (text: string) =>
    text.replace(/ · [^·]* · 同类取最高分$/, "");
  const measured = (visualReview?.lines ?? [])
    .flatMap((line) => line.parts ?? [])
    .filter((p) => p.earned != null && p.earned < p.max)
    .sort((a, b) => b.max - b.earned! - (a.max - a.earned!));
  return {
    total,
    core,
    overview,
    career,
    specialtySummary,
    dimensions,
    incomplete,
    layoutBasis,
    projectFocus,
    directions,
    strategy,
    standing,
    portrait,
    groups: groups.map(({ id, label, score, lines, plan }) => ({
      id: dimensionOf({id,label}), label,
      score,
      lines: lines.filter((l) => l.max > 0).map((l) => lineView(l, dimensionOf({id,label}))),
      plan: plan && { stages: plan.stages, target: plan.target },
    })),
    scenarios: scenarios.map(scenario),
    routes: (routes ?? []).map(({ kind, name, description, result }) => ({
      kind,
      name,
      description: legacy
        ? description
            .replace("只有新增可复核的证据才计分，面试练习本身不加分。", "")
            .replace("只采用当天可完成的内容和排版调整，不计入新的项目、实习或开源成果。", "先调整现有内容和排版。")
            .replace("仅获得录用不加分。", "")
        : description,
      result: scenario(result),
    })),
    visualReview: {
      lines: (visualReview?.lines ?? []).map((l) => ({
        name: l.name,
        parts: l.parts
          ?.filter((p) => p.earned != null)
          .map((p) => ({
            name: p.name,
            id: p.id,
            level: p.level,
            order: measured.indexOf(p),
            note: measured.includes(p) ? p.note : undefined,
          })),
      })),
    },
    entryReviews: (entryReviews ?? []).map(
      ({ entry, work, text, workAward, platform }) => ({
        entry,
        work,
        text,
        place: place(platform),
        workAward: workAward?.label,
      }),
    ),
    extra: extra && {
      label: extra.label,
      earned: extra.earned,
      lines: extra.lines.map(
        ({
          symbol,
          rare,
          name,
          earned,
          reason,
          entry,
          sourceEntries,
          occurrences,
        }) => ({
          symbol,
          rare,
          name,
          earned,
          entry,
          sourceEntries,
          reason: symbol === "work" ? workSource(reason) : reason,
          occurrences:
            symbol === "work" ? occurrences?.map(workSource) : occurrences,
        }),
      ),
    },
  };
}

export function reportView(data: ReviewData) {
  const {
    evaluation: e,
    score,
    name,
    displayName,
    historicalAt,
    decisions,
    sourceKind,
    run,
    sheets,
    entries,
    notes,
    pages,
  } = data;
  const order = [...new Set(e?.abilities.map((a) => a.rank ?? 0))].sort(
    (a, b) => a - b,
  );
  return {
    name,
    displayName,
    historicalAt,
    decisions,
    sourceKind,
    run,
    sheets,
    entries,
    notes,
    pages,
    score: score && scoreView(score, e?.version === "12.0"),
    evaluation: e && {
      target: {
        roles: e.target.roles,
        stage: e.target.stage,
        tone: e.target.tone,
        needs: e.target.needs.filter(n=>!n.semantic).map(({ bonus }) => ({ bonus })),
      },
      blockers: e.blockers,
      coverage: e.coverage,
      kinds: e.kinds,
      candidates: e.candidates,
      diff: e.diff,
      readings: e.readings,
      localLayout: e.localLayout,
      reviewNotice: fallbackNotice(e.fallbacks??[]),
      visualCoverage: e.visualCoverage,
      narrative: e.narrative,
      advice: e.advice,
      checks: e.checks.map(
        ({ id, state, entry, assessment, note, title, area, quote, page }) => ({
          id, page,
          state,
          entry,
          assessment,
          note,
          title,
          area,
          quote,
        }),
      ),
      abilities: e.abilities.map(
        ({
          name,
          entry,
          point,
          quote,
          excerpt,
          sources,
          label,
          level,
          weight,
          rank,
          language,
        }) => ({
          name,
          entry,
          point,
          quote,
          excerpt,
          sources,
          label,
          used: level >= 0.75,
          verified: level === 1,
          mentioned: level > 0,
          required: weight > 0,
          order: order.indexOf(rank ?? 0),
          language,
        }),
      ),
    },
  };
}

export type ReportViewModel = ReturnType<typeof reportView>;
