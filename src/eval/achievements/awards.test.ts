import { expect, it } from "vitest";
import { evaluate, type Entry, type Facts } from "../engine";
import { scoreReport } from "../competition";
import { adaptFacts, decodeSlots, slotInput } from "../factSlots";
import { reviewPrompt, reviewSources } from "../technicalReading";
import { nextWall, wallItems } from "../medalStore";
import type { Packet } from "../judge";
import { competitions } from "./competitions";
import { coveredByProgram, publication } from "./outcomes";

const tasks = {
  "后端开发": "基于事务实现订单写入和超时重试",
  "Agent 开发": "通过状态机实现工具调用失败恢复",
  "前端开发": "基于虚拟列表实现首屏按需渲染",
  "AI Infra": "基于 GPU 调度实现推理批处理",
  推荐算法: "训练双塔模型并实现召回排序",
  测试开发: "搭建接口自动化回归测试",
  大模型算法: "基于 LoRA 训练领域模型并设计消融实验",
};
const base: Facts = {
  entries: [], contact: true, skills: "", layout: [], placeholders: 0, bodyPt: 10,
  lineRatio: 1.5, boldRatio: 0, dateErrors: 0, stable: true,
  education: "大学 本科 计算机科学与技术", pageFills: [0.9],
};
function score(f: Facts, role = "后端开发", stage = "暑期实习") {
  return scoreReport(evaluate(f, {roles:[role], stage, needs:[]}), f);
}
function entry(title:string, point:string, group = "项目经历"): Entry {
  return {id:title, title, group, points:[point]};
}
function replay(f: Facts, role: string, slots: string[][]) {
  const packet = {roles:[role], entries:f.entries.map((e,entry)=>({
    entry, heading:e.title, points:e.points, kind:"项目",
  }))} as Packet;
  const source = slotInput(f, packet);
  const input = reviewSources(source, packet);
  expect(input.roles[0]).toBe(role);
  expect(reviewPrompt).toContain("contestFit");
  return adaptFacts(f, decodeSlots({slots}, source)).facts;
}
it.each(Object.entries(tasks))("%s · 主方向技术贡献要能回指同一奖项，五阶段保持名企双收益", (role, task) => {
  const awards = "创新大赛全国二等奖，本人负责" + task;
  const f = {...base, awards};
  const local = score(f, role);
  const accepted = score(replay(f, role, [["award","contestFit",awards]]), role);
  expect(accepted.extra?.earned).toBe(1);
  expect(accepted.core).toBe(local.core);
  expect(local.extra?.earned).toBe(0.5);
  expect(score(replay(f, role, [["award","contestFit",awards+"并发布"]]),role).extra?.earned).toBe(0.5);
  const work = (company:string) => ({...base, entries:[
    entry(company+" | 研发实习生","负责"+task+"，在相同请求下回放异常，错误率从 3% 降至 1%。","实习经历"),
  ]});
  for (const stage of ["日常实习","暑期实习","应届校招","社招","转岗"]) {
    const a = score(work("青藤信息"),role,stage);
    const b = score(work("腾讯"),role,stage);
    expect(b.extra?.earned).toBe(2);
    expect(b.groups[0].score!).toBeGreaterThan(a.groups[0].score!);
    expect(a.extra).toBeNull();
  }
});
it("学业、专利和技术传播按可核对的身份及状态判断", () => {
  const earned = (awards:string) => score({...base, awards}).extra?.earned ?? 0;
  expect(earned("年级排名 4/200")).toBe(1.5);
  expect(earned("GPA 4.1/4.3")).toBe(0.5);
  expect(earned("GPA 4.4/4.3")).toBe(0);
  expect(earned("发明专利已授权，第一发明人")).toBe(1.5);
  expect(earned("实用新型专利已授权，共同发明人")).toBe(0.5);
  expect(earned("发明专利已授权，本人仅负责申请材料")).toBe(0);
  expect(earned("技术账号粉丝 5000")).toBe(1);
  expect(earned("技术账号，团队账号粉丝 50000")).toBe(0);
  expect(earned("OSPP 担任导师，团队已结项")).toBe(0);
});

it("模型归属提示只影响对应产品，不得把产品主责借给上游星数", () => {
  const claim = "我负责从零搭建上线并持续运营";
  const f = {...base, entries:[entry("团队项目 | 工具",claim+"，月活 2000")]};
  expect(score(replay(f,"前端开发",[["0.0","productOwner",claim]]),"前端开发").extra?.earned).toBe(2);
  const other = {...base, entries:[entry("社区贡献 | 上游仓库 20000 Stars",claim)]};
  expect(score(replay(other,"前端开发",[["0.0","productOwner",claim]]),"前端开发").extra).toBeNull();
});

it("同一 PR 不因链接和展示名不同而重复，已拒绝不进入增长假设", () => {
  const e = entry("oak/core | 社区贡献","实现数据导出，PR #32 已合并","开源");
  const alias = entry("工具库 | 社区贡献","实现数据导出功能，https://github.com/oak/core/pull/32 已合并","开源");
  expect(score({...base,entries:[e,alias]}).extra?.earned).toBe(1);
  const plans = ["GSoC 参与 https://github.com/oak/core/pull/32 已结项"];
  expect(score({...base,entries:[e],distinctions:plans}).extra?.earned).toBe(1.5);
  expect(score({...base,entries:[{...e,points:["实现数据导出，PR #32 已拒绝"]}]}).extra).toBeNull();
});

it("程序设计竞赛按赛段和奖牌分档，分隔符与英文不降级", () => {
  const cup = (awards:string) => competitions({...base,awards}).map(x=>x.points);
  for(const text of ["ICPC 亚洲区域赛金牌","ICPC 亚洲区域赛 | 金奖","CCPC｜全国总决赛｜金牌","ACM-ICPC Asia Regional Gold Medal"])
    expect(cup(text),text).toEqual([2.5]);
  expect(cup("ICPC World Finals Silver Medal")).toEqual([3]);
  expect(cup("CCPC 区域赛银牌、ICPC 亚洲区域赛铜奖")).toEqual([1.5,1]);
  expect(cup("Kaggle 金牌、挑战杯全国金奖")).toEqual([0.5,0.5]);
  expect(cup("参加 ICPC，机器人比赛全国一等奖")).toEqual([0.5]);
  for(const text of ["报名 ICPC","模拟 ICPC 亚洲区域赛金牌","拟获国家级一等奖","指导学生获得全国一等奖","ICPC 校赛金奖","ICPC 未能拿到区域赛银牌"])
    expect(cup(text),text).toEqual([]);
  expect(score({...base,awards:"CCPC 区域赛银牌\nICPC 亚洲区域赛金牌\nICPC 亚洲区域赛金牌"}).extra?.earned).toBe(2.5);
});
it("论文主责、工作坊和发表状态分别核验", () => {
  const t = "检索 | NeurIPS | 第二作者";
  expect(publication(t,"论文已录用",false)?.points).toBe(1.5);
  expect(publication(t,"论文未录用",true)).toBeUndefined();
  expect(publication("方法 | Science Fiction | 一作","已发表",true)).toBeUndefined();
  expect(publication("方法 | ICML Workshop | 第一作者","已录用",true)?.rare).toBe(false);
  const q = "本人提出稀疏检索方法并设计对照实验";
  const f = {...base, entries:[entry(t,q+"，论文已录用","科研论文")]};
  expect(score(replay(f,"推荐算法",[["0.0","paperLead",q]])).extra?.earned).toBe(3);
  expect(score(replay(f,"推荐算法",[["1.0","paperLead",q]])).extra?.earned).toBe(1.5);
});
it("产品结果归本人，压测、平台、流量与预估不算用户", () => {
  const product = (text:string) => score({...base,entries:[entry("工具 | 个人项目","独立开发并上线，"+text)]}).extra?.earned ?? 0;
  expect(product("月活从 100 增至 10,000")).toBe(2.5);
  expect(product("月活 1000")).toBeGreaterThan(product("累计用户 1000"));
  for (const text of ["参考竞品月活 10000","目标月活 10000","压测模拟月活 10000","累计浏览量 10000","10000 并发用户","预估付费用户 99"])
    expect(product(text),text).toBe(0);
  const f = {...base,entries:[entry("工具 | 个人项目","独立开发并上线，案例月活 2000")]};
  expect(score(replay(f,"后端开发",[["0.0","externalResult","案例月活 2000"]])).extra).toBeNull();
});
it("开源计划去重需要仓库和变更一致，多个仓库合并展示并保留来源", () => {
  const plans = ["GSoC 参与 https://github.com/oak/core/pull/32 已结项"];
  expect(coveredByProgram(plans,"oak/core","PR #32")).toBe(true);
  expect(coveredByProgram(plans,"oak/core","PR #33")).toBe(false);
  expect(coveredByProgram(plans,"sea/core","PR #32")).toBe(false);
  const entries = ["oak/core","sea/page","ice/store","tree/data"].map((name,i)=>
    entry(name+" | 社区贡献","修复配置加载错误，PR #"+(i+3)+" 已合并","开源"));
  const extra = score({...base, entries}).extra!;
  expect(extra.earned).toBe(2);
  expect(extra.lines).toHaveLength(1);
  expect(extra.lines[0].sourceEntries).toHaveLength(4);
  const wall = nextWall(null, extra.lines,false);
  expect(wall.items[0]).toMatchObject({count:4,earned:2});
  expect(JSON.stringify(wall)).not.toContain("oak");
  const item = {...wall.items[0],count:1,earned:1};
  expect(wallItems([item,{...item,earned:0.5}])).toMatchObject([{count:2,earned:1.5}]);
});
