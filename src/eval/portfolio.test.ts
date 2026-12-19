import { reportView } from "./reportView";
import { expect, it } from "vitest";
import { describeLines } from "./document";
import { evaluate, type Facts } from "./engine";
import { scoreReport } from "./competition";
import { curate } from "./curate";
import { entryEvidence } from "./practice";
import { assessWork, workScore } from "./experience";

const defaults: Facts = {
  entries: [], skills:"", contact:true, layout:[], placeholders:0, bodyPt:10,
  lineRatio:1.5, boldRatio:8, dateErrors:0, stable:true, education:"大学 本科 计算机科学与技术",
};
const roleCases = [
  ["后端开发","设计服务端接口，实现多版本存储、条件更新与幂等重试"],
  ["Agent 开发","设计工作流，编排工具调用，实现上下文裁剪与失败恢复，构建评测集"],
  ["前端开发","实现浏览器虚拟列表、键盘导航和首屏懒加载，编写回归测试"],
  ["AI Infra","设计推理引擎显存池，优化跨机通信吞吐，建立回归门禁"],
  ["推荐算法","设计负采样，训练排序模型，评估离线 AUC"],
  ["测试开发","搭建测试平台，实现用例初始化、断言与失败归因，增加重试"],
  ["大模型算法","完成语料清洗，采用 LoRA 微调，实现消融实验并评估准确率"],
];
it.each(roleCases)("%s 共享交付证据，复印同一经历不提高匹配度",(role,body)=>{
 const job={id:"a",title:"示例公司 | "+role+"实习",group:"实习",points:["独立负责"+body+"，通过集成测试并上线。"]};
 const target={roles:[role],stage:"日常实习",needs:[]};
 const f={...defaults,entries:[job]};
 const ev=evaluate(f,target);
 expect(ev.coverage).toBeGreaterThanOrEqual(50);
 const result=scoreReport(ev,f);
 expect(result.groups[1].score).toBeNull();
 expect(result.scenarios.every(s=>s.scores[1]===null)).toBe(true);
 const copy={...f,entries:[job,{...job,id:"b"}]};
 expect(evaluate(copy,target).coverage).toBe(ev.coverage);
 const weak={...f,entries:[job,{...job,id:"p",title:"练习",group:"个人项目",points:["做了一个工具"]}]};
 const plus=scoreReport(evaluate(weak,target),weak);
 expect(plus.groups[0].earned+plus.groups[1].earned+plus.scenarios[0].protection).toBeGreaterThanOrEqual(result.groups[0].earned);
 expect(plus.scenarios[0].earned).toEqual(plus.groups.map(g=>g.earned));
 expect(plus.groups[1].earned).toBe(0);
 const plan={...job,points:["计划实现"+body+"，尚未通过验收。"]};
 expect(entryEvidence(plan,role).depth).toBe(0);
});
it.each(roleCases)("%s 项目补充验证不改变权重，毕业时间未知不预支新实习",(role,body)=>{
 const target={roles:[role],stage:"日常实习",needs:[]};
 const run=(result:string)=>{
   const f={...defaults,entries:[
     {id:"job",title:role+"实习",group:"实习",points:["独立负责"+body+"，通过集成测试并上线。"]},
     {id:"project",title:"独立实验",group:"项目",points:["独立设计实验平台，实现"+body+"。"+result]}
   ]};
   return scoreReport(evaluate(f,target),f);
 };
 const before=run(""), after=run("通过故障注入验证并上线，固定负载下延迟由 80ms 降至 42ms。");
 expect(after.groups.map(g=>g.weight)).toEqual(before.groups.map(g=>g.weight));
 expect(before.groups[1].weight).toBeGreaterThan(0);
 expect(after.groups[1].score!).toBeGreaterThanOrEqual(before.groups[1].score!);
 expect(before.scenarios[3].scores[0]).toBe(before.groups[0].score);
 expect(before.career?.title).toContain("确认毕业时间");
});
it("在岗交付与新增经历分开预测，可靠性优先引用同方向的实现",()=>{
 const target={roles:["后端开发"],stage:"暑期实习",needs:[]};
 const f={...defaults,education:"计算机科学 本科 2024.09 - 2028.06",entries:[
   {id:"one",title:"后端开发实习",heading:"甲公司 | 后端开发实习 | 2026.09 至今",group:"实习经历",points:[
     "个人职责：负责服务开发与可靠性建设。",
     "负责存储服务接口，通过版本回退和条件更新解决跨机房并发写入冲突，联调通过。"]},
   {id:"two",group:"实习经历",title:"测试开发实习",points:["实现页面定位失败自动重试。"]}
 ]};
 const ev=evaluate(f,target);
 expect(ev.abilities.find(a=>a.name==="可靠性")?.quote).toContain("条件更新");
 const result=scoreReport(ev,f,false,{},new Date("2026-12-16"));
 expect(result.career?.title).toContain("当前岗位");
 expect(result.scenarios[3].scores[0]!).toBeGreaterThan(result.scenarios[0].scores[0]!);
 expect(result.scenarios[1].scores[0]).toBe(result.scenarios[0].scores[0]);
});
it.each(roleCases)("%s 实现复杂度不替代技术验证，重复机制和计划不加分",(role,body)=>{
 const task="为降低资源成本，"+body+"，增加失败回退机制。";
 const proof=(points:string[])=>entryEvidence({points},role);
 const one=proof([task]);
 expect(one.engineering).toBeGreaterThan(0);
 expect(one.engineering).toBeLessThan(1);
 expect(one.depth).toBe(0);
 expect(proof([task,task,task]).engineering).toBe(one.engineering);
 expect(proof(["计划"+task+"，尚未实现。"]).engineering).toBe(0);
 expect(proof(["技术栈：Redis、RAG、CUDA、React、LoRA、AUC、CI"]).engineering).toBe(0);
});
it.each(roleCases)("%s 独立任务的流量与复测不能拼出高分交付",(role,body)=>{
 const target={roles:[role],stage:"日常实习",needs:[]};
 const job={id:"test",group:"实习经历",title:role+"实习",points:[
   "独立负责"+body+"，通过集成测试。",
   "负责另一个模块，上线后日均覆盖 100 万次请求。"
 ]};
 const record=assessWork(job,evaluate({...defaults,entries:[job]},target));
 expect(record.live).toBe(true);
 expect(record.quality).toBeLessThanOrEqual(36);
 expect(record.delivery).toBeLessThanOrEqual(3);
});
it.each(roleCases)("%s 同一页多轮截图判断不改变实测分、总分及预测",(role,body)=>{
 const target={roles:[role],stage:"日常实习",needs:[]};
 for(const pdfSource of [true,false]){
   const f={...defaults,pdfSource,entries:[{id:"x",group:"项目",title:"应用",points:[body,"负责接口设计","实现数据校验"],pointRows:[4,2,3]}]};
   const r=evaluate(f,target);
   const rounds=(["pass","partial","fail","unknown","na"] as const).map(state=>{
     const result=scoreReport({...r,checks:[...r.checks,{...r.checks[0],id:"M3",state,entry:undefined,note:"建议复核层次"}]},f);
     expect(result.groups[6].score).not.toBeNull();
     expect(result.total).not.toBeNull();
     return result.scenarios.map(s=>[s.scores[6],s.total]);
   });
   for(const scores of rounds) expect(scores).toEqual(rounds[0]);
   const small={...f,bodyPt:7};
   expect(scoreReport(evaluate(small,target),small).groups[6].score!).toBeLessThan(rounds[0][0][0]!);
 }
});
it.each(roleCases)("%s 深度实践的平台背书有上限，与实际交付独立",(role,body)=>{
 const target={roles:[role],stage:"日常实习",needs:[]};
 const job={id:"x",group:"实习",title:role,points:["独立负责"+body]};
 const record={...assessWork(job,evaluate({...defaults,entries:[job]},target)),entry:0,merit:84,match:20,quality:40,relevant:true,depth:12,measured:true,owned:true};
 const score=(platform:string,live:boolean,depth=12)=>workScore([{...record,platform,live,depth}],target.stage);
 expect(score("S",false)-score("",false)).toBe(2);
 expect(score("S+",true)-score("",true)).toBe(2);
 expect(score("S",true)).toBeGreaterThan(score("S",false));
 expect(score("S+",false,0)).toBe(score("",false,0));
});
it("隐去学历不提高教育分",()=>{
 const score=(degree:string)=>{
   const f={...defaults,education:"某大学 计算机科学与技术 "+degree};
   return scoreReport(evaluate(f,{roles:["后端开发"],stage:"日常实习",needs:[]}),f).groups[2].score!;
 };
 expect(score("")).toBeLessThan(score("本科"));
});
it("教育、奖项与项目隔离，未填学位不作零分处理",()=>{
 const items=describeLines(["教育经历","甲大学 | 计算机科学与技术","CCPC 区域赛银牌","实习经历","研发实习","负责接口开发"].map((text,i)=>({text,id:String(i),kind:["section","entry","bullet"][i%3]})));
 expect(items.entries.map(x=>x.title)).toEqual(["研发实习"]);
 const f={...defaults,...items.content,entries:items.entries};
 const result=scoreReport(evaluate(f,{roles:["后端开发"],stage:"日常实习",needs:[]}),f);
 expect(result.groups[2].lines.find(l=>l.name==="学历")).toMatchObject({max:2.5,earned:1.4});
 expect(result.extra?.lines.some(m=>m.symbol==="cup")).toBe(true);
});
it("已写明对照时拦截错误建议，保留独立的采样问题",()=>{
 const n={type:"AI" as const,lineId:"a",title:"对照",body:"未说明对照是单机模式还是其他配置。"};
 const source=new Map([["a","相比单机模式，吞吐升 15%。"]]);
 const ask={...n,body:"未说明采样时长。"};
 expect(curate([n,ask],[],1,source)).toEqual([ask]);
});

it.each(roleCases)("%s 复现与验收能证明交付，语言缺省不抹掉工程能力",(role,body)=>{
  const review=(suffix:string, language="")=>{
    const job={id:"e",group:"实习",title:"研发组 | "+role+"实习",points:["独立负责"+body+suffix]};
    const target={roles:[role],stage:"日常实习",needs:language?[{label:language,bonus:false}]:[]};
    const f={...defaults,entries:[job]};
    const r=evaluate(f,target);
    return {record:assessWork(job,r),score:scoreReport(r,f), evidence:entryEvidence(job,role)};
  };
  const done="，回放异常用例，修复后断言通过，团队验收通过。";
  const baseline=review("，计划回放异常用例，尚未通过验收。");
  const result=review(done);
  expect(result.evidence.verified.some(t=>t.reproduced)).toBe(true);
  expect(result.record.output).toBeGreaterThan(baseline.record.output);
  expect(result.record.live).toBe(false);
  const stack=review(done,"Java 或 Go");
  expect(stack.record.match).toBe(result.record.match);
  expect(stack.score.directions[0].jdMatch).toEqual({matched:0,required:1});
  expect(stack.score.groups[4].score).toBe(result.score.groups[4].score);
  expect(stack.score.groups[0].score).toBe(result.score.groups[0].score);
});

it.each(roleCases)("%s 教育突破不改变工程和项目评分",(role,body)=>{
  const target={roles:[role],stage:"应届校招",needs:[]};
  const educationScore=(education:string,school=true)=>{
    const f={...defaults,education,entries:[{id:"p",title:"实践",group:"项目经历",points:[body]}]};
    const t={...target,school};
    return scoreReport(evaluate(f,t),f);
  };
  const [ug,ms,phd]=["本科","硕士","博士"].map(x=>educationScore("清华大学 计算机科学与技术 "+x));
  expect(ug.groups[2].score).toBeGreaterThan(100);
  expect(ms.groups[2].score).toBeGreaterThan(ug.groups[2].score!);
  expect(phd.groups[2].score).toBe(150);
  expect(phd.groups[2].earned).toBe(phd.groups[2].weight);
  expect(ms.groups[1].score).toBe(ug.groups[1].score);
  expect(ms.groups[4].score).toBe(ug.groups[4].score);
  expect(educationScore("清华大学 软件工程 硕士",false).groups[2].score)
    .toBe(educationScore("示例学院 软件工程 硕士",false).groups[2].score);
});

it.each(roleCases)("%s 企业全称与简称的实习分、勋章一致",(role,body)=>{
  function review(title:string){
    const job={id:"a",title,heading:title+" | "+role+"实习",group:"实习经历",points:["独立负责"+body+"，通过集成测试并上线。"]};
    const f={...defaults,entries:[job]};
    const ev=evaluate(f,{roles:[role],stage:"日常实习",needs:[]});
    const result=scoreReport(ev,f);
    return {platform:assessWork(job,ev).platform,score:result.groups[0].score,medal:result.extra?.lines.some(m=>m.symbol==="work")};
  }
  for(const [brand,short,legal,tier] of [
    ["美团","三快","北京三快在线科技有限公司","S"],
    ["字节跳动","字跳","北京字跳网络技术有限公司","S+"],
  ]){
    const baseline=review(brand);
    expect(baseline).toMatchObject({platform:tier,medal:true});
    expect(review(short)).toEqual(baseline);
    expect(review(legal)).toEqual(baseline);
  }
  const full=review("滴滴出行 用户增长部");
  expect(full).toMatchObject({platform:"S",medal:true});
  expect(full).toEqual(review("滴滴 用户增长部"));
});

it.each(roleCases)("%s 区分执行、主导和他人工作，不靠职位授予个人贡献",(role,body)=>{
 const record=(prefix:string)=>{
   const job={id:"j",title:"样例公司 | "+role+"实习",group:"实习",points:[prefix+body+"，通过集成测试并上线。"]};
   return assessWork(job,evaluate({...defaults,entries:[job]},{roles:[role],stage:"日常实习",needs:[]}));
 };
 expect(record("独立负责").ownership).toBeGreaterThan(record("").ownership);
 expect(record("").owned).toBe(true);
 expect(record("导师主导，自己仅协助").owned).toBe(false);
});

it.each(roleCases)("%s 离线报告只保留展示数据，预测各阶段与完整评分一致",(role,body)=>{
 const job={id:"j",title:"腾讯 | "+role+"实习",group:"实习",points:["独立负责"+body+"，通过集成测试并上线。"]};
 const facts={...defaults,entries:[job]};
 const r=evaluate(facts,{roles:[role],stage:"日常实习",needs:[]});
 const score=scoreReport(r,facts);
 const data={name:"示例",pages:1,sections:[],sectionLengths:[],entries:[job],findings:[],score,
   evaluation:{...r,comments:[],source:"private-model",diff:null}};
 for(const sourceKind of [undefined,"pdf" as const]){
   const view=reportView({...data,sourceKind});
   const json=JSON.stringify(view);
   const legacy=structuredClone(data);
   legacy.evaluation.version="12.0";
   for(const medal of legacy.score.extra?.lines ?? []) if(medal.symbol==="work") medal.reason+=" · S+ 档 · 同类取最高分";
   expect(JSON.stringify(reportView(legacy))).not.toContain("同类取最高分");
   expect(json).not.toMatch(/"(weight|weights|ceiling|raw|adjustment|protection|merit|conversion|denominator|splitReason|max|platform|progress|upgrade|rank)"|最高分|项目原分|private-model/);
   expect(view.score?.scenarios.map(s=>s.total)).toEqual(score.scenarios.map(s=>s.total));
   expect(view.score?.groups.map(g=>g.score)).toEqual(score.groups.map(g=>g.score));
   expect(view.score?.scenarios[0].segments).toEqual(score.groups.slice(0,2).map((_,i)=>{
     const groups=i?score.groups.slice(4):score.groups.slice(0,4);
     const earned=groups.reduce((sum,g)=>sum+g.earned,i?0:score.scenarios[0].protection);
     return Math.round(1000*earned/groups.reduce((sum,g)=>sum+g.weight,0))/10;
   }));
 }
});
