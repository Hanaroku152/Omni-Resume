import { expect, it } from "vitest";
import { readEdits, readNarrative, readDimensions } from "./synthesis";
const quote = "使用队列异步处理耗时任务";
const packet = {
  stage: "实习",
  roles: [],
  requirements: [],
  entries: [
    { entry: 0, kind: "工作实践" as const, points: [quote + "，耗时下降30%"] },
  ],
};
const row = {
  entry: 0,
  quote,
  why: "关注异步方案的边界",
  questions: ["为何采用异步？", "如何保证消息不丢失？"],
};
const data = {
  headline: "突出异步处理能力",
  strength: "异步处理的经历体现了你对系统响应速度的关注",
  improvement: "实际收益的对照条件还不够清楚",
  impression: "关注队列的使用场景",
  interviews: [row],
};
it("keeps grounded interview evidence and ignores suggested scores", () => {
  expect(readNarrative({ ...data, score: 100 }, packet)).toEqual(data);
});
it("rejects ambiguous, fabricated, incomplete or sensitive output", () => {
  for (const bad of [
    { strength: "耗时下降90%" },
    { improvement: data.strength },
    { improvement: data.strength + "。" },
    { strength: "具备一定的工程实践能力。" },
    { strength: "你的竞争力卓越，排名第一" },
    { strength: "耗时下降30%" },
    { improvement: "在「耗时」后补充样本量" },
    { impression: "hello@example.com" },
    { headline: "entry 0" },
    { headline: "你能通过面试吗？" },
    { headline: "你是Top 1%的候选人" },
    { improvement: "[占位]" },
    { interviews: [] },
    { interviews: [row, row] },
    ...[
      { entry: 3 },
      { quote: "没有出现过的原文短语" },
      { questions: ["重复", "重复"] },
      { questions: null },
    ].map((p) => ({ interviews: [{ ...row, ...p }] })),
  ])
    expect(readNarrative({ ...data, ...bad }, packet)).toBeUndefined();
  expect(
    readNarrative(data, {
      ...packet,
      entries: [{ ...packet.entries[0], points: [quote, quote] }],
    }),
  ).toBeUndefined();
});

it("仅采用能定位到同类经历的解读，逐项丢弃无依据的判断", () => {
  const good = {
    kind: "工作实践",
    headline: "异步处理的收益清晰",
    assessment:
      "使用队列异步处理耗时任务，耗时下降30%，说明这项改动对任务效率有帮助。",
    recommendation: "保留对照条件。",
    evidenceIds: ["0.0"],
  };
  for (const bad of [
    { kind: "项目" },
    {
      assessment: "使用队列异步处理耗时任务，建议补充更多结果来证明你的能力。",
    },
    { evidenceIds: ["0.2"] },
    { assessment: good.assessment.replace("30", "90") },
    { recommendation: "补充[具体对象]" },
  ]) {
    expect(readDimensions([{ ...good, ...bad }, good], packet)).toEqual([good]);
  }
});

it("只接受原句精简和断句，不接受夸大职责、篡改数字或虚构位置", () => {
  const edit = {
    entry: 0,
    point: 0,
    action: "保留异步方案和耗时变化，分句表述",
    draft: quote + "。耗时下降30%",
  };
  expect(readEdits([edit, edit], packet)).toEqual([edit]);
  for (const draft of ["主导" + edit.draft, quote + "，耗时下降80%"]) {
    expect(readEdits([{ ...edit, draft }], packet)[0].draft).toBeUndefined();
  }
  expect(
    readEdits(
      [
        { ...edit, point: 5 },
        { ...edit, action: "补充耗时下降80%的证明" },
      ],
      packet,
    ),
  ).toEqual([]);
});

it("不能借用另一段经历的数字发问", () => {
  const other = "实现日志聚合并优化查询路径";
  const raw = {
    ...data,
    interviews: [
      row,
      {
        ...row,
        entry: 1,
        quote: other,
        questions: ["为什么采用这个方案？", "如何证明耗时降低30%？"],
      },
    ],
  };
  expect(
    readNarrative(raw, {
      ...packet,
      entries: [
        ...packet.entries,
        { ...packet.entries[0], entry: 1, points: [other] },
      ],
    }),
  ).toBeUndefined();
});
