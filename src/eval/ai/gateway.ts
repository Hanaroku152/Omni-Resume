import type { AgentConfig } from "../../agent";
import { observing, beginCall } from "../loop";
import { parseUsage, type TokenUsage } from "./usage";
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
export function requestJudge(
  config: AgentConfig,
  instruction: string,
  input: unknown,
  signal: AbortSignal,
  usage?: (tokens: number, detail?: TokenUsage) => void,
) {
  return requestModel(config, instruction, input, signal, usage, "high");
}
export function requestSummary(
  config: AgentConfig,
  instruction: string,
  input: unknown,
  signal: AbortSignal,
  usage?: (tokens: number, detail?: TokenUsage) => void,
) {
  return requestModel(config, instruction, input, signal, usage, "off");
}
export const requestLight: typeof requestJudge = (config,instruction,input,signal,usage) =>
  requestModel(config,instruction,input,signal,usage,"low");

async function requestModel(
  config: AgentConfig,
  instruction: string,
  input: unknown,
  signal: AbortSignal,
  usage: ((tokens: number, detail?: TokenUsage) => void) | undefined,
  effort: "high" | "low" | "off",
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
                ...(effort==="off"
                  ? { thinking: { type: "disabled" }, temperature: 0 }
                  : {
                      thinking: { type: "enabled" },
                      reasoning_effort: effort,
                    }),
                max_tokens: 16384,
                response_format: { type: "json_object" },
              }
            : {
                temperature: 0,
                ...(((base.hostname === "api.deepseek.com" &&
                  /^deepseek-(chat|reasoner)$/.test(config.model)) ||
                  (base.hostname === "api.openai.com" &&
                    /^gpt-4(o|\.1)/.test(config.model))) &&
                /json/i.test(instruction)
                  ? { response_format: { type: "json_object" } }
                  : {}),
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
    const result = await response.json().catch((error:unknown)=>{
      if (error instanceof SyntaxError) throw new ReplySyntaxError("envelope");
      throw error;
    });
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
    if (typeof content !== "string" || !content.trim()) throw new ReplySyntaxError("empty");
    const parsed = (
      typeof input === "string" && input.includes('"batchReview":true')
        ? parseBatchReply
        : parseReply
    )(content.trim().replace(/^```(?:json)?\s*|\s*```$/gi, ""));
    if (call) call.status = "parsed";
    return parsed;
  } finally {
    if (call) call.ms = Math.round(performance.now() - start);
  }
}

// Never retain parser messages: engines may include excerpts from the resume.
export class ReplySyntaxError extends SyntaxError {
  constructor(readonly kind: "envelope"|"empty"|"escape"|"string"|"truncated"|"bracket"|"separator"|"syntax", readonly offset?:number) {
    super(kind);
  }
}
function syntaxIssue(error:unknown, raw:string, base=0) {
  const message = error instanceof SyntaxError ? error.message : "";
  const at = /at position (\d+)/.exec(message);
  const offset = at ? Number(at[1]) : /unexpected end/i.test(message) ? raw.length : undefined;
  const kind = !raw.trim() ? "empty" :
    /escape|control character/i.test(message) ? "escape" :
    /unterminated string/i.test(message) ? "string" :
    offset===raw.length || /unexpected end/i.test(message) ? "truncated" :
    offset!=null && (raw[offset]==="}" || raw[offset]==="]") ? "bracket" :
    /expected (?:','|':')/i.test(message) ? "separator" : "syntax";
  return new ReplySyntaxError(kind,offset==null ? undefined : base+offset);
}
export function parseReply(raw: string) {
  try {
    return JSON.parse(raw);
  } catch (error) {
    const start = raw.indexOf("{");
    if (start <= 0 || /[\[\]}"]/.test(raw.slice(0, start))) throw syntaxIssue(error,raw);
    try { return JSON.parse(raw.slice(start)); }
    catch (inner) { throw syntaxIssue(inner,raw.slice(start),start); }
  }
}

/** Accept one redundant closing brace after a complete review object.
 * Only discard structural punctuation, never edit a quoted string or a value. */
export function parseBatchReply(raw: string) {
  try {
    return parseReply(raw);
  } catch (error) {
    if (!/^\s*\{\s*"reviews"\s*:\s*\[/.test(raw)) throw error;
    const stack: string[] = [];
    let quoted = false;
    for (let i = 0; i < raw.length; i++) {
      const c = raw[i];
      if (quoted && c === "\\") {
        i++;
        continue;
      }
      if (c === '"') {
        quoted = !quoted;
        continue;
      }
      if (quoted) continue;
      if (c === "[" || c === "{") stack.push(c);
      if (
        c === "}" &&
        stack.length === 2 &&
        stack[0] === "{" &&
        stack[1] === "[" &&
        /}\s*$/.test(raw.slice(0, i)) &&
        /^}\s*(?:,\s*\{\s*"entry"\s*:|\]\s*}\s*$)/.test(raw.slice(i))
      ) {
        let parsed;
        try { parsed = JSON.parse(raw.slice(0,i)+raw.slice(i+1)); }
        catch { throw error; }
        if (
          Array.isArray(parsed.reviews) &&
          parsed.reviews.every((r: { entry?: unknown }) =>
            Number.isInteger(r?.entry),
          )
        )
          return parsed;
        throw error;
      }
      if (c === "]" || c === "}") {
        if (stack.pop() !== (c === "]" ? "[" : "{")) throw error;
      }
    }
    throw error;
  }
}
