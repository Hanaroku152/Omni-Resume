import { taskUsage } from "./pipeline/usage";
import type { Task } from "./pipeline/task";
const key = "omni-eval:diagnostics:v1";
// Allow only bounded coordinates and fixed codes, never provider text.
function checks(value: unknown) {
  if (!Array.isArray(value)) return;
  return value.filter((v): v is string => typeof v === "string" &&
    /^[1-3]:(?:json(?::(?:envelope|empty|escape|string|truncated|bracket|separator|syntax)(?::[0-9]{1,8})?)?|alignment:(?:missing|rejected|absent|recovered):[0-9]{1,3}|synthesis:(?:strength|improvement|repairFailed)(?::(?:format|source|content|duplicate))?|portfolio:(?:lead|index|quote)|facts:(?:repairFailed|enum|ref|quote|shape|empty|slots|readings|grounding|links)|[0-9]{1,4}:(?:M[1246]|entry):(?:missing|state|point|quote|note|checked|findings|project|method|test|testShape|impact|impactShape|task|levels|scores|overall|owner|workEvidence|recovered))$/.test(v)).slice(0,80);
}
const issues = {
  shape: "返回格式异常",
  missing: "未返回页面",
  index: "页码缺失或重复",
  state: "判定值无效",
  citation: "批注或引文无法核对",
};
const states = [
  "排队",
  "执行中",
  "完成",
  "部分完成",
  "失败",
  "复用",
  "本地补充",
];
function cause(t: Task) {
  const s = t.reason ?? "";
  if (["已跳过","结构校验","请求异常"].includes(s)) return s;
  if (/超时/.test(s)) return "超时";
  if (/密钥|权限/.test(s)) return "认证或权限";
  if (/受限/.test(s)) return "限流";
  if (/截断/.test(s)) return "输出截断";
  if (/JSON/.test(s)) return "JSON 格式";
  if (/上限/.test(s)) return "内容过长";
  if (/截图/.test(s)) return "截图不可用";
  if (/跨域/.test(s)) return "连接或模型能力";
  if (/^接口返回 \d{3}$/.test(s)) return s;
  if (t.visualCheck?.issue) return issues[t.visualCheck.issue];
  return s ? "未通过检查" : "";
}
// No free-form strings from requests, responses, settings or errors.
export type Trace = { scoring?:number[][]; projects?:number[][]; projectScores?:number[][]; work?:number[][]; funnel?:number[]; dimensions?:number[][] };
function cleanTrace(t?:Trace) {
  if (!t) return;
  const vector = (v:unknown) => Array.isArray(v) ? v.slice(0,20).map(x =>
    Number.isSafeInteger(x) && x>=0 && x<=10000 ? x : 0) : [];
  const table = (v:unknown) => Array.isArray(v) ? v.slice(0,80).map(vector) : [];
  return {scoring:table(t.scoring), projects:table(t.projects), projectScores:table(t.projectScores), work:table(t.work), funnel:vector(t.funnel), dimensions:table(t.dimensions)};
}
export function diagnostic(
  tasks: Task[],
  source: "PDF" | "编辑器",
  outcome: "结束" | "停止" | "异常",
  elapsed: number,
  onlyVision = false,
  trace?:Trace,
) {
  return {
    time: new Date().toISOString(),
    source,
    outcome,
    ms: Math.round(elapsed),
    onlyVision,
    trace:cleanTrace(trace),
    tasks: tasks.map((t) => {
      const c = t.visualCheck;
      return {
        id: /^(?:M\d|JD|[BP]:\d+|facts|synthesis|portfolio|conflict|perspective|plan|strategy|profile)$/.test(
          t.id,
        )
          ? t.id
          : "其他",
        state: states.includes(t.state) ? t.state : "未知",
        ms: Math.round(t.ms),
        effort: t.requested ? t.effort : undefined,
        reasoningTokens: t.usage?.some(u=>u.reasoning!=null)
          ? t.usage.reduce((n,u)=>n+(u.reasoning??0),0) : undefined,
        queueMs:t.queueMs,
        requestMs:t.requestMs,
        factPoints:t.factCounts?.points,
        factReadings:t.factCounts?.readings,
        factGrounded:t.factCounts?.grounded,
        factMetrics:t.factCounts?.metrics,
        checks: checks(t.checks),
        proposed: t.findingsCount?.proposed,
        rejected: t.findingsCount?.rejected,
        limited: t.findingsCount?.limited,
        retained: t.findingsCount?.retained,
        reused: t.reuse,
        promptTokens: t.usage?.reduce((n,u)=>n+(u.cached!=null ? u.input??0 : 0),0),
        cachedTokens: t.usage?.reduce((n,u)=>n+(u.input!=null ? u.cached??0 : 0),0),
        ...taskUsage(t),
        cause: cause(t),
        retryCode: t.retryCode,
        pages: c?.pages,
        missing: c?.missing,
        firstMissing: c?.firstMissing,
      };
    }),
  };
}
type Log = ReturnType<typeof diagnostic>;
const allowedCauses = new Set([
  "已跳过","结构校验","请求异常",
  "",
  "超时",
  "认证或权限",
  "限流",
  "输出截断",
  "JSON 格式",
  "内容过长",
  "截图不可用",
  "连接或模型能力",
  "未通过检查",
  ...Object.values(issues),
]);
export function safeLog(value: unknown): Log | undefined {
  const r = value as Log;
  if (
    !r ||
    typeof r.time !== "string" ||
    !Number.isFinite(Date.parse(r.time)) ||
    !["PDF", "编辑器"].includes(r.source) ||
    !["结束", "停止", "异常"].includes(r.outcome) ||
    !Array.isArray(r.tasks) ||
    r.tasks.length > 500
  )
    return;
  const pages = (v?: number[]) =>
    Array.isArray(v) ? v.filter(Number.isInteger).slice(0, 100) : undefined;
  const count=(n:unknown)=>typeof n==="number" && Number.isSafeInteger(n) && n>=0 ? n : undefined;
  const tasks = r.tasks.filter(Boolean).map((t) => ({
    id:
      typeof t.id === "string" &&
      /^(?:M\d|JD|[BP]:\d+|facts|synthesis|portfolio|conflict|perspective|plan|strategy|profile)$/.test(
        t.id,
      )
        ? t.id
        : "其他",
    state: states.includes(t.state) ? t.state : "未知",
    ms: Number(t.ms) || 0,
    effort: ["off","low","high"].includes(t.effort ?? "") ? t.effort : undefined,
    reasoningTokens: count(t.reasoningTokens),
    queueMs:count(t.queueMs),
    requestMs:count(t.requestMs),
    factPoints:count(t.factPoints),
    factReadings:count(t.factReadings),
    factGrounded:count(t.factGrounded),
    factMetrics:count(t.factMetrics),
    checks: checks(t.checks),
    proposed: count(t.proposed),
    rejected: count(t.rejected),
    limited: count(t.limited),
    retained: count(t.retained),
    reused: count(t.reused)??0,
    promptTokens: count(t.promptTokens),
    inputTokens: count(t.inputTokens), outputTokens: count(t.outputTokens),
    totalTokens: count(t.totalTokens), cacheReadTokens: count(t.cacheReadTokens),
    retryTokens: count(t.retryTokens) ?? 0, missingUsage: count(t.missingUsage) ?? 0,
    cachedTokens: count(t.cachedTokens),
    attempts: Number(t.attempts) || 0,
    cause:
      typeof t.cause === "string" &&
      (allowedCauses.has(t.cause) || /^接口返回 \d{3}$/.test(t.cause))
        ? t.cause
        : "",
    retryCode: Number(t.retryCode) || undefined,
    pages: Number.isInteger(t.pages) ? t.pages : undefined,
    missing: pages(t.missing),
    firstMissing: pages(t.firstMissing),
  }));
  return {
    time: new Date(r.time).toISOString(),
    source: r.source,
    outcome: r.outcome,
    ms: Number(r.ms) || 0,
    onlyVision: r.onlyVision === true,
    trace:cleanTrace(r.trace),
    tasks,
  };
}
export function updatedLog(entry: Log, previous: string) {
  let data: unknown = [];
  try {
    data = JSON.parse(previous);
  } catch {
    /* replace incomplete history */
  }
  const all = [entry, ...(Array.isArray(data) ? data : [])]
    .map(safeLog)
    .filter(
      (r): r is Log =>
        !!r && Math.abs(Date.now() - Date.parse(r.time)) < 7 * 86400000,
    );
  // Final selection happens when the report opens, after scoring has finished.
  if (all[0]?.trace?.funnel.length && all[0].time===entry.time) {
    const prior=all.findIndex((x,i)=>i>0 && x.time===entry.time && x.source===entry.source);
    if(prior>0) all.splice(prior,1);
  }
  return JSON.stringify(all.slice(0, 20), null, 2);
}
let pending = Promise.resolve();
async function store(entry: Log) {
  if (
    typeof location !== "undefined" &&
    ["127.0.0.1", "localhost", "[::1]"].includes(location.hostname)
  ) {
    try {
      const response = await fetch("/__omni-diagnostics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(entry),
        redirect: "error",
        keepalive: true,
      });
      if (response.status === 204) return;
    } catch {
      /* static preview */
    }
  }
  try {
    const root = await navigator.storage.getDirectory();
    const folder = await root.getDirectoryHandle("logs", { create: true });
    const file = await folder.getFileHandle("omni-eval.json", { create: true });
    const content = updatedLog(entry, await (await file.getFile()).text());
    const writer = await file.createWritable();
    await writer.write(content);
    await writer.close();
  } catch {
    try {
      localStorage.setItem(
        key,
        updatedLog(entry, localStorage.getItem(key) ?? "[]"),
      );
    } catch {
      /* storage disabled */
    }
  }
}
export function recordDiagnostic(entry: Log) {
  pending = pending.then(() => store(entry)).catch(() => {});
  return pending;
}
