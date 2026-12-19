import { expect, it } from "vitest";
import { readEdits, readNarrative, readDimensions, requestedDimensions } from "./synthesis";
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
  strength: "异步处理的经历体现了你对系统响应速度的关注",
  improvement: "实际收益的对照条件还不够清楚",
};
it("首页兼容旧响应并丢弃未展示的标题与强调词", () => {
  expect(readNarrative({...data, headline:"旧标题", strengthKey:"异步处理的经历", improvementKey:"对照条件还不够清楚"},packet)).toEqual(data);
});
it("综合评价不依赖面试题或模型给分", () => {
  expect(readNarrative({ ...data, score: 100 }, packet)).toEqual(data);
});
it("总评不能把参与的工作升级成独立交付，也不改动术语和疑问", () => {
  const strength = "你独立实现异步处理，并使用独立测试集验证结果";
  const improvement = "是否独立负责队列维护还不清楚";
  const response = { strength, improvement };
  const input = (action:string) => ({
    ...packet, entries:[{...packet.entries[0],points:[action+"异步处理，并使用独立测试集验证结果"]}],
  });
  expect(readNarrative(response,input("实现"))).toEqual({
    strength:"你实现异步处理，并使用独立测试集验证结果", improvement,
  });
  expect(readNarrative(response,input("独立实现"))).toEqual(response);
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
    { strength: "entry 0" },
    { strength: "你能通过面试吗？" },
    { strength: "你是Top 1%的候选人" },
    { improvement: "[占位]" },
  ])
    expect(readNarrative({ ...data, ...bad }, packet)).toBeUndefined();
});

it("仅采用能定位到同类经历的解读，逐项丢弃无依据的判断", () => {
  const good = {
    kind: "工作实践",
    assessment:
      "使用队列异步处理耗时任务，耗时下降30%，说明这项改动对任务效率有帮助。",
    evidenceIds: ["0.0"],
  };
  for (const bad of [
    { kind: "项目" },
    {
      assessment: "使用队列异步处理耗时任务，建议补充更多结果来证明你的能力。",
    },
    { evidenceIds: ["0.2"] },
    { assessment: good.assessment.replace("30", "90") },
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

it("综合评价与批注不替项目补同伴、不要求增加项目数量",()=>{
  const project={...packet.entries[0],kind:"项目" as const,heading:"工具箱 | 个人开源"};
  const input={...packet,entries:[project]};
  for(const action of ["建议再做一个后端开发项目","项目没有交代你与同伴的分工","建议补充第二个项目丰富简历"]){
    expect(readNarrative({...data,improvement:action},input)).toBeUndefined();
    expect(readEdits([{entry:0,point:0,action}],input)).toEqual([]);
  }
  const edit={entry:0,point:0,action:"在现有项目中补充一个异步处理失败案例"};
  expect(readEdits([edit],input)).toHaveLength(1);
  expect(readEdits([{...edit,action:"说明你与同伴的分工及负责的功能"}],{...input,entries:[{...project,heading:"工具箱 | 团队项目"}]})).toHaveLength(1);
});

it("只在单段经历缺少对应评价时请求补充解读",()=>{
  const review = {entry:0,work:true};
  const score = {groups:[{label:"实习与工作",score:85}],entryReviews:[review]} as NonNullable<Parameters<typeof requestedDimensions>[2]>;
  expect(requestedDimensions(packet,[],score)).toEqual([{kind:"工作实践"}]);
  const checks = [{id:"M6",entry:0,state:"pass",assessment:"已核实"}] as Parameters<typeof requestedDimensions>[1];
  expect(requestedDimensions(packet,checks,score)).toEqual([]);
  const two = {...packet, entries:[...packet.entries,{...packet.entries[0],entry:1}]};
  score.entryReviews.push({...score.entryReviews[0],entry:1});
  expect(requestedDimensions(two,[],score)).toEqual([]);
});

it("首页只压缩同一要点内原样出现的指标，保留权衡，不替虚假数字兜底",()=>{
 const input={...packet,entries:[{...packet.entries[0],points:["固定资源下吞吐提升12%，尾延迟增加8%。"]}]};
 const strength="在相同负载下，你用缓存回收实现吞吐提升12%，同时保留尾延迟增加8%的代价。";
 expect(readNarrative({...data,strength},input)?.strength).toContain("吞吐提升，同时保留尾延迟增加的代价");
 for(const change of [strength.replace("12%","13%"),strength.replace("增加","降低")])
 expect(readNarrative({...data,strength:change},input)).toBeUndefined();
});

it("总评与批注使用相同的归因范围，保留另一项有依据的质疑",()=>{
 const improvement="此次改造未拆分各设计贡献，仍需说明评测集是否独立。";
 const mixed={...packet,entries:[...packet.entries,{entry:1,kind:"项目" as const,points:["两批任务的准确率分别为 90% 和 92%。"]}]};
 expect(readNarrative({...data,improvement},mixed)?.improvement).toBe("仍需说明评测集是否独立。");
 expect(readNarrative({...data,improvement:"各环节收益没有分别证明。"},packet)).toBeUndefined();
});
