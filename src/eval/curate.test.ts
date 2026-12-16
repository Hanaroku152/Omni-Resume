import { it, expect } from "vitest";
import { curate } from "./curate";
import type { Note } from "./manuscript";

const note = (id: string, body: string, options: Partial<Note> = {}): Note => ({
  lineId: id,
  title: body,
  body,
  type: "AI",
  ...options,
});
const noise = Array.from({ length: 7 }, (_, i) =>
  note(String(i), "调整段落" + i),
);
it("同一引文的统计风险和失败分流是两件事", () => {
  const quote = "只统计重试后的结果";
  const a = note("x", "通过率不能证明缺陷减少", { quote });
  const b = note("x", "请说明失败分流策略", { quote });
  expect(curate([a, b], ["测试开发"])).toEqual([a, b]);
});
it.each([
  ["Agent 开发", "任务编排缺少失败恢复"],
  ["后端开发", "并发更新可能丢失"],
  ["前端开发", "LCP 要标明缓存状态"],
  ["AI Infra", "注明显存与吞吐的取舍"],
  ["推荐算法", "说明负采样比例"],
  ["测试开发", "补回归断言"],
  ["大模型算法", "说明同源样本切分"],
])("%s 的主要技术问题不能被排版建议挤掉", (role, body) => {
  const key = note("last", body);
  const result = curate([...noise, key], [role]);
  expect(result).toContain(key);
  expect(result).toHaveLength(5);
});
it("核对与严重问题不设硬上限，同一行的独立风险均保留", () => {
  const risks = noise.map((n) => ({ ...n, severity: "优先" as const }));
  const check = note("0", "日期冲突", { type: "核对" });
  const leak = note("0", "数据泄漏");
  expect(curate([...risks, check, leak, check, note("9", "次要")], [])).toEqual(
    [...risks, check, leak],
  );
});
it("保留原始改写与锚点，压缩跨经历同类建议，不凑数", () => {
  const edit = note("b", "补充负载条件", {
    entry: 1,
    edit: { original: "原句", action: "说明压测条件", order: 0 },
  });
  expect(
    curate(
      [
        note("a", "缺少测试环境", { entry: 0 }),
        edit,
        note("c", "建议进一步量化成果。"),
      ],
      [],
    ),
  ).toEqual([edit]);
  expect(curate([], [])).toEqual([]);
  expect(curate(noise, [], 2)).toHaveLength(7);
});
it("亮点和建议分开计数，保留不同经历，避免同一位置冲突", () => {
  const positives = noise.map((n, i) => ({
    ...n,
    type: "亮点" as const,
    entry: i < 3 ? 0 : i,
  }));
  expect(
    curate([...positives, note("0", "核对口径", { type: "核对" })], []).map(
      (n) => n.lineId,
    ),
  ).toEqual(["0", "1", "3"]);
});
