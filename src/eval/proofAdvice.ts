import { asserted } from "./claims";
import type { Note } from "./manuscript";

// Keep the percentile and its unit together. A sampling window does not
// establish where a clock starts or stops.
export function ambiguousLatency(point: string) {
  const claim = asserted(point);
  if (!/连接|并发|压测|吞吐|QPS|TPS/i.test(claim)) return;
  const matches = [
    ...claim.matchAll(
      /P(?:90|95|99)\s*(?:延迟|耗时)?\s*(?:为|约为|[:：=])?\s*\d+(?:\.\d+)?\s*(?:ms|毫秒|秒|s\b)/gi,
    ),
  ];
  if (
    matches.length !== 1 ||
    /端到端|端侧|客户端(?:收到|接收)|服务端(?:处理|耗时|延迟)|服务器处理|接口响应|首字节|首包|排队耗时|执行耗时|网络往返|从.{1,22}(?:到|至).{0,14}(?:接收|收到|返回|完成|结束)|计时起点|计时终点|RTT/i.test(
      claim,
    )
  )
    return;
  return matches[0][0];
}

const absolute =
  /(?:保证|确保)(?:缓存与数据库|数据库与缓存|缓存和数据库|数据库和缓存)(?:的)?最终一致(?:性)?(?=[。；;]|$)/;
export function cachePromise(point: string, context: string[]) {
  if (!/异步|订阅|binlog|变更日志/i.test(asserted(point))) return;
  // A qualified claim or a recovery mechanism elsewhere needs human judgment.
  if (
    context.some(
      (p) =>
        /补偿|重试|乱序|对账|死信|失败恢复|回放验证|故障注入/.test(p) &&
        /缓存|订阅|变更日志|binlog|redis|消费/i.test(p),
    )
  )
    return;
  const match = absolute.exec(point);
  if (
    !match ||
    !asserted(point).includes(match[0]) ||
    !/[，,]\s*$/.test(point.slice(0, match.index))
  )
    return;
  return match[0];
}

// Remove only a standalone, unqualified trailing promise, preserving Markdown.
export function omitPromise(source: string, quote: string) {
  if (source.split(quote).length !== 2) return source;
  for (const phrase of [quote, "**" + quote + "**"]) {
    const before = source.split(phrase);
    if (
      before.length === 2 &&
      /[，,]\s*$/.test(before[0]) &&
      /^[。]?$/.test(before[1])
    ) {
      return before[0].replace(/[，,]\s*$/, "") + before[1];
    }
  }
  return source;
}

function topic(n: Note) {
  const text = [n.title, n.body].join(" ");
  if (["case", "wording", "C3"].includes(n.rule || "")) return "";
  if (n.rule === "cachePromise" || /最终一致|缓存一致性/.test(text))
    return "cache";
  if (n.rule === "timing" || /计时|延迟口径|端到端|延迟.{0,8}起点/.test(text))
    return "timing";
  if (n.rule === "C2" || /对照基线|对照对象|比较基准/.test(text))
    return "baseline";
  if (n.rule === "L2" || /段落密度|超过三行|冗长/.test(text)) return "length";
  if (n.rule === "emphasis" || /加粗|粗体/.test(text)) return "bold";
  return "";
}

// Prefer the precise local diagnosis to repeated prose about the same issue.
// Retain unrelated advice, even where two findings share one source line.
export function consolidate(items: Note[]) {
  const priority = (n: Note) =>
    n.severity === "优先"
      ? 0
      : ["cachePromise", "C2", "C3", "emphasis", "timing"].includes(
            n.rule || "",
          )
        ? 1
        : n.rule === "proof"
          ? 2
          : n.edit?.action === n.body
            ? 4
            : 3;
  const seen = new Set<string>();
  return [...items]
    .sort((a, b) => priority(a) - priority(b))
    .filter((n) => {
      if (
        seen.has("cache") &&
        n.rule === "C4" &&
        /减少[^，。]{0,8}双写/.test(n.quote || n.body)
      )
        return false;
      const key = topic(n);
      if (key && seen.has(key)) return false;
      if (key) seen.add(key);
      const normalized = n.body.replace(/[\s，。；、！？]/g, "");
      if (seen.has(normalized)) return false;
      seen.add(normalized);
      return true;
    });
}
