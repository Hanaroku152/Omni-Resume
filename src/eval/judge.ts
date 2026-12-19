import {
  pointRole,
  contradictsBaseline,
  unsupportedDivision,
} from "./structure";
import { requestJudge } from "./ai/gateway";
export * from "./ai/gateway";
export {parseUsage, type TokenUsage} from "./ai/usage";
import { placeholder, tonePrompt } from "./tone";
import { quickReview, groups } from "./skills";
import type { AgentConfig } from "../agent";
import type { Entry, Status } from "./engine";
import type { Target } from "./profiles";
export type Comment = {
  rule?: string;
  entry: number;
  state: Status;
  quote: string;
  note: string;
};
export interface Judge {
  name: string;
  run: (
    config: AgentConfig,
    packet: Packet,
    signal: AbortSignal,
  ) => Promise<Comment[]>;
}
export function mask(s: string) {
  // Strip credentials before considering any @-notation exceptions.
  // Markdown and PDF extraction can leave just the visible repository path.
  return s.replace(/(?:https?:\/\/|(?:git@|(?:www\.)?)(?:github\.com|gitlab\.com|gitee\.com)[/:])[^\s，。；、｜|]+/gi, url => {
    if (/^(?:https?:\/\/)?(?:www\.)?github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+(?:[/?#]|$)/i.test(url)) return "[开源PR链接]";
    if (/^https:\/\/(?:www\.)?arxiv\.org\/(?:abs|pdf)\/\d{4}\.\d+/i.test(url)) return "[论文链接]";
    return "[隐藏]";
  }).replace(/(?:sk-|gh[pousr]_|github_pat_)[\w-]{10,}|AKIA[A-Z0-9]{16}|(?:\+?86[- ]?)?1[3-9](?:[ -]?\d){9}/gi,"[隐藏]")
    .replace(/[\w.+-]+@[\w.-]+/g, match =>
      /^(?:Recall|Precision|NDCG|MRR|MAP|HitRate|Hits?|Top|Pass)@(?:[1-9]\d{0,4}|k)$/i.test(match) ||
      /^[a-z][\w-]*@v?\d{1,3}(?:\.\d{1,3}){1,2}$/i.test(match) ||
      /^(?:docker-compose|react|torch|numpy|cuda)@\d{1,3}$/i.test(match) ? match : "[隐藏]");
}
import { entryKind } from "./engine";
export function prepare(entries: Entry[], target: Target) {
  return {
    ...(target.tone ? { tone: target.tone } : {}),
    stage: target.stage,
    roles: target.roles.map(mask),
    requirements: target.needs.map((n) => ({ ...n, label: mask(n.label) })),
    entries: entries.map((e, entry) => ({
      entry,
      kind: entryKind(e),
      ...(e.heading ? { heading: mask(e.heading).slice(0, 180) } : {}),
      roles: e.points.map(pointRole),
      points: e.points.map(mask),
    })),
  };
}
type Prepared = ReturnType<typeof prepare>;
type Source = Prepared["entries"][number];
export type Packet = Omit<Prepared, "entries"> & {
  entries: (Omit<Source, "roles"> & Partial<Pick<Source, "roles">>)[];
};
export function verify(packet: Packet, raw: unknown): Comment[] {
  if (!Array.isArray(raw)) throw Error("模型结果格式异常");
  return packet.entries.map((item) => {
    const { entry, points } = item;
    const rows = raw.filter((x) => x?.entry === entry);
    const row = rows[0];
    if (
      rows.length !== 1 ||
      !["pass", "partial", "fail"].includes(row?.state) ||
      typeof row.quote !== "string" ||
      row.quote.trim().length < 4 ||
      row.quote.includes("[隐藏]") ||
      points.join("\n").split(row.quote).length !== 2 ||
      typeof row.note !== "string" ||
      !row.note.trim() ||
      placeholder(row.note) ||
      row.note.length > 400 ||
      (item.kind === "项目" && unsupportedDivision(row.note, [item])) ||
      contradictsBaseline(
        row.note,
        points.find((p) => p.includes(row.quote)) ?? "",
      )
    )
      return {
        entry,
        state: "unknown",
        quote: "",
        note: "未获得可回查的判定，本条不计入结果。",
      };
    const rule = groups.some(
      (g) =>
        g.id === row.rule &&
        g.id !== "M3" &&
        (g.id !== "M5" ||
          packet.roles.length ||
          packet.requirements.some((n) => !n.bonus)),
    )
      ? row.rule
      : "M4";
    return { entry, rule, state: row.state, quote: row.quote, note: row.note };
  });
}
const prompt = quickReview;
export const compatible: Judge = {
  name: "OpenAI 兼容接口",
  async run(config, packet, signal) {
    const raw = await requestJudge(
      config,
      prompt + tonePrompt(packet.tone),
      JSON.stringify({ ...packet, tone: packet.tone ?? "经典" }),
      signal,
    );
    return verify(packet, raw.comments);
  },
};
