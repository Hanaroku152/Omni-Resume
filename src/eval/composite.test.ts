import { expect, it } from "vitest";
import { evaluate, snapshot, type Entry, type Facts } from "./engine";
import { scoreReport } from "./competition";
import { weightsFor } from "./competitionPolicy";
import { parseJD, type Target } from "./profiles";
import { mergeRequirements } from "./scoring/requirements";
import { parseGoals } from "./scheduler";
import { applyPitches } from "./applications";
import { conversion } from "./simulation";

const examples = {
后端开发:'基于 Redis 和 MySQL 实现订单接口幂等写入与超时重试，使用压测回放验证，重复请求率从 5% 降至 1%。',
'Agent 开发':'基于状态机实现任务编排和工具调用失败重试，并对上下文进行裁剪，在固定评测集上对照测试，任务成功率从 70% 提升至 93%。',
前端开发:'基于 React 实现列表虚拟滚动与按需加载，补充交互回归测试，同一设备首屏耗时从 3s 降至 1s。',
'AI Infra':'基于 vLLM 实现连续批处理和 KV Cache 分配优化，在同一 GPU 上压测，吞吐从 500 提升至 900 tokens/s。',
推荐算法:'设计用户行为特征，基于双塔模型实现召回排序并训练，在线 A/B 实验中 CTR 从 2% 提升至 3%。',
测试开发:'基于 Pytest 实现接口自动化测试，设计异常用例并通过日志定位缺陷，在同一回归集上验证，覆盖率从 60% 提升至 90%。',
大模型算法:'构建去重训练集，基于 LoRA 实现模型微调，设计消融对照实验，在独立评测集上准确率从 71% 提升至 85%。'
};
const stages = ["日常实习", "暑期实习", "应届校招", "社招", "转岗"];
const base: Facts = {
  entries: [], skills: "", contact: true, layout: [], placeholders: 0,
  bodyPt: 10, lineRatio: 1.5, boldRatio: 0, dateErrors: 0, stable: true,
  education: "大学 本科 计算机科学与技术", pageFills: [.9],
};
function assess(target: Target, entries: Entry[], changes: Partial<Facts> = {}) {
  const facts = {...base, entries, ...changes};
  return scoreReport(evaluate(facts,target), facts, false, {}, new Date(2026, 8, 1));
}
const practice = (s: ReturnType<typeof assess>) =>
  Math.round(10 * (s.groups[0].earned + s.groups[1].earned + s.scenarios[0].protection));

for (const [role, text] of Object.entries(examples)) {
  const project = {id:"p", title:"白帆系统 | 独立开发", group:"项目经历", points:["我独立负责核心模块，"+text]};
  const job = {id:"j", title:"远帆科技 | "+role+"实习生", group:"实习经历", points:["负责核心链路，"+text+"已上线并完成验收。"]};
  const brand = {...job, title:"腾讯 | "+role+"实习生"};
  it.each(stages)(role+" · %s 实践、教育、平台与成长同口径", stage => {
    const target = {stage, roles:[role], needs:[]};
    const solo = assess(target,[project]);
    const work = assess(target,[job]);
    const top = assess(target,[brand]);
    const combined = assess(target,[job,project]);
    const missing = assess(target,[project],{education:""});
    const pdf = assess(target,[project],{education:"",pdfSource:true});
    expect(solo.denominator).toBe(100);
    expect(missing.denominator).toBe(100);
    expect(missing.groups[2].score).toBeNull();
    expect(missing.total).toBeLessThan(solo.total!);
    expect(pdf.total).toBe(missing.total);
    expect(pdf.educationHint).toContain("PDF");
    expect(top.groups[0].score).toBeGreaterThan(work.groups[0].score!);
    expect(top.core).toBeGreaterThan(work.core!);
    expect(top.scenarios[0].bonusPoints-work.scenarios[0].bonusPoints).toBe(2);
    expect(assess(target,[brand,{...brand,id:"again"}]).total).toBe(top.total);
    expect(practice(combined)).toBeGreaterThanOrEqual(Math.max(practice(solo),practice(work)));
    expect(combined.scenarios[0].total).toBe(combined.total);
    let previous = 0;
    for (const step of combined.scenarios) {
      expect(step.total).toBeGreaterThanOrEqual(previous);
      expect(step.total).toBeLessThanOrEqual(112);
      expect(step.bonusPoints).toBe(combined.scenarios[0].bonusPoints);
      previous = step.total!;
    }
    expect(assess({...target, roles:[role,"科研岗位"]},[project]).total).toBe(solo.total);
  });
  it(role+" · 无实习校招按验证过的项目部分替代，社招仍重视工作",()=>{
    const single = (stage:string) => assess({stage, roles:[role], needs:[]},[project]);
    const campus = single("应届校招");
    expect(campus.groups[0].score).toBe(0);
    expect(campus.scenarios[0].protection).toBeGreaterThan(0);
    expect(campus.total).toBeGreaterThan(single("社招").total!);
    expect(campus.total).toBeLessThan(single("暑期实习").total!);
  });
}

it("研究职责来自主方向和已核对的 JD，不因加分项或用户删除的条件扣分",()=>{
  const stage = "应届校招";
  const weight = (role:string, needs:Target["needs"]) => weightsFor({stage,roles:[role],needs})[3];
  const role = "推荐算法";
  for (const raw of ["无需发表论文","有论文发表经历优先","加分项：具备科研能力","负责召回模型上线"]) {
    expect(weight(role,parseJD(raw))).toBe(0);
  }
  const jd = "必须发表过论文";
  expect(weight(role,parseJD(jd))).toBe(15);
  expect(weight("大模型算法",parseJD(jd))).toBe(20);
  expect(weight("AI Infra",parseJD(jd))).toBe(10);
  expect(weight(role,mergeRequirements(jd,[],[{label:jd,bonus:false}]))).toBe(0);
  const duty = "独立开展消融实验并分析误差";
  const requirements = parseGoals([{label:duty,bonus:false,duty:true}],duty);
  expect(weight(role,mergeRequirements(duty,[],requirements))).toBe(10);
  expect(weight(role,parseGoals(requirements,"负责部署模型"))).toBe(0);
  expect(weight(role,parseGoals(requirements,"加分项："+duty))).toBe(0);
});

it("实验可以在项目或工作中完成，不虚构论文，未做的研究不能得分",()=>{
  const target = {stage:"暑期实习",roles:["大模型算法"],needs:[]};
  const score = (group:string,text:string) => assess(target,[{id:"a",title:"训练系统",group,points:[text]}]);
  for(const group of ["项目经历","实习经历"]) {
    const s = score(group,examples.大模型算法);
    expect(s.groups[3].score).toBeGreaterThan(0);
    expect(s.groups[3].lines[0].reason).toBe("实验实践");
    expect(s.extra?.lines.some(l=>l.symbol==="paper") ?? false).toBe(false);
    for(const text of ["计划设计消融实验并评估模型","导师负责设计消融实验，我负责实现前端。","实现模型接入，完成接口回归测试。"]) {
      expect(score(group,text).groups[3].score).toBe(0);
    }
  }
});

it("转岗只接受同一已验证任务的匹配引文，不升级为直接对口经历",()=>{
  const f = {...base, entries:[{id:"a",title:"远帆科技 | 应用研发",group:"工作经历",points:[
    "独立负责智能助手，"+examples["Agent 开发"],
  ]}]};
  const score = (excerpt:string) => {
    const review = evaluate(f,{stage:"转岗",roles:["大模型算法"],needs:[]});
    const ability = review.directions[0].abilities.find(a=>a.name==="效果评测")!;
    Object.assign(ability,{scoped:true,entry:0,level:.75,excerpt});
    return scoreReport(review,f);
  };
  const grounded = score("在固定评测集上对照测试");
  const other = score("在另一个模型上复现");
  expect(grounded.groups[0].lines[0].work).toMatchObject({transferable:true,relevant:false});
  expect(other.groups[0].lines[0].work?.transferable).toBe(false);
  expect(practice(grounded)).toBeGreaterThan(practice(other));
});

it("计划不预支勋章，预设方向缺少评分依据时不缩分母",()=>{
  const f = {...base,entries:[{id:"p",group:"项目经历",title:"订单服务",points:[
    "独立负责实现订单接口，使用 Redis 设计幂等方案避免重复扣款，通过故障注入验证，固定负载下延迟从 80ms 降至 42ms。",
  ]}]};
  const r = evaluate(f,{stage:"应届校招",roles:["后端开发"],needs:[]});
  const s = scoreReport(r,f);
  expect(s.scenarios[0].total).toBe(s.total);
  expect(s.scenarios[0].bonusPoints).toBe(0);
  expect(s.scenarios.every(step=>step.total!>=s.total!)).toBe(true);
  r.directions[0].coverage=null;
  expect(scoreReport(r,f).total).toBeNull();
});

it("不同版本和求职阶段的成长记录分开，未完成的核心审阅不出总分",()=>{
  const f = {...base,entries:[{id:"p",title:"示例",group:"项目",points:[examples.后端开发]}]};
  const r = evaluate(f,{stage:"应届校招",roles:["后端开发"],needs:[]});
  const key = snapshot(f,r).key;
  expect(key).not.toBe(snapshot(f,{...r,version:"12.9"}).key);
  expect(key).not.toBe(snapshot(f,evaluate(f,{...r.target,stage:"转岗"})).key);
  expect(scoreReport(r,f,true).total).toBeNull();
  expect(conversion("education",150,150)-conversion("education",100,150)).toBeGreaterThan(8);
});

it.each(Object.entries(examples))("%s 五阶段只预测可行的交付，当前成绩与勋章保持独立", (role, text) => {
  const project = { id:"p", title:"云舟 | 独立开发", group:"项目经历", points:["独立负责核心模块，"+text] };
  const weak = { ...project, points:["实现基础功能，支持用户查询。"] };
  for (const stage of stages) {
    const target = {roles:[role],stage,needs:[]};
    const f = {...base,education:"大学 软件工程 本科 2024.09 - 2028.06",entries:[project]};
    const result = scoreReport(evaluate(f,target),f,false,{},new Date(2026,7,1));
    const [now,day,weeks,later] = result.scenarios;
    expect(day.scores.slice(0,5)).toEqual(now.scores.slice(0,5));
    expect(weeks.scores[0]).toBe(now.scores[0]);
    expect(result.scenarios.every((v,i)=>v.bonusPoints===now.bonusPoints &&
      v.total!=null && (!i || v.total >= result.scenarios[i-1].total!))).toBe(true);
    expect([0,1,3,4].filter(i=>later.scores[i]!==now.scores[i]).length).toBeLessThanOrEqual(1);
    if (stage==="日常实习") {
      expect(now.scores[0]).toBeNull();
      expect(later.scores[0]).toBeGreaterThan(0);
      expect(later.earned[0]).toBeGreaterThan(0);
      expect(later.scores[1]).toBe(now.scores[1]);
      const restricted = scoreReport(evaluate(f,target),f,false,{availability:"limited"},new Date(2026,7,1));
      expect(restricted.scenarios[3].scores[0]).toBeNull();
    }
    if (["社招","转岗"].includes(stage)) expect(later.scores[0]).toBe(now.scores[0]);
    const thin = assess(target,[weak],{education:f.education});
    expect(thin.scenarios[3].scores[0]).toBe(thin.groups[0].score);
    const current = {...project,group:"工作经历",title:"林海科技 | "+role+"工程师 | 2026.04 - 至今",
      points:["负责"+text.split("，")[0]+"。"]};
    if(["社招","转岗"].includes(stage)) {
      const ongoing = assess(target,[current]);
      expect(ongoing.groups[0].plan?.stages[2].title).toBe("推进当前工作");
      expect(ongoing.scenarios[3].scores[0]).toBeGreaterThanOrEqual(ongoing.groups[0].score!);
    }
  }
});

it.each(Object.entries(examples))("%s 同一份材料用规划结果选择项目或面试复盘，不改变当前分", (role,text) => {
  const f = {...base,education:"大学 软件工程 本科 2024.09 - 2028.06",entries:[
    { id:"p", title:"示例工程 | 独立开发", group:"项目经历",points:["独立负责核心模块，"+text] },
  ]};
  const r = evaluate(f,{stage:"日常实习",roles:[role],needs:[]});
  const date = new Date(2026,7,1);
  const current = scoreReport(r,f,false,{},date);
  const task = "还原一条失败请求并整理处理步骤。";
  const check = "复核关键决策及实际验证范围。";
  const ref = {entry:0,point:0,quote:text.slice(0,12)};
  const selected = {kind:"prepare" as const,ref,task,check};
  const choose = (growth:typeof selected | (Omit<typeof selected,"kind"> & {kind:"project"})) =>
    scoreReport(r,f,false,{},date,undefined,undefined,growth);
  const prep = choose(selected);
  expect(prep.total).toBe(current.total);
  expect(prep.scenarios[3].scores).toEqual(prep.scenarios[1].scores);
  expect(prep.career?.steps.join("")).toContain(check);
  expect(prep.career?.title).not.toContain("争取第一段");
  const rejected = choose({...selected,ref:{...ref,quote:"不存在的引用"}});
  expect(rejected.scenarios).toEqual(current.scenarios);
  if (current.growthOptions.some(o=>o.kind==="project")) {
    const result = choose({...selected,kind:"project"});
    expect(result.scenarios[3].scores[0]).toBeNull();
    expect(result.scenarios[2].scores[1]).toBeGreaterThan(result.groups[1].score!);
    expect(result.groups[1].plan?.stages[1].steps).toEqual([task,check]);
    expect(result.career?.steps.join("")).toContain(task);
  }
});

for (const [role,text] of Object.entries(examples)) {
  it(role+" · 五阶段投递依据、毕业窗口和迁移边界",()=>{
    const project={id:"p",title:"白帆系统",group:"项目经历",points:["独立负责核心模块，"+text]};
    const education="示例大学 软件工程 本科 2024.09 - 2028.06";
    const actions = new Set<string>();
    for (const stage of stages) {
      const target={stage,roles:[role],needs:[]};
      const report=assess(target,[project],{education});
      const plan=report.career!;
      expect(plan.pitches[0]).toMatchObject({role,entry:0,point:0,transfer:false,adjacent:false});
      expect(plan.route).toContain(role);
      expect(plan.steps.join("")).not.toContain("现有团队");
      if(stage==="日常实习") expect(plan.title).not.toContain("先投暑期");
      actions.add(plan.steps[0]);
      const weak = assess(target,[{...project,points:["实现基础功能，支持用户查询。"]}],{education}).career!;
      expect(weak.route).not.toMatch(/主投|优先看|足以支撑投递/);
      if(plan.campus) {
        const unknown=assess(target,[project]).career!;
        expect(unknown.label).toBe("届别待确认");
        expect(unknown.steps.join("")).not.toMatch(/月前后|年秋招/);
      } else expect(plan.steps.join("")).not.toMatch(/校招|实习|毕业/);
    }
    expect(actions.size).toBe(5);
  });
}

it("未选方向只给模型候选，不能替用户改志愿或参与评分",()=>{
  const target={stage:"转岗",roles:["后端开发"],needs:[]};
  const project={id:"p",title:"白帆系统",group:"项目经历",points:[examples["AI Infra"]]};
  const report=assess(target,[project]);
  expect(report.applications.some(o=>o.role==="AI Infra" && o.adjacent)).toBe(true);
  expect(report.career!.pitches.some(p=>p.adjacent)).toBe(false);
  const neighbor=report.applications.find(o=>o.adjacent)!;
  applyPitches(report.career!,target.roles,report.applications,[{...neighbor,angle:"讲清批处理的吞吐和代价。"}]);
  expect(report.career!.pitches.at(-1)?.role).toBe("AI Infra");
  expect(report.directions.map(d=>d.name)).toEqual(["后端开发"]);
  expect(assess(target,[{...project,points:["熟悉 vLLM 和 KV Cache。"]}]).applications.some(o=>o.adjacent)).toBe(false);
});
