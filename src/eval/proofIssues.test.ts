import { it, expect } from "vitest";
import { annotate, type Note } from "./manuscript";
import type { Entry, Evaluation } from "./engine";
import { verifiedFindings, sourceOrder } from "./proofIssues";
import type { Packet } from "./judge";

function job(id: string, dates: string, points: string[] = []): Entry {
  return {
    id,
    title: id,
    group: "实习经历",
    heading: id + " | " + dates,
    points,
    pointIds: points.map((_, i) => id + i),
  };
}
function notes(entries: Entry[], checks: unknown[] = []) {
  return annotate(
    [],
    { checks, abilities: [] } as unknown as Evaluation,
    [],
    [],
    entries,
  );
}
it("keeps a single comparison for overlapping jobs, not consecutive or remote periods", () => {
  const a = job("甲", "2025.04-2025.09");
  const b = job("乙", "2025.06-2025.12");
  const list = notes([a, b]);
  expect(list).toHaveLength(1);
  expect(list[0].targets?.map((t) => t.id)).toEqual(["甲", "乙"]);
  expect(notes([a, job("乙", "2025.09-2026.01")])).toHaveLength(0);
  expect(notes([a, job("乙", "兼职 2025.06-2025.10")])).toHaveLength(0);
  expect(notes([job("甲", "2026.12-2026.01")])[0]?.severity).toBe("优先");
});
it("does not praise contradictory metrics or compare unlike units", () => {
  const list = notes([job("甲", "", ["耗时从 100ms 降至 80ms，降低 50%"])]);
  expect(list.map((n) => n.rule)).toEqual(["change"]);
  expect(list[0].body).toContain("20%");
  for (const p of [
    "耗时从 100ms 降至 80ms，降低 20%",
    "从 2 秒降至 800 ms，降低 60%",
  ])
    expect(notes([job("甲", "", [p])]).some((n) => n.rule === "change")).toBe(
      false,
    );
});
it("keeps identical independent issues separate and respects three lines", () => {
  const e = job("甲", "", ["负责参与开发", "负责参与开发", "编写测试"]);
  e.pointRows = [4, 5, 3];
  const list = notes([e], [{ id: "L2", state: "partial" }]);
  for (const rule of ["L2", "wording"])
    expect(list.filter((n) => n.rule === rule).map((n) => n.lineId)).toEqual([
      "甲0",
      "甲1",
    ]);
});
