import type { Task } from "./task";

export const attempts = (t: Task) => t.attempts ?? Number(!!t.requested);

// Merge only the newly executed tasks. Reusing the retained text tasks on a
// page-only retry must not count their requests a second time.
export function accumulate(previous: Task[], current: Task[]) {
  const byId = new Map(previous.map((t) => [t.id, t]));
  return current.map((t) => {
    const old = byId.get(t.id);
    if (!old) return t;
    const offset = attempts(old);
    return {
      ...t,
      attempts: offset + attempts(t),
      elapsedMs: (old.elapsedMs ?? old.ms) + t.ms,
      tokens: old.tokens == null ? t.tokens : old.tokens + (t.tokens ?? 0),
      usage: [
        ...(old.usage ?? []),
        ...(t.usage ?? []).map((u) => ({ ...u, attempt: u.attempt + offset })),
      ],
    };
  });
}

export function taskUsage(t: Task) {
  const calls = t.usage ?? [];
  const sum = (key: "input" | "output" | "cached") =>
    calls.some((c) => c[key] != null)
      ? calls.reduce((n, c) => n + (c[key] ?? 0), 0)
      : undefined;
  return {
    attempts: attempts(t),
    missingUsage: Math.max(0, attempts(t) - calls.length),
    totalTokens: t.tokens,
    inputTokens: sum("input"),
    outputTokens: sum("output"),
    cacheReadTokens: sum("cached"),
    retryTokens: calls.reduce((n, c) => (c.attempt > 1 ? n + c.total : n), 0),
  };
}

export function summarizeUsage(tasks: Task[]) {
  const tokenUsage = tasks.map((t) => ({
    stage: t.id,
    reused: t.reuse,
    calls: t.usage ?? [],
    ...taskUsage(t),
  }));
  return {
    requests: tokenUsage.reduce((n, t) => n + t.attempts, 0),
    reused: tasks.filter((t) => t.state === "复用").length,
    reportedTokens: tokenUsage.reduce((n, t) => n + (t.totalTokens ?? 0), 0),
    missingUsage: tokenUsage.reduce((n, t) => n + t.missingUsage, 0),
    tokenUsage,
  };
}
