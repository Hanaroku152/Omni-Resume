import type { Facts } from "./engine";
import { asserted } from "./claims";
import { headingIdentity, sectionIdentity, type Identity } from "./identity";
import { contributionAction, pointRole } from "./structure";
import { originalQuote } from "./anchors";
import {
  readTechnical,
  checkedExamples,
  taskScope,
  type reviewSources,
} from "./technicalReading";
import { adaptFacts, decodeSlots, type Slot } from "./factSlots";

type Input = ReturnType<typeof reviewSources>;
const types: Identity[] = ["工作实践", "项目", "开源贡献", "科研论文"];
// Keep separate changes on the same line bound to their own metric and
// units. This is an index into the text, never a score or a claim of success.
const pair =
  /(?:^|[，。；;、,])\s*(?:同时|其中|而)?([^，。；;、,\n]{1,30}?(?:由|从)\s*\d+(?:\.\d+)?\s*(?:%|ms|秒|毫秒|倍|万|[KMGT]i?B|QPS|个百分点|条|分钟|次)?\s*(?:提升至|降低至|增加至|降至|降到|提高到|提高至|缩短至|升至|减至|增至|→|->)\s*\d+(?:\.\d+)?\s*(?:%|ms|秒|毫秒|倍|万|[KMGT]i?B|QPS|个百分点|条|分钟|次))/gi;
function metricIndex(
  slots: Slot[] | undefined,
  input: Input,
  verified: { i: number; index: number; method: string; quote: string }[],
) {
  const result = slots?.filter((s) => s[1] !== "metric") ?? [];
  for (const { i, index, method, quote } of verified) {
    const point = input.entries[i].points[index];
    const scope = taskScope(point.text, method, quote);
    if (
      /团队|预期|目标是|拟将|有望|未实测|未验证|未通过|预计|计划|尚未实施|竞品|假设/.test(
        scope,
      )
    )
      continue;
    const found = Array.from(scope.matchAll(pair), (m) => m[1]);
    const values = found.length
      ? found
      : (slots
          ?.filter(([ref, k]) => ref === point.ref && k === "metric")
          .map((s) => s[2]) ?? []);
    for (const q of values) {
      if (result.length >= 24) break;
      if (
        scope.includes(q) &&
        q.length <= 80 &&
        originalQuote(point.text, q) &&
        asserted(scope).includes(q)
      )
        result.push([point.ref, "metric", q]);
    }
  }
  return result.length || slots ? result : undefined;
}

export function extractEvidence(raw: unknown, input: Input, issue?: (code:string)=>void) {
  const reasons = new Set<string>();
  const readings = readTechnical(raw, input, code=>reasons.add(code)) ?? [];
  reasons.forEach(code=>issue?.(code));
  const proofs = checkedExamples(readings, input);
  const parsed = decodeSlots(raw, input);
  const links = (raw as { links?: unknown })?.links;
  const fields = raw as {readings?:unknown;slots?:unknown};
  const rows = fields?.readings;
  if (!Array.isArray(rows)) issue?.("shape");
  else if (rows.length !== readings.length) issue?.("readings");
  if (!parsed) issue?.("slots");
  if (links !== undefined && !Array.isArray(links)) issue?.("links");
  const role = input.roles[0];
  const verified = readings.flatMap(
    ([ref, owner, depth, stage, proof, impact, method, quote]) => {
      const [i, index] = ref.split(".").map(Number);
      const entry = input.entries[i];
      const text = entry.points[index].text;
      if (
        !["参与", "主导"].includes(owner) ||
        depth === "无实现" ||
        stage === "未交付" ||
        method.length < 5 ||
        pointRole(text) !== "正文" ||
        /仅旁听|仅观摩|未参与|未负责|未实现|拟开展/.test(method)
      )
        return [];
      const scope = taskScope(text, method, quote);
      if (
        !asserted(scope).includes(method.replace(/[。；]$/, "")) ||
        !contributionAction(scope) ||
        /^(?:同事|导师|团队|他人|计划|后续计划|打算|仅旁听)/.test(scope.trim())
      )
        return [];
      const options = Array.isArray(links)
        ? links
            .slice(0, 24)
            .filter(
              (x) =>
                Array.isArray(x) &&
                x.length === 4 &&
                x[0] === ref &&
                x.every((a: unknown) => typeof a === "string"),
            )
        : [];
      const link = options.length === 1 ? options[0] : undefined;
      const heading = entry.heading;
      const kind = link?.[2] as Identity;
      const identity =
        types.includes(kind) &&
        link[3].length <= 80 &&
        originalQuote(heading, link[3]) &&
        (kind !== "工作实践" ||
          /任职|实习生|工程师|就职|工作经历|engineering intern|engineer|employ/i.test(
            heading + " " + entry.section,
          )) &&
        (kind !== "开源贡献" ||
          /贡献|上游|pull request|\bPR\b/i.test(heading + text)) &&
        (kind !== "科研论文" ||
          /课题|科研|论文|学术|research|paper/i.test(heading + text))
          ? kind
          : undefined;
      const direct =
        link?.[1] === "直接" &&
        role &&
        method.length >= 6 &&
        !/^(?:熟悉|了解|学习|掌握|使用了?$)/.test(method)
          ? role
          : undefined;
      return [
        {
          i,
          index,
          method,
          owner,
          depth,
          stage,
          proof,
          impact,
          quote,
          direct,
          identity,
        },
      ];
    },
  );
  // Treat attribution as a point-level exclusion only when the reading
  // explicitly quotes its subject. adaptFacts also checks for mixed clauses.
  const negatives: Slot[] = [];
  for (const [ref, owner, , , , , , quote] of readings) {
    if (owner === "他人" && /同事|他人|旁听|导师|团队|观摩|未参与/.test(quote))
      negatives.push([ref, "other", quote]);
    if (
      owner === "计划" &&
      /计划|拟于|拟开展|待开发|尚未开始|未启动|打算|准备实现/.test(quote)
    )
      negatives.push([ref, "planned", quote]);
  }
  const slots = metricIndex(
    negatives.length ? [...negatives, ...(parsed ?? [])] : parsed,
    input,
    verified,
  );
  const empty = Array.isArray(rows) && !rows.length &&
    Array.isArray(fields.slots) && !fields.slots.length && (links === undefined || (Array.isArray(links) && !links.length));
  if (empty) issue?.("empty");
  if (readings.length && !verified.length && !proofs.length) issue?.("grounding");
  // An empty optional slots array cannot validate a malformed technical response.
  return slots?.length || proofs.length || verified.length || empty || readings.length
    ? { slots, proofs, verified, readingCount: readings.length }
    : undefined;
}

// Apply only source-backed facts. Neither model difficulty nor an owner label
// awards points. A technical example must still pass local method/result checks.
export function resolveEvidence(
  f: Facts,
  extracted?: ReturnType<typeof extractEvidence>,
) {
  const resolved = adaptFacts(f, extracted?.slots);
  if (!extracted?.verified?.length) return resolved;
  for (const [i, e] of resolved.facts.entries.entries()) {
    const hints = extracted.verified.filter(
      (h) =>
        h.i === i &&
        e.points[h.index] &&
        originalQuote(e.points[h.index], h.method),
    );
    const identities = new Set(
      hints.flatMap((h) => (h.identity ? [h.identity] : [])),
    );
    const kind = identities.size === 1 ? [...identities][0] : undefined;
    if (
      kind &&
      !headingIdentity(e.heading || e.title) &&
      !sectionIdentity(e.group) &&
      (!/项目|作品|projects?/i.test(e.group) ||
        /实习|工作/.test(e.group) ||
        kind !== "工作实践")
    )
      e.identity = kind;
    e.directTasks = hints.flatMap((h) =>
      h.direct ? [{ index: h.index, role: h.direct, method: h.method }] : [],
    );
    e.technicalProof = hints.flatMap((h) => {
      const confirmed = extracted.proofs.find(
        (p) => p.ref === i + "." + h.index,
      );
      return confirmed && originalQuote(e.points[h.index], confirmed.quote)
        ? [{ ...confirmed, index: h.index }]
        : [];
    });
  }
  return resolved;
}
