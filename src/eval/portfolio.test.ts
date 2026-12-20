import { reportView } from "./reportView";
import { attributeEntries } from "./attribution";
import { expect, it } from "vitest";
import { describeLines } from "./document";
import { evaluate, type Facts } from "./engine";
import { scoreReport } from "./competition";
import { curate } from "./curate";
import { entryEvidence } from "./practice";
import { assessWork } from "./experience";
import { credit, practiceCredit } from "./simulation";
import { weightsFor, workShare } from "./competitionPolicy";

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
 expect(plus.groups[1].weight).toBe(0);
 const alone={...defaults,entries:[weak.entries[1]]};
 const assessed=(facts:Facts)=>{
   const review=evaluate(facts,target);
   const entry=facts.entries.length-1;
   const project={overall:36,sameTask:true,levels:[1,1,0,1,0,0],scores:[30,30,0,30,0,0],
     method:{point:0,quote:weak.entries[1].points[0]}};
   review.checks.push({id:"M1",entry,project,area:"项目",title:"实现",note:"仅描述工具",state:"partial"});
   return scoreReport(review,facts);
 };
 const standalone=assessed(alone), combined=assessed(weak);
 expect(standalone.groups[1].score).toBe(36);
 expect(combined.groups[1].weight).toBe(0);
 expect(combined.groups[1].score).toBe(standalone.groups[1].score);
 expect(combined.scenarios[0].scores[1]).toBe(standalone.groups[1].score);
 expect(combined.scenarios[0].protection).toBe(0);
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
 expect(record.integrated).toBe(false);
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
it.each(roleCases)("%s 名企实习保留平台分与勋章，不增加技术深度和交付",(role,body)=>{
 const target={roles:[role],stage:"日常实习",needs:[]};
 const run=(org:string)=>{
   const job={id:"x",group:"实习",title:org+" | "+role+"实习",points:["独立负责"+body+"，通过集成测试并上线。"]};
   const facts={...defaults,entries:[job]};
   const report=scoreReport(evaluate(facts,target),facts);
   const work=report.groups[0].lines[0].work!;
   return {score:report.groups[0].score!, depth:work.depth, output:work.output, bonus:report.extra?.earned??0};
 };
 const ordinary=run("示例公司"), top=run("腾讯");
 expect(top.score-ordinary.score).toBe(11);
 expect(top.bonus-ordinary.bonus).toBe(2);
 expect(top.depth).toBe(ordinary.depth);
 expect(top.output).toBe(ordinary.output);
 expect(run("腾讯 | 外包驻场")).toEqual(ordinary);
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
 expect(result.groups[2].lines.find(l=>l.name==="学历")).toMatchObject({max:3.7,earned:2.1});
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

// Keep the comparison on the combined practice credit. Reflowing the page
// or repeating text can legitimately change the writing and layout axes.
const practicePoints = (result: ReturnType<typeof scoreReport>, index = 0) => {
  const {earned, protection} = result.scenarios[index];
  return Number((earned[0] + earned[1] + protection).toFixed(1));
};

const campusScore = (entries: Facts["entries"], role = "后端开发") => {
  const facts = {...defaults, entries};
  const r = evaluate(facts,{roles:[role],stage:"应届校招",needs:[]});
  return scoreReport(r,facts);
};
const comparison = (s: ReturnType<typeof scoreReport>) => ({
  total: s.total,
  scores: s.groups.map(g=>g.score),
  bonus: s.extra?.earned,
  future: s.scenarios.map(x=>x.total),
  fit: s.directions.map(d=>d.scores),
  career: s.career?.title,
});

it.each(roleCases)("%s 实习和项目重复时，交换栏目不改变计分、勋章和预测",(role,body)=>{
  const job = {id:"j",group:"实习经历",title:"腾讯 | "+role+"实习生",
    points:["独立负责"+body+"，固定负载下延迟由 80ms 降至 42ms，通过回归测试并上线。"]};
  const project = {...job,id:"p",group:"项目经历",title:"业务平台"};
  const single = campusScore([job], role);
  const first = campusScore([job,project],role);
  const second = campusScore([project,job],role);
  expect(comparison(second)).toEqual(comparison(first));
  expect(second.groups[0].score).toBe(single.groups[0].score);
  expect(second.groups[1].score).toBe(single.groups[1].score);
  expect(second.extra?.earned).toBe(single.extra?.earned);
  expect(second.groups[0].lines[0].entry).toBe(1);
  expect(second.entryReviews.map(x=>x.entry)).toEqual([0,1]);
});

it("复核顺序敏感的订单案例，项目栏复制不能吞掉有任职依据的实习",()=>{
  const body = "独立负责订单服务核心链路，为避免并发重复扣款，基于 Redis 分布式锁实现订单幂等校验，改用 Kafka 消息队列异步投递。固定负载下压测 100 并发，P95 延迟从 180ms 降至 60ms，完成回归测试并上线。";
  const job = {id:"j",group:"实习经历",title:"腾讯 | 后端开发实习生",points:[body]};
  const project = {id:"p",group:"项目经历",title:"个人项目 | 订单平台",points:[body]};
  const run = (entries: Facts["entries"])=>{
    const f = {...defaults,education:"普通大学 历史学 本科",entries};
    return scoreReport(evaluate(f,{roles:["后端开发"],stage:"应届校招",needs:[]}),f);
  };
  const a = run([job,project]), b = run([project,job]);
  const baseline = run([job]).total;
  expect(baseline).not.toBeNull();
  expect([a.total,b.total]).toEqual([baseline,baseline]);
});

it("跨栏只剔除重复任务，项目中的其他实现仍按自身证据评价",()=>{
  const common = "为避免并发重复扣款，独立设计订单接口，改用 Redis 分布式锁实现幂等，固定负载下压测 P95 从 90ms 降至 40ms，已上线。";
  const job = {id:"j",group:"实习经历",title:"示例科技 | 后端实习生",points:[common]};
  const project = {id:"p",group:"项目经历",title:"文档库",points:["实现文件上传接口。"]};
  const both = {...project,points:[common, ...project.points],pointIds:["a","b"]};
  const baseline = campusScore([job,project]);
  for(const entries of [[job,both],[both,job]]){
    const result = campusScore(entries);
    expect(result.groups[1].score).toBe(baseline.groups[1].score);
    expect(result.groups[1].lines[0].entry).toBe(entries.indexOf(both));
    expect(result.groups[0].score).toBe(baseline.groups[0].score);
  }
  expect(both.points).toEqual([common,...project.points]);
});

it("无标题正文可恢复，保留原行位置，不把技能和简介认成项目",()=>{
  const lines = ["项目经历","技术栈：Java、Redis","独立开发订单服务，基于 Kafka 实现异步投递。","实现超时重试。","项目二","负责文件上传。"]
    .map((text,i)=>({text,id:String(i),kind:["section","text","text","bullet","entry","ordered"][i]}));
  const {entries} = describeLines(lines);
  expect(entries.map(e=>e.pointIds)).toEqual([["2","3"],["5"]]);
  expect(describeLines(lines.slice(0,2)).entries).toHaveLength(0);
});

it("同名与同一句通用验证不合并，独立任务和原始引用位置都保留",()=>{
  const shared = "设计订单接口，基于 Redis 分布式锁实现订单幂等校验。";
  const next = "实现消息队列的失败重试和死信处理。";
  const ok = "完成回归测试。";
  const job = {id:"j",title:"示例公司 | 实习生",group:"实习经历",points:[shared,ok]};
  const project = {id:"p",title:"订单系统",group:"项目经历",points:[shared,next,ok],
    pointIds:["first","second","third"],pointRows:[3,2,1],originalPoints:[shared,next,ok],
    technicalProof:[{index:0,method:"分布式锁",quote:shared},{index:1,method:"失败重试",quote:next}]};
  const other = {...project,id:"other",points:["开发订单历史数据导出接口。",ok],
    pointIds:["export","result"],technicalProof:[],pointRows:[1,1],originalPoints:undefined};
  const f = {...defaults,entries:[project,other,job]};
  const r = evaluate(f,{roles:["后端开发","Agent 开发"],stage:"应届校招",needs:[]});
  const {entries} = attributeEntries(f.entries,r.kinds);
  expect(entries[0]).toMatchObject({points:[next,ok],pointIds:["second","third"],
    pointRows:[2,1],originalPoints:[next,ok],technicalProof:[{index:0,method:"失败重试",quote:next}]});
  expect(entries[1]).toBe(other);
  expect(r.abilities.find(a=>a.name==="消息投递")).toMatchObject({entry:0,point:1,lineId:"second"});
  expect(r.abilities.find(a=>a.name==="数据存储")).toMatchObject({entry:2,point:0});
  expect(project.technicalProof[1].index).toBe(1);
});

it.each(["个人开源 | 120 Stars","上游维护者"])("保留有明确身份的开源记录和勋章 %s", identity=>{
  const open = {id:"o",title:"demo/core | "+identity,group:"开源经历",
    points:["独立开发服务端接口，使用版本校验防止并发覆盖。故障注入测试通过，提交 PR #12 已合并。"]};
  const project = {...open,id:"p",group:"项目经历",title:"服务端接口"};
  const baseline = campusScore([open]);
  expect(baseline.extra?.earned).toBeGreaterThan(0);
  const a = campusScore([open,project]), b = campusScore([project,open]);
  expect(a.extra?.earned).toBe(baseline.extra?.earned);
  expect(b.groups[1].lines[0]?.entry).toBe(1);
  expect(comparison(a)).toEqual(comparison(b));
});

it("不同 PR 编号不按数字模板合并，相同指标改写不产生新实习",()=>{
  const job = (id:string,point:string)=>({id,group:"实习经历",title:"示例公司 | 研发实习生",points:[point]});
  const rows = ["修复导出转义错误，提交 PR #100。","修复导出转义错误，提交 PR #101。",
    "独立开发搜索接口，延迟降至 45ms。","独立开发搜索接口，延迟降至 46ms。"].map((p,i)=>job(String(i),p));
  const {entries} = attributeEntries(rows,rows.map(()=>"工作实践"));
  expect(entries.filter(e=>e.points.length).map(e=>e.id)).toEqual(["0","1","2"]);
});

it("独立的验证行跟随对应实现，不挪给前面的另一个任务",()=>{
  const shared = "设计订单接口，基于 Redis 分布式锁实现订单幂等校验。";
  const check = "验证：模拟请求重放，未发生重复扣款。";
  const extra = "负责实现图片上传。";
  const job = {id:"j",title:"示例公司 | 实习生",group:"实习经历",points:[shared,check]};
  const project = {id:"p",title:"应用",group:"项目经历",points:[extra,shared,check]};
  const {entries} = attributeEntries([project,job],["项目","工作实践"]);
  expect(entries[0].points).toEqual([extra]);
  expect(entries[1].points).toEqual([shared,check]);
});

it("同一条任务在单段里重复不加技术分，表达仍保留重复提醒",()=>{
  const point = "独立负责实现订单接口，基于 Redis 分布式锁避免并发重复扣款。";
  const e = {id:"j",title:"示例公司 | 实习生",group:"实习经历",points:[point]};
  const copy = {...e,points:[point,point,point]};
  const r = evaluate({...defaults,entries:[copy]},{roles:["后端开发"],stage:"应届校招",needs:[]});
  expect(r.checks.find(c=>c.id==="W2")?.state).toBe("partial");
  expect(campusScore([copy]).groups[0].score).toBe(campusScore([e]).groups[0].score);
});

it.each(roleCases)("%s 实习与独立项目互补，复制或无关经历不获额外实践分", (role,body) => {
  const job = {id:"job",title:"示例企业 | "+role+"实习",group:"实习",points:[
    "独立负责"+body+"，通过集成测试并上线。",
  ]};
  const project = {id:"project",title:"个人项目 | "+role,group:"个人项目",points:[
    "独立开发数据处理平台，为解决资源浪费，改用批量处理，"+body+"，固定负载下延迟由 80ms 降至 42ms，通过回归测试。",
  ]};
  const other = {id:"other",title:"书店 | 店员",group:"实习",points:["负责图书上架和收银，每日整理书架。"]};
  const run = (entries: Facts["entries"], stage: string) => {
    const facts = {...defaults,entries};
    return scoreReport(evaluate(facts,{roles:[role],stage,needs:[]}),facts);
  };
  for (const stage of ["日常实习","暑期实习"]) {
    const solo = run([project],stage), work = run([job],stage);
    const both = run([project,job],stage);
    expect(practicePoints(both)).toBeGreaterThan(practicePoints(solo));
    expect(practicePoints(both)).toBeGreaterThan(practicePoints(work));
    expect(both.groups[0].score).toBe(work.groups[0].score);
    expect(both.groups[1].score).toBe(solo.groups[1].score);
    expect(practicePoints(run([project,other],stage))).toBe(practicePoints(solo));
    expect(practicePoints(run([project,job,{...job,id:"copy"}],stage))).toBe(practicePoints(both));
    expect(practicePoints(run([job,project],stage))).toBe(practicePoints(both));
    expect(practicePoints(run([project,{...job,points:project.points}],stage))).toBe(practicePoints(solo));
    expect(practicePoints(run([{...job,points:project.points},project],stage))).toBe(practicePoints(solo));
    expect(both.groups[3].weight).toBe(solo.groups[3].weight);
    for (const i of [1,2,3]) {
      expect(practicePoints(both,i)).toBeGreaterThanOrEqual(practicePoints(both,i-1));
      expect(practicePoints(both,i)).toBeLessThanOrEqual(both.groups[0].weight + both.groups[1].weight);
    }
  }
  const campus = run([project],"应届校招");
  expect(practicePoints(run([project,other],"应届校招"))).toBe(practicePoints(campus));
});

it("校招按对应项目认可有验证且获采纳的上游维护，不把维护身份转给其他项目",()=>{
  const run = (role:string, status:string, extra:Facts["entries"]=[]) => {
    const facts={...defaults,entries:[{
      id:"o",group:"开源贡献",title:"ExampleDB | "+role,
      points:["独立负责服务端接口，修复并发写入导致的重复提交，改用版本校验和幂等重试，固定负载下压测延迟从 80ms 降至 42ms。PR #203 "+status+"。"],
    },...extra]};
    return scoreReport(evaluate(facts,{roles:["后端开发"],stage:"应届校招",needs:[]}),facts);
  };
  const accepted=run("核心贡献者","已合并");
  const pending=run("核心贡献者","待合并");
  const peer=run("普通贡献者","已合并");
  expect(accepted.groups[0].score).toBe(0);
  expect(practicePoints(accepted)).toBeGreaterThan(practicePoints(pending));
  expect(practicePoints(accepted)).toBeGreaterThan(practicePoints(peer));
  const added=run("核心贡献者","已合并",[{id:"tool",title:"个人项目",group:"项目",points:["开发工具。"]}]);
  expect(practicePoints(added)).toBe(practicePoints(accepted));
});

function pairedPractice(stage:string, work:number, project:number, role="后端开发", count=1) {
  const [stageWeight, remainder] = weightsFor({stage,roles:[role],needs:[]});
  const pool = stageWeight + remainder;
  const weight = Math.max(stageWeight,Math.round(workShare(stage,count)*pool));
  const weighted = credit(weight,work,150,"experience")+credit(pool-weight,project,150,"project");
  return practiceCredit({
    work:true, project:stage.endsWith("实习"), stageWeight,
    applicableWork:true, independentWork:true, independentProject:project, projectFloor:0, deliveries:count,
  },pool,weighted,work,project);
}

it("实习与项目彼此补充，强实习下普通项目的边际收益更低",()=>{
  const daily=(w:number,p:number)=>pairedPractice("日常实习",w,p);
  const projectAlone=credit(55,95,150,"project");
  expect(Math.abs(daily(75,90)-projectAlone)).toBeLessThan(1);
  expect(pairedPractice("暑期实习",75,90)).toBeGreaterThan(credit(60,95,150,"project"));
  expect(daily(78,88)).toBeGreaterThan(daily(52,88));
  expect(daily(85,88)).toBeGreaterThan(daily(78,88));
  expect(daily(95,80)).toBeGreaterThan(daily(95,70));
  expect(daily(95,70)-daily(95,0)).toBeGreaterThan(daily(120,70)-daily(120,0));
});

it.each(["日常实习","暑期实习","应届校招","社招","转岗"])("%s 实践分在不同分值和交付次数下保持单调且不越界",stage=>{
  for(const role of ["后端开发","推荐算法"]){
    const [w,p] = weightsFor({stage,roles:[role],needs:[]});
    for(const fixed of [0,49,52,75,88,95,110,150]){
      for(const count of [1,2,3]){
        let previousWork = -1, previousProject = -1;
        for(let score=0;score<=150;score++){
          const a = pairedPractice(stage,score,fixed,role,count);
          const b = pairedPractice(stage,fixed,score,role,count);
          if (!(a >= previousWork && b >= previousProject && a <= w+p && b <= w+p))
            throw Error(JSON.stringify({role,stage,count,fixed,score,a,b,previousWork,previousProject}));
          previousWork=a;
          previousProject=b;
        }
      }
    }
  }
});
