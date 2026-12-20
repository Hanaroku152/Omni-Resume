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
  findingsCount?: { proposed: number; rejected: number; limited: number };
  tokens?: number;
  usage?: (TokenUsage & { attempt: number })[];
  checks?: string[];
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
        ["M5", "JD", "facts"].includes(t.id),
    )
    .map((t) => t.id)
    .sort();
}

export function fallbackNotice(ids: string[]) {
  return [
    ids.includes("JD") && "岗位描述未能完整解析，已按设置中的要求核对",
    ids.includes("M5") && "岗位审阅未完成，方向匹配按本地识别的证据计算",
    ids.includes("facts") && "经历信息由本地规则核对",
  ]
    .filter(Boolean)
    .join("。");
}
