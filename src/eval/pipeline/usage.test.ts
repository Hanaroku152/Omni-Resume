import { expect, it } from "vitest";
import { diagnostic, safeLog } from "../diagnostics";
import { recordUsage, type Task } from "./task";
import { accumulate, summarizeUsage } from "./usage";

const task = (id: string): Task => ({
  id,
  title: id,
  state: "完成",
  ms: 20,
  reuse: 0,
  requested: true,
});

it("重试时累计已报告的请求，保留缺失用量，不重复计算未重跑的任务", () => {
  const image = task("M3"),
    text = task("B:0"),
    retry = task("M3");
  recordUsage(text)(40, { input: 30, output: 10, total: 40 });
  image.attempts = 2;
  recordUsage(image)(25, { input: 20, output: 5, total: 25, cached: 10 });
  recordUsage(retry)(15, { input: 12, output: 3, total: 15, cached: 0 });
  const [merged] = accumulate([text, image], [retry]);
  const summary = summarizeUsage([text, merged]);
  expect(summary).toMatchObject({
    requests: 4,
    reportedTokens: 80,
    missingUsage: 1,
  });
  expect(summary.tokenUsage[1]).toMatchObject({
    attempts: 3,
    inputTokens: 32,
    outputTokens: 8,
    cacheReadTokens: 10,
    retryTokens: 40,
  });
  expect(merged.usage?.map((u) => u.attempt)).toEqual([2, 3]);
  expect(retry.usage?.[0].attempt).toBe(1);
  const log = safeLog(diagnostic([retry], "编辑器", "结束", 50, true));
  expect(log?.tasks[0]).toMatchObject({
    attempts: 1,
    totalTokens: 15,
    inputTokens: 12,
    outputTokens: 3,
    cacheReadTokens: 0,
  });
});

it("复用不增加请求数，未返回缓存用量时也能统计输入输出", () => {
  const first = task("B:0");
  recordUsage(first)(20, { input: 16, output: 4, total: 20 });
  const summary = summarizeUsage(
    accumulate(
      [first],
      [{ ...task("B:0"), state: "复用", requested: false, reuse: 1 }],
    ),
  );
  expect(summary).toMatchObject({
    requests: 1,
    reused: 1,
    reportedTokens: 20,
    missingUsage: 0,
  });
  expect(summary.tokenUsage[0].inputTokens).toBe(16);
  expect(summary.tokenUsage[0].cacheReadTokens).toBeUndefined();
});
