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
const data = {
  headline: "突出异步处理能力",
  strength: "异步处理的经历体现了你对系统响应速度的关注",
  improvement: "实际收益的对照条件还不够清楚",
};
it("综合评价不依赖面试题或模型给分", () => {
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
    { strength: "hello@example.com" },
    { headline: "entry 0" },
    { headline: "你能通过面试吗？" },
    { headline: "你是Top 1%的候选人" },
    { improvement: "[占位]" },
  ])
    expect(readNarrative({ ...data, ...bad }, packet)).toBeUndefined();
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

it("忽略历史回复里的面试题",()=>{
  expect(readNarrative({...data,interviews:[{entry:1}]},packet)).toEqual(data);
});

it("项目短评不凭空假设协作，明确的团队项目仍可评估分工",()=>{
  const input = (heading:string)=>({...packet,entries:[{...packet.entries[0], kind:"项目" as const,heading}]});
  const reading = {
    kind:"项目", headline:"项目结果可核，个人边界待交代",
    assessment:"使用队列异步处理耗时任务，耗时下降30%，但尚未说明你与同伴的分工。",
    evidenceIds:["0.0"],
  };
  for(const heading of ["工具箱 | 个人开源","工具箱 | 后端开发"]) {
    expect(readDimensions([reading],input(heading))).toEqual([]);
  }
  expect(readDimensions([reading],input("工具箱 | 团队项目"))).toHaveLength(1);
});
