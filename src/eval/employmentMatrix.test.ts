import { readItem } from "./batchReview";
import { prepare } from "./judge";
import { evidence } from "./deep";
import { beginEvaluation } from "./scoring/evaluate";
import { expect, it } from "vitest";
import { evaluate, type Entry, type Facts } from "./engine";
import { scoreReport } from "./competition";
import { assessWork } from "./experience";

const bench = [
["后端开发","设计订单服务接口，通过 Redis SETNX 实现请求幂等，使用消息队列重试失败任务。上线后在相同流量下，重复订单率从 2% 降至 0.1%。"],
["Agent 开发","设计工具调用工作流，采用检查点和调用预算实现失败恢复，在固定任务集回放验证，任务成功率从 70% 提升至 86%。"],
["前端开发","开发浏览器虚拟列表，采用窗口化渲染，在同一设备下回归测试，首屏 LCP 从 3s 降至 1s。"],
["AI Infra","优化推理引擎，设计显存池并实现分块 Prefill，在同一硬件固定负载下压测，吞吐从 120 提升至 180 tokens/s。"],
["推荐算法","设计负采样，训练排序模型，按时间切分样本，固定测试集对比基线，离线 AUC 从 0.75 提升至 0.80。"],
["测试开发","搭建接口回归测试平台，采用故障注入和断言实现失败归因，同一测试集回放验证，误报率从 12% 降至 3%。"],
["大模型算法","设计语料去污染流程，采用 LoRA 微调模型，在独立测试集上做消融实验，准确率从 75% 提升至 83%。"]];

function job(role:string, task:string, org="腾讯", id="one"): Entry {
  return {id, group:"实习", title:org+" | "+role+"实习", points:[task]};
}
function score(role:string, entries:Entry[], stage="日常实习", rotations?:import("./perspective").Portfolio["rotations"]) {
  const f:Facts={entries, skills:"",contact:true,layout:[],placeholders:0,bodyPt:10,
    lineRatio:1.5,boldRatio:8,dateErrors:0,stable:true,education:"大学 本科 计算机科学与技术"};
  const ev=evaluate(f,{roles:[role],stage,needs:[]});
  const r=scoreReport(ev,f,false,{},new Date(2026,8,1),undefined,undefined,undefined,rotations);
  return {w:assessWork(entries[0],ev),work:r.groups[0],report:r,bonus:r.extra?.earned??0};
}


it.each(bench)("%s 相邻任期的不同交付须有双向引文且雇主不重复加分",(role,body)=>{
  const a=job(role,"独立负责"+body,"腾讯","a");
  const b=job(role,"负责开发平台接口，完成灰度上线。","腾讯","b");
  a.heading=a.title+" | A组 | 2025.01 - 2025.04";
  b.heading=b.title+" | B组 | 2025.05 - 2025.09";
  for(const stage of ["日常实习","暑期实习","应届校招","社招","转岗"]) {
    const base=score(role,[a,b],stage);
    const next=score(role,[a,b],stage,[[{entry:0,point:0,quote:a.points[0].slice(0,10)},{entry:1,point:0,quote:"开发平台接口"}]]);
    expect(base.report.qualityTrace.work).toHaveLength(1);
    expect(next.report.qualityTrace.work).toHaveLength(2);
    expect(next.bonus).toBe(base.bonus);
  }
});

it.each(bench)("%s 对照岗位、贡献及尚未执行的计划",(role,body)=>{
  const jobFor=(prefix:string)=>job(role,prefix+body);
  const owner=score(role,[jobFor("独立负责")]);
  expect(owner.w.relevant).toBe(true);
  expect(owner.w.delivered).toBe(true);
  expect(owner.w.depth).toBeGreaterThan(0);
  expect(owner.bonus).toBe(2);
  if (!body.includes("上线")) expect(owner.w.live).toBe(false);
  const helper=score(role,[jobFor("协助")]);
  expect(helper.work.score!).toBeLessThan(owner.work.score!);
  expect(helper.work.weight).toBe(owner.work.weight);
  expect(owner.report.total!-helper.report.total!).toBeLessThan(12);
  for(const prefix of ["计划负责","预计负责","拟负责"]){
    const planned=score(role,[jobFor(prefix)]);
    expect(planned.work.score).toBeNull();
    expect(planned.bonus).toBe(0);
    expect(planned.w.owned).toBe(false);
  }
  for(const [other] of bench) {
    if(other===role) continue;
    const cross=score(other,[jobFor("独立负责")]);
    expect(cross.w.relevant,other).toBe(false);
    expect(cross.work.score!).toBeLessThan(owner.work.score!);
  }
});

it.each(bench)("%s 同一实习分段、换名、交换顺序不多算一段",(role,body)=>{
  const first=job(role,"独立负责"+body,"字节跳动","a");
  first.heading=first.title+" | 2026.03 - 2026.06";
  const second=job(role,"负责开发业务功能，完成联调。","北京字跳网络技术有限公司","b");
  second.heading=second.title+" | 2026.07 - 2026.09";
  const project={...job(role,"实现独立工具，使用断点续传上传图片，通过回归测试。","上传工具","p"),group:"个人项目",title:"上传工具"};
  const result=(jobs:Entry[])=>{
    const {work,report,bonus}=score(role,[...jobs,project]);
    return [work.score,work.weight,bonus,report.career?.title,report.scenarios.map(x=>x.scores[0])];
  };
  expect(result([first,second])).toEqual(result([first]));
  expect(result([second,first])).toEqual(result([first]));
});

it.each(["大模型算法","推荐算法"])("%s 订单校验和缓存命中率不冒充算法效果",role=>{
  const run=(word:string)=>score(role,[job("后端开发","独立负责订单接口，设计请求幂等"+word+"，使用 Redis 实现重试，缓存命中率提升至 97%。")]);
  expect(run("检查").work.score).toBe(run("校验").work.score);
  expect(run("校验").w.skills).not.toContain("数据质量");
  expect(run("校验").w.skills).not.toContain("效果评测");
  expect(run("校验").w.relevant).toBe(false);
});

it.each([
 ["Agent 开发","负责设计报销审批工作流，接入工单流转。"],
 ["AI Infra","部署 vLLM 服务，提供业务接口。"],
 ["大模型算法","开发业务接口，接入大模型 API。"],
 ["测试开发","实现订单服务，编写单元测试并通过集成测试。"],
 ["后端开发","负责调用外部 API，开发浏览器界面。"],
 ["前端开发","开发存储服务，优化请求延迟。"],
 ["推荐算法","实现列表排序，按时间排序。"],
])("%s 通用动作不直接认定对口",(role,body)=>{
  expect(score(role,[job("研发",body)]).w.relevant).toBe(false);
});

it("没有入职、派遣、客户项目不借用甲方平台",()=>{
  const [role,body]=bench[0];
  const run=(tag:string,prefix="")=>score(role,[job(role,prefix+"独立负责"+body,"腾讯 | "+tag)]);
  expect(run("待入职").work.score).toBeNull();
  for(const item of [run("外包"),run("客户项目"),run("研发","本人由第三方派遣。")]){
    expect(item.w.platform).toBeUndefined();
    expect(item.bonus).toBe(0);
  }
  const partial=score(role,[job(role,"独立负责订单接口，计划上线，预计延迟降低 50%。")]);
  expect(partial.w.owned).toBe(true);
  expect(partial.w.live).toBe(false);
  expect(partial.w.measured).toBe(false);
});

it("同一雇主的其他岗位成果不能替代主方向验收",()=>{
  const first=job("后端开发","参与开发订单接口。");
  const second={...first, points:[...first.points, "独立负责"+bench[3][1]]};
  const before=score("后端开发",[first]);
  const after=score("后端开发",[second]);
  expect(after.w.owned).toBe(false);
  expect(after.w.measured).toBe(false);
  expect(after.w.depth).toBe(before.w.depth);
  expect(after.w.integrated).toBe(false);
});

it("同一雇主有间隔且有独立交付时保留第二段实习",()=>{
  const [role,body]=bench[0];
  const first=job(role,"独立负责"+body,"腾讯","a");
  const second=job(role,"负责设计库存接口，采用条件更新防止并发写，联调通过。","腾讯","b");
  first.heading=first.title+" | 2025.03 - 2025.06";
  second.heading=second.title+" | 2026.03 - 2026.06";
  const before=score(role,[first]), after=score(role,[first,second]);
  expect(after.work.score!).toBeGreaterThan(before.work.score!);
  expect(after.bonus).toBe(before.bonus);
});

it("岗位名称与实做方向不同时，跨分句识别 Agent 的任务执行与验证",()=>{
  const actual=job("后端开发","主导重构服务端 Agent，自动接收任务并验证结果；构建可断点恢复的工作流。");
  const info=score("Agent 开发",[actual]).w;
  expect(info.relevant).toBe(true);
  expect(info.owned).toBe(true);
  expect(info.skills).toContain("执行控制");
});
it.each(bench)("%s 工作评价以已核实的任务为准，跨五阶段复用评分尺度",(role)=>{
  const quote="将灰度实例的请求按租户隔离，故障期间只暂停单个租户";
  const e=job(role,quote);
  const facts:Facts={entries:[e],skills:"",contact:true,layout:[],placeholders:0,bodyPt:10,
    lineRatio:1.5,boldRatio:8,dateErrors:0,stable:true};
  for (const stage of ["日常实习","暑期实习","应届校招","社招","转岗"]) {
    const target={stage,roles:[role],needs:[]};
    const packet=prepare([e],target);
    const M6={point:0,quote,state:"pass",note:"写清了影响范围和实际动作。",responsibility:2,designDepth:12,
      workEvidence:{point:0,quote,fit:21,scope:8,delivery:10,measured:false,live:false}};
    const read=(value:typeof M6)=>readItem(evidence(packet,[],facts),packet.entries[0],{M6:value,checked:[0],findings:[]}).rows.find(c=>c.id==="M6")!;
    const row=read(M6);
    expect(row.workEvidence).toEqual(M6.workEvidence);
    const {r}=beginEvaluation({facts,target,planning:{}}).assess([row],[],true);
    const w=assessWork(e,r,undefined,undefined,0);
    expect(w).toMatchObject({modelDepth:12,match:21,output:10,owned:true,hasWorkEvidence:true});
    expect(read({...M6,workEvidence:{...M6.workEvidence,quote:"其他模块的成果"}}).workEvidence).toBeUndefined();
  }
});
