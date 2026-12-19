import { reversedConditions } from "./proofContext";
import { asserted } from "./claims";
import type { Packet } from "./judge";
import type { Evaluation } from "./engine";
import { mask } from "./judge";

export type Cover = {
  portraits: string[];
  skills: { name: string; ref: string }[];
};
export type CoverSource = { title: string; excluded?: readonly number[] };
export type Narrative = {
  strength?: string;
  improvement?: string;
  portrait?: string;
  traits?: string[];
};

export function coverChoices(
  evaluation: Evaluation,
  portraits: { label: string }[],
  local: CoverSource[],
): Cover {
  const primary = evaluation.target.roles[0];
  const skills = evaluation.abilities
    .filter(
      (a) =>
        a.level >= 0.75 &&
        !a.language &&
        a.entry != null &&
        a.point != null &&
        !local[a.entry]?.excluded?.includes(a.point) &&
        a.name.length <= 12 &&
        mask(a.name) === a.name &&
        a.sources.some((s) => !s.startsWith("JD ")),
    )
    .sort(
      (a, b) =>
        Number(b.sources.includes(primary)) -
          Number(a.sources.includes(primary)) || b.level - a.level,
    )
    .map((a) => ({ name: a.name, ref: a.entry + "." + a.point }));
  return {
    portraits: portraits.map((p) => p.label),
    skills: skills.slice(0, 12),
  };
}

function resolve(id: unknown, packet: Packet, local: CoverSource[]) {
  if (typeof id !== "string" || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(id))
    return;
  const [i, j] = id.split(".").map(Number);
  const point = packet.entries[i]?.points[j];
  if (
    !point ||
    local[i]?.excluded?.includes(j) ||
    !point.replace(/\[隐藏\]/g, "").trim()
  )
    return;
  return { i, point };
}

// Text may summarize several points. Restrict claim checks to those points,
// and reject named attributions that borrow another entry's distinctive phrase.
export function scopeCover(
  text: string,
  ids: unknown,
  packet: Packet,
  local: CoverSource[],
  positive: boolean,
) {
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 3) return;
  const grouped = new Map<number, string[]>();
  for (const id of ids) {
    const ref = resolve(id, packet, local);
    if (!ref) return;
    const { i, point } = ref;
    grouped.set(i, [...(grouped.get(i) ?? []), point]);
  }
  const entries = Array.from(grouped, ([i, points]) => ({
    ...packet.entries[i],
    points,
  }));
  const source = entries.flatMap((e) => e.points).join("。");
  const claims = asserted(source);
  const facts = text.replace(
    /(?:尚未|没有|并未|未|不曾|能否|是否)(?:上线|合并|主导|独立负责)/g,
    "",
  );
  if (
    positive &&
    (!claims.replace(/[\s，。；、]/g, "") ||
      (/(?:上线|线上收益|合并|主导|独立负责|生产环境)/.test(facts) &&
        [...facts.matchAll(/上线|线上收益|合并|主导|独立负责|生产环境/g)].some(
          ([s]) => !claims.includes(s),
        )))
  )
    return;
  if(reversedConditions(text,source))return;
  const names = new Map<string, number[]>();
  packet.entries.forEach((e, i) => {
    for (const s of [e.heading, local[i]?.title]) {
      const name = s?.split(/[｜|]/)[0].trim();
      if (name && name.length >= 2 && text.includes(name))
        names.set(name, [...(names.get(name) ?? []), i]);
    }
  });
  for (const indexes of names.values())
    if (!indexes.some((i) => grouped.has(i))) return;
  const compact = (s: string) =>
    s.toLowerCase().replace(/[\s，。；、：·「」]/g, "");
  const all = packet.entries.map((e) => compact(e.points.join(" ")));
  const cited = compact(source);
  // At least one substantive token must connect the assessment to its source.
  const links = (s: string, original: string) =>
    [...s.matchAll(/[a-z][a-z0-9.+-]+|(?=([\u4e00-\u9fff]{2}))/gi)].some((m) =>
      original.includes((m[1] || m[0]).toLowerCase()),
    );
  if (!links(text, positive ? compact(claims) : cited)) return;
  for (const sentence of text.split(/[。！？；]/)) {
    const named = [...names].filter(([name]) => sentence.includes(name));
    const own =
      named.length === 1
        ? compact(named[0][1].flatMap((i) => grouped.get(i) ?? []).join(" "))
        : cited;
    const phrase = compact(sentence);
    for (let i = 0; i <= phrase.length - 5; i++) {
      const part = phrase.slice(i, i + 5);
      if (!own.includes(part) && all.some((p) => p.includes(part))) return;
    }
  }
  return { ...packet, entries };
}

export function coverTraits(
  raw: unknown,
  packet: Packet,
  cover: Cover,
  local: CoverSource[],
) {
  const tags = new Set<string>();
  if (!Array.isArray(raw)) return [];
  for (const t of raw.slice(0, 6)) {
    const ref = resolve(t?.ref, packet, local);
    if (!ref || typeof t?.name !== "string") continue;
    const tag = t.name.trim();
    if (
      !/^[\p{L}0-9+./ -]{2,10}$/u.test(tag) ||
      mask(tag) !== tag ||
      /分数|加分|满分|排名|顶级|精通|大师|必过|录用|主导|负责|已上线|未上线|^\d+$/.test(
        tag,
      )
    )
      continue;
    const known = cover.skills.some((s) => s.ref === t.ref && s.name === tag);
    if (!known && !asserted(ref.point).includes(tag)) continue;
    if ([...tags].some((v) => v.includes(tag) || tag.includes(v))) continue;
    tags.add(tag);
    if (tags.size === 3) break;
  }
  return [...tags];
}
