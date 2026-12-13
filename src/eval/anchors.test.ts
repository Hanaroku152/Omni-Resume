import { it, expect } from "vitest";
import { uniqueSpan, metrics, mergeBoxes, resolveAnchor } from "./anchors";
import { validateGroup, evidence } from "./deep";
import { prepare } from "./judge";
import { evaluate, type Facts } from "./engine";
import { grade } from "./grade";
import { annotate } from "./manuscript";
it("rejects ambiguous or missing text and uses context to resolve an edited paragraph", () => {
  expect(uniqueSpan("前Redis后Redis", { exact: "Redis" })).toBe(-1);
  expect(
    uniqueSpan("新增前Redis后Redis", { exact: "Redis", prefix: "后" }),
  ).toBe(9);
  expect(uniqueSpan("删掉", { exact: "Redis" })).toBe(-1);
});
it("separates load, throughput and latency", () => {
  expect(
    metrics(
      "单机同房间 10,000 个连接、每秒发送 1,000 条弹幕时，P95 延迟为 69 ms",
    ),
  ).toEqual(["10,000 个连接", "每秒发送 1,000 条弹幕", "P95 延迟为 69 ms"]);
});
it("joins adjacent glyphs only within the same line and page", () => {
  const b = { page: 0, x: 0.1, y: 0.2, w: 0.01, h: 0.01 };
  expect(
    mergeBoxes([
      b,
      { ...b, x: 0.11 },
      { ...b, y: 0.22 },
      { ...b, page: 1, y: 0.22 },
    ]),
  ).toHaveLength(3);
  expect(resolveAnchor([], { area: b })).toMatchObject({
    kind: "region",
    boxes: [b],
  });
});
it("accepts multiple grounded comments and evidence without duplicating a score", () => {
  const target = { roles: [], stage: "实习", needs: [] };
  const entries = ["使用 Redis 缓存用户信息", "基于 Redis 实现事务"].map(
    (p, i) => ({
      points: [p],
      id: String(i),
      pointIds: ["p" + i],
      title: "项目",
      group: "实践",
    }),
  );
  const facts: Facts = {
    entries,
    contact: true,
    skills: "",
    layout: [],
    placeholders: 0,
    bodyPt: 11,
    lineRatio: 1.5,
    boldRatio: 10,
    dateErrors: 0,
    stable: true,
  };
  const packet = evidence(prepare(entries, target), [], facts);
  const refs = [
    { point: 0, quote: "缓存用户信息" },
    { source: 1, point: 0, quote: "实现事务" },
  ];
  const review = (count: number) =>
    validateGroup(
      0,
      packet,
      [],
      [
        {
          index: 0,
          state: "partial",
          comments: Array.from({ length: count }, (_, i) => ({
            refs,
            note: "建议" + i,
          })),
        },
      ],
    );
  const r = evaluate(facts, target);
  const scored = (count: number) => ({
    ...r,
    checks: [...r.checks, ...review(count)],
  });
  expect(grade(scored(2))).toEqual(grade(scored(1)));
  const notes = annotate([], scored(2), [], [], entries).filter(
    (n) => n.rule === "M1",
  );
  expect(notes).toHaveLength(2);
  expect(notes[0].targets?.map((t) => t.id)).toEqual(["p0", "p1"]);
  refs[1].quote = "无效引用";
  expect(review(1)[0].state).toBe("unknown");
});

it("末页留白定位到对应页面，列表统计不伪造行号", () => {
  const facts: Facts = {
    entries: [],
    contact: true,
    skills: "",
    layout: [],
    placeholders: 0,
    bodyPt: 8.7,
    lineRatio: 1.5,
    boldRatio: 42,
    dateErrors: 0,
    stable: true,
    pageFills: [0.92, 0.15],
  };
  const r = evaluate(facts, { roles: [], stage: "日常实习", needs: [] });
  const sheets = facts.pageFills!.map((fill, page) => ({
    width: 800,
    height: 1100,
    image: "",
    regions: [
      {
        id: String(page),
        kind: "bullet",
        text: "正文",
        page,
        x: 0.05,
        y: 0.05,
        w: 0.9,
        h: fill - 0.05,
      },
    ],
  }));
  const notes = annotate(sheets, r, [], [], []);
  const area = notes.find((n) => n.rule === "L3")?.targets?.[0];
  expect(area?.kind).toBe("region");
  expect(area?.boxes[0].page).toBe(1);
  expect(area?.boxes[0].y).toBeCloseTo(0.165);
  for (const id of ["D1", "D3"])
    expect(notes.find((n) => n.rule === id)?.targets).toEqual([]);
});
