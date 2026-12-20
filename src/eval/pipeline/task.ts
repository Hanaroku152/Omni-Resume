import { ReplySyntaxError } from "../ai/gateway";
import { judgeRules, requiredReview } from "../scoring/policy";
import type { TokenUsage } from "../ai/usage";
export type Task = {
  id: string;
  title: string;
  state: "排队" | "执行中" | "完成" | "部分完成" | "失败" | "复用" | "本地补充";
  ms: number;
  queueMs?: number;
  requestMs?: number;
  notesOnly?: boolean;
  factCounts?: {points:number; readings:number; grounded:number; metrics:number};
  findingsCount?: { proposed: number; rejected: number; limited: number; retained?: number };
  tokens?: number;
  usage?: (TokenUsage & { attempt: number })[];
  checks?: string[];
  effort?: "off" | "low" | "high";
  attempts?: number;
  elapsedMs?: number;
  requested?: boolean;
  reuse: number;
  reason?: string;
  visualCheck?: {
    pages: number;
    missing: number[];
    firstMissing?: number[];
    issue?: "missing" | "index" | "state" | "citation" | "shape";
  };
  retryCode?: number;
};
export function recordUsage(task: Task) {
  return (total: number, detail?: TokenUsage) => {
    task.tokens = (task.tokens ?? 0) + total;
    task.usage = [
      ...(task.usage ?? []),
      { ...detail, total, attempt: task.attempts ?? 1 },
    ];
  };
}
export function blocksScore(t: Task) {
  return (
    !t.notesOnly &&
    (!Object.hasOwn(judgeRules, t.id) || requiredReview(t.id)) &&
    !t.id.startsWith("P:") &&
    (t.state === "失败" || t.state === "部分完成")
  );
}

export function fallbackReviews(tasks: Task[]) {
  return tasks
    .filter(
      (t) =>
        !blocksScore(t) &&
        (t.state === "失败" ||
          t.state === "部分完成" ||
          t.state === "本地补充") &&
        (["M5", "JD", "facts", "portfolio"].includes(t.id) || t.id.startsWith("B:") || t.id.startsWith("P:")),
    )
    .map((t) => t.id)
    .sort();
}

export function fallbackNotice(ids: string[]) {
  return [
    ids.includes("portfolio") && "跨经历分析未完成，独立交付与项目互补性可能未充分计入",
    ids.some(id=>id.startsWith("B:") || id.startsWith("P:")) && "部分经历审阅未完成，仅保留已核验的判断和批注",
    ids.includes("JD") && "岗位描述未能完整解析，已按设置中的要求核对",
    ids.includes("M5") && "岗位审阅未完成，方向匹配按本地识别的证据计算",
    ids.includes("facts") && "经历信息由本地规则核对",
  ]
    .filter(Boolean)
    .join("。");
}

// One budget across transport errors, malformed JSON and missing evidence.
export async function requestJson<T>(
  task: Task, signal: AbortSignal, limit: number, send: (hint:string)=>Promise<T>,
) {
  let hint = "";
  for (;;) {
    signal.throwIfAborted();
    task.attempts = (task.attempts ?? 0) + 1;
    try {
      return await send(hint);
    } catch (error) {
      signal.throwIfAborted();
      if (!(error instanceof SyntaxError)) throw error;
      const detail = error instanceof ReplySyntaxError ? error : undefined;
      const location = detail?.offset == null ? "" : ":"+detail.offset;
      (task.checks ??= []).push(task.attempts+":json"+(detail ? ":"+detail.kind+location : ""));
      const fix = {
        envelope:"接口响应异常。", empty:"上次回复为空。",
        escape:"转义字符串内的双引号、反斜杠及换行。",
        string:"检查每个字符串的结束引号。", truncated:"缩短评语，完整闭合所有数组与对象。",
        bracket:"检查每一层闭括号，尤其是 reviews 数组末尾。",
        separator:"检查字段间的逗号和键后的冒号。", syntax:"检查字段名与字符串的双引号。"
      }[detail?.kind ?? "syntax"];
      if (task.attempts >= limit) throw error;
      hint = "\n上次 JSON 无法解析"+(detail?.offset == null ? "" : "（字符偏移 "+detail.offset+"）")+"。"+fix+"仅返回一个完整 JSON 对象，不加前言和代码围栏。";
    }
  }
}
