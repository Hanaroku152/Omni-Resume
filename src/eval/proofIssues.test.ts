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
it("validates both excerpts, rejecting ambiguous, incomplete and invented citations", () => {
  const packet = {
    entries: [{ points: ["首次引入缓存", "移除所有缓存", "读写读写"] }],
  } as unknown as Packet;
  const refs = [
    { entry: 0, point: 0, quote: "引入缓存" },
    { entry: 0, point: 1, quote: "移除所有缓存" },
  ];
  const row = {
    dimension: "前后一致性",
    title: "核对缓存使用时间",
    body: "两项决策是否属于同一版本？",
    refs,
  };
  const list = verifiedFindings(
    [
      row,
      { ...row, refs: refs.slice(1) },
      { ...row, refs: [refs[0], { ...refs[1], quote: "Redis" }] },
      { ...row, refs: [refs[0], { entry: 0, point: 2, quote: "读写" }] },
    ],
    packet,
  );
  expect(list).toEqual([row]);
});
it("sorts by the first cited position across pages, leaving unlocated notes last", () => {
  const list = [
    { title: "待定位" },
    { title: "第二页", targets: [{ boxes: [{ page: 1, y: 0.1, x: 0.1 }] }] },
    {
      title: "第一行",
      targets: [
        { boxes: [{ page: 1, y: 0.5, x: 0.2 }] },
        { boxes: [{ page: 0, y: 0.1, x: 0.1 }] },
      ],
    },
  ] as Note[];
  expect(sourceOrder(list).map((n) => n.title)).toEqual([
    "第一行",
    "第二页",
    "待定位",
  ]);
});

it("does not turn a missing verb match into a responsibility warning", () => {
  const entries = [
    job("乙", "2026.05 — 2026.08", ["为异步导出增加失败重试，记录失败项。"]),
  ];
  expect(notes(entries, [{ id: "B1", state: "fail", entry: 0 }])).toHaveLength(
    0,
  );
});

it("groups placeholder fields without losing their individual anchors", () => {
  const texts = [
    "123 4567 8910 | hello@example.com",
    "202x.09 - 202x.06",
    "2026.0x - 2026.0x",
    "2026.08 - 2026.09",
    "精通 Redis",
  ];
  const sheets = [
    {
      image: "",
      width: 600,
      height: 800,
      regions: texts.map((text, i) => ({
        text,
        id: String(i),
        kind: "text",
        page: 0,
        x: 0,
        y: i / 6,
        w: 1,
        h: 0.1,
      })),
    },
  ];
  const check = (points: string[]) =>
    annotate(
      sheets,
      { checks: [], abilities: [] } as unknown as Evaluation,
      [],
      [{ location: "全文", message: "示例", placeholderLines: 3 }],
      [job("甲", "", points)],
      [],
      undefined,
      texts[4],
    );
  expect(
    check([])
      .filter((n) => n.rule === "A2")
      .map((n) => n.targets?.length),
  ).toEqual([2, 4]);
  expect(check([]).some((n) => n.rule === "skillEvidence")).toBe(true);
  expect(
    check(["用 Redis 缓存用户信息"]).some((n) => n.rule === "skillEvidence"),
  ).toBe(false);
});
it("rejects personal project division advice and demands for extra projects", () => {
  const packet = {
    entries: [{ kind: "项目", heading: "个人项目", points: ["实现消息广播"] }],
  } as unknown as Packet;
  for (const body of ["再做一个后端项目", "明确团队分工"]) {
    expect(
      verifiedFindings(
        [
          {
            title: "修改",
            body,
            dimension: "内容价值",
            refs: [{ entry: 0, point: 0, quote: "消息广播" }],
          },
        ],
        packet,
      ),
    ).toEqual([]);
  }
});

it("短期多项主导只询问个人范围，不凭时长扣分",()=>{
 const points=["主导设计订单接口","独立负责缓存同步"];
 expect(notes([job("a","2025.01 - 2025.03",points)]).filter(n=>n.rule==="scope")).toHaveLength(1);
 expect(notes([job("b","2025.01 - 2025.09",points)]).some(n=>n.rule==="scope")).toBe(false);
});
