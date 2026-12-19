import { expect, it } from "vitest";
import { dimensionOf } from "../domain/dimensions";
import {
  medalId,
  tiers,
  isRareTier,
  type Category,
} from "../achievements/catalog";
import { visibleDimensions, routeScores } from "./runtime";

it("保留旧版方向别名与勋章墙的 21 个存储标识", () => {
  for (const label of ["方向覆盖", "岗位匹配", "方向匹配度"])
    expect(dimensionOf({ label })).toBe("matching");
  expect(dimensionOf({ id: "matching", label: "新文案" })).toBe("matching");
  const ids = (Object.keys(tiers) as Category[]).flatMap((symbol) =>
    tiers[symbol].map((_, i) =>
      medalId({ symbol, rare: isRareTier(symbol, i) }),
    ),
  );
  expect(new Set(ids).size).toBe(21);
  expect(ids).toContain("work1");
});

it("隐藏无分维度后仍按原始下标切换路线，同名标签不会串分", () => {
  const score = {
    groups: [
      { id: "experience", label: "同名", score: 88 },
      { id: "research", label: "科研论文", score: null },
      { id: "project", label: "同名", score: 82 },
      { id: "matching", label: "方向覆盖", score: 75 },
    ],
  } as Parameters<typeof visibleDimensions>[0];
  const items = visibleDimensions(score);
  expect(items.map((d) => d.label)).toEqual(["同名", "同名", "方向匹配度"]);
  const route = { result: { scores: [90, null, 87, 80] } } as Parameters<
    typeof routeScores
  >[1];
  expect(routeScores(items, route)).toEqual([90, 87, 80]);
});
