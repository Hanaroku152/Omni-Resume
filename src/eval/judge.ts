import {
  pointRole,
  contradictsBaseline,
  unsupportedDivision,
} from "./structure";
import { observing, beginCall } from "./loop";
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
  return s.replace(/https?:\/\/[^\s，。；、]+/gi, url => {
    if (/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+(?:[/?#]|$)/i.test(url)) return "[开源PR链接]";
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
export class OutputLimitError extends Error {}
export class ProviderError extends Error {
  constructor(public code: number) {
    super("请求失败 " + code);
  }
}
export function usesThinking(config: AgentConfig) {
  return (
    config.model === "deepseek-flash" &&
    (/^https:\/\/api\.deepseek\.com(?:\/|$)/i.test(config.baseUrl) ||
      /^http:\/\/127\.0\.0\.1:\d+\/__local_text\/v1$/.test(config.baseUrl))
  );
}
export type TokenUsage = { input?: number; output?: number; cached?: number; total: number };
export function parseUsage(raw: any): TokenUsage | undefined {
  const count = (v: unknown) => typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : undefined;
  const input = count(raw?.prompt_tokens) ?? count(raw?.input_tokens);
  const output = count(raw?.completion_tokens) ?? count(raw?.output_tokens);
  const cached = count(raw?.prompt_tokens_details?.cached_tokens) ?? count(raw?.prompt_cache_hit_tokens) ?? count(raw?.input_tokens_details?.cached_tokens);
  const total = count(raw?.total_tokens) ?? (input != null && output != null ? input + output : undefined);
  return total == null ? undefined : { total, input, output, cached };
}
export function requestJudge(
  config: AgentConfig,
  instruction: string,
  input: unknown,
  signal: AbortSignal,
  usage?: (tokens: number, detail?: TokenUsage) => void,
) {
  return requestModel(config, instruction, input, signal, usage, false);
}
export function requestSummary(
  config: AgentConfig,
  instruction: string,
  input: unknown,
  signal: AbortSignal,
  usage?: (tokens: number, detail?: TokenUsage) => void,
) {
  return requestModel(config, instruction, input, signal, usage, true);
}
async function requestModel(
  config: AgentConfig,
  instruction: string,
  input: unknown,
  signal: AbortSignal,
  usage?: (tokens: number, detail?: TokenUsage) => void,
  summarize = false,
) {
  const base = new URL(config.baseUrl);
  if (
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    !(
      base.protocol === "https:" ||
      (base.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(base.hostname))
    )
  )
    throw Error("请使用 HTTPS 或本机接口");
  const call = observing
    ? beginCall(config.model, instruction, input)
    : undefined;
  const start = performance.now();
  try {
    const response = await fetch(
      base.href.replace(/\/+$/, "") + "/chat/completions",
      {
        method: "POST",
        signal,
        redirect: "error",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        headers: {
          "Content-Type": "application/json",
          ...(config.apiKey
            ? { Authorization: "Bearer " + config.apiKey }
            : {}),
        },
        body: JSON.stringify({
          model: config.model,
          ...(usesThinking(config)
            ? {
                ...(summarize
                  ? { thinking: { type: "disabled" }, temperature: 0 }
                  : {
                      thinking: { type: "enabled" },
                      reasoning_effort: "high",
                    }),
                max_tokens: 16384,
                response_format: { type: "json_object" },
              }
            : {
                temperature: 0,
                ...((base.hostname==="api.deepseek.com" && /^deepseek-(chat|reasoner)$/.test(config.model) ||
                  base.hostname==="api.openai.com" && /^gpt-4(o|\.1)/.test(config.model)) &&
                  /json/i.test(instruction) ? {response_format:{type:"json_object"}} : {})
              }),
          messages: [
            { role: "system", content: instruction },
            { role: "user", content: input },
          ],
        }),
      },
    );
    if (call) call.status = String(response.status);
    if (!response.ok) throw new ProviderError(response.status);
    const result = await response.json();
    const content = result.choices?.[0]?.message?.content;
    const detail = parseUsage(result.usage);
    if (call) {
      call.tokens = detail?.total;
      if (typeof content === "string") call.content = content;
      call.status = "invalid";
    }
    if (detail) usage?.(detail.total, detail);
    if (result.choices?.[0]?.finish_reason === "length")
      throw new OutputLimitError();
    if (typeof content !== "string") throw Error("缺少回复");
    const parsed = parseReply(
      content.trim().replace(/^```(?:json)?\s*|\s*```$/gi, ""),
    );
    if (call) call.status = "parsed";
    return parsed;
  } finally {
    if (call) call.ms = Math.round(performance.now() - start);
  }
}

export function parseReply(raw: string) {
  try {
    return JSON.parse(raw);
  } catch (error) {
    const start = raw.indexOf("{");
    if (start <= 0 || /[\[\]}"]/.test(raw.slice(0,start))) throw error;
    return JSON.parse(raw.slice(start));
  }
}
