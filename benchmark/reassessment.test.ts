// Fixed, fictional replies. Compare the complete report payload, not just totals.
import { expect, it, vi } from "vitest";
import { assembleReport, reviewDocument } from "../src/eval/workflow";
import { evidence } from "../src/eval/deep";
import { prepare } from "../src/eval/judge";
import type { Facts } from "../src/eval/engine";
import { parseJD, type Target } from "../src/eval/profiles";
import type { ReviewCache } from "../src/eval/scheduler";
import type { Sheet } from "../src/eval/manuscript";
import type { Synthesis } from "../src/eval/synthesis";

const roles = [
  ["后端开发","按流水号去重，回放后没有重复写入"],
  ["Agent 开发","调用超时后按业务号查询，再决定是否重试"],
  ["前端开发","实现键盘焦点恢复，筛选后仍可继续操作"],
  ["AI Infra","同一硬件下调整批处理窗口并验证尾延迟"],
  ["推荐算法","以热度排序为基线，在独立留出集评估召回"],
  ["测试开发","用桩服务模拟乱序回调，并核对流水和状态"],
  ["大模型算法","固定解码参数，对照微调前后结果"],
];
const stages=["日常实习","暑期实习","应届校招","社招","转岗"];
const model = {baseUrl:"https://mock.invalid/v1",model:"offline",apiKey:""};
type ReplyInput = {
  entries:{points:string[];entry:number}[];
  pages?:{lines:{text:string}[]}[];
  roleCriteria?:{role:string;core:string[]}[];
  jd?:string;pointReview?:boolean;batchReview?:boolean;technicalReading?:boolean;
  portfolio?:boolean;strategy?:boolean;pointReviews?:unknown;
};
function reply(x:ReplyInput) {
  if(x.jd)return {requirements:[{label:"Redis",bonus:false}]};
  if(x.technicalReading)return {slots:[],readings:[]};
  if(x.pages)return {reviews:x.pages.map((p,index)=>({index,state:"pass",quote:p.lines[0].text,note:"标题层次清楚，建议保留。"}))};
  const ref={entry:x.entries[0].entry,point:0,quote:x.entries[0].points[0].slice(0,10)};
  if(x.pointReview){
    const quote=x.entries[0].points[0];
    const findings=quote.includes("上传重试")?[{title:"说明重试边界",dimension:"语言表达",
      body:"说明上传重试时如何处理重复请求。",refs:[{entry:0,point:0,quote:"上传重试"}]}]:[];
    return {checked:[0],findings};
  }
  if(x.portfolio===true)return {lead:{...ref,quote:x.entries[0].points[0].split(" | ").slice(1).join(" | ").slice(0,10)}};
  if(x.strategy)return {ref,action:"准备讲清这段实现里的个人分工。",defer:"暂缓扩充工具清单，把时间留给故障复盘。",question:"如何验证改动后的结果？"};
  if(x.pointReviews) {
    const i=x.entries.findIndex(e=>e.points[0].includes("上传重试"));
    const j=x.entries.findIndex(e=>!e.points[0].includes("上传重试"));
    return {strength:"你在「晨风」中"+x.entries[j].points[0].split(" | ").slice(1).join(" | ")+"。",strengthRefs:[j+".0"],
      improvement:"「晚霞」里的上传重试还没交代怎样处理重复请求。",improvementRefs:[i+".0"]};
  }
  const absent=x.roleCriteria?.flatMap(({role,core})=>core.map(name=>({role,name})));
  return {absent,reviews:x.entries.map(({points},entry)=>{
    const quote=points[0];
    const r={point:0,quote,state:"pass",note:"依据可回查"};
    if(!x.batchReview)return {...r,index:entry};
    return {entry,project:null,M1:r,M2:r,M4:r,M6:{...r,responsibility:2,designDepth:9,workEvidence:{point:0,quote,fit:18,scope:6,delivery:7,measured:false,live:false}}};
  })};
}

type Baseline={cache:ReviewCache;synthesis?:Synthesis;built:ReturnType<typeof assembleReport>};
async function run(role:number,stage:string,pdf:boolean,change:string,prior?:Baseline,short=false,cold=false) {
  const rolesIndex=change==="role"?(role+1)%roles.length:role;
  const jd=change==="jd"?"熟悉 Redis":"";
  const target:Target={stage:change==="stage"?stages[(stages.indexOf(stage)+1)%5]:stage,
    roles:[roles[rolesIndex][0]],needs:parseJD(jd),tone:change==="tone"?"mean":"经典"};
  const titles=["晨风","晚霞","远山","清泉"];
  const entries=[roles[role][1],"实现上传重试，通过日志记录失败原因。"+(change==="edit"?"补充回放验证。":""),
    "使用脚本汇总日志，比较两次执行的结果。","设计搜索接口，支持分页读取数据。"].slice(0,short?2:4)
    .map((p,i)=>({id:"e"+i,title:titles[i],heading:titles[i],group:i?"项目经历":"实习经历",points:[p],pointIds:["line"+i]}));
  if(change==="move")entries.reverse();
  if(change==="swap")[entries[1],entries[2]]=[entries[2],entries[1]];
  if(change==="delete")entries.pop();
  if(change==="add")entries.push({id:"e4",title:"云海",heading:"云海",group:"项目经历",
    points:["负责开发表格导出工具，按字段校验记录。"],pointIds:["line4"]});
  if(pdf)entries.forEach((e,i)=>{e.id="pdf"+i;e.pointIds=["p"+i]});
  const education=change==="education"?"示例大学 软件工程 硕士":"示例大学 软件工程 本科";
  const facts:Facts={entries,education,pdfSource:pdf,contact:true,skills:"",layout:[],placeholders:0,
    bodyPt:change==="layout"?9:10,lineRatio:1.5,boldRatio:12,dateErrors:0,stable:true};
  const regions=entries.map((e,i)=>({id:e.pointIds[0],text:e.points[0],page:1,kind:"bullet",x:10,y:100+i*50,w:375,h:18}));
  const sheets:Sheet[]=[{width:600,height:840,regions,image:JSON.stringify([regions,education,facts.bodyPt])}];
  const input={facts,originals:new Map(regions.map(r=>[r.id,r.text])),capture:Promise.resolve(sheets),
    data:{entries,name:"演示",sourceKind:pdf?"pdf" as const:undefined,pages:1,sections:[],sectionLengths:[],findings:[]}};
  const packet=prepare(entries,target);
  const cache:ReviewCache=new Map(cold ? undefined : prior?.cache);
  const models={text:change==="model"?{...model,model:"other"}:model,vision:model};
  const start=performance.now();
  const result=await reviewDocument({facts,target,planning:{},sheets},{
    models,data:evidence(packet,sheets,facts),visual:true,sheets,jd,cache,
    signal:new AbortController().signal,timeout:5000,progress:()=>{},
  },cold ? undefined : prior?.synthesis);
  const {assessment,synthesis,tasks,goals}=result;
  const built=assembleReport({assessment,input,models,mode:"full",jd,goals,comments:[],synthesis,
    previous:prior && {last:prior.built.last,notes:prior.built.notes,score:prior.built.report.score?.total},
    privateMode:true,tasks,sheets,packet});
  const ms=performance.now()-start;
  return {cache,synthesis,built,ms,requests:result.timings.requests,reused:tasks.reduce((n,t)=>n+t.reuse,0),
    tasks:tasks.map(t=>[t.id,t.state,t.reason]),requested:tasks.filter(t=>t.requested).map(t=>t.id)};
}

it("七方向 × 五阶段 × 编辑器和 PDF，固定回复复评与冷启动逐项一致",async()=>{
  const stats=new Map<string,number[]>();
  let calls=0;
  vi.stubGlobal("fetch",async (_url:string,init:RequestInit)=>{
    calls++;
    const payload=JSON.parse(String(init.body)).messages[1].content;
    const answer=reply(JSON.parse(typeof payload==="string"?payload:payload[0].text));
    return Response.json({choices:[{message:{content:JSON.stringify(answer)}}]});
  });
  try {
    for(const [role] of roles.entries())for(const stage of stages)for(const pdf of [false,true]){
      const shortBase=await run(role,stage,pdf,"",undefined,true);
      const short=await run(role,stage,pdf,"edit",shortBase,true);
      const full=await run(role,stage,pdf,"edit",shortBase,true,true);
      expect(short.built).toEqual(full.built);
      expect(short.reused).toBeGreaterThan(0);
      expect(short.requests).toBeLessThanOrEqual(full.requests);
      const base=await run(role,stage,pdf,"");
      expect(base.built.report.score?.total,JSON.stringify(base.tasks)).toBeTypeOf("number");
      expect(base.tasks.filter(t=>t[1]!=="完成")).toEqual([]);
      expect(base.requested.some(id=>id.startsWith("P:"))).toBe(true);
      expect(base.built.notes.length).toBeGreaterThan(0);
      for(const change of ["same","layout","edit","swap","move","add","delete","education","tone","role","stage","jd","model"]){
        const name=[role,stage,pdf,change].join("/");
        const start=calls;
        const warm=await run(role,stage,pdf,change,base);
        expect(calls-start,name).toBe(warm.requests);
        const cold=await run(role,stage,pdf,change,base,false,true);
        expect(warm.built,name).toEqual(cold.built);
        expect(warm.built.last.key===base.built.last.key,name).toBe(!["role","stage","jd","model"].includes(change));
        if(change==="same")expect(warm.requested,name).toEqual([]);
        const diff=warm.built.report.evaluation?.diff;
        if(change==="delete")expect(diff,name).toMatchObject({removed:1,changed:0});
        if(change==="add" || change==="edit")expect(diff,name).toMatchObject({removed:0,changed:1});
        if(change==="swap" || change==="move")expect(diff,name).toMatchObject({changed:0,removed:0});
        if(change==="swap")expect(warm.requested.some(id=>id.startsWith("B:")),name).toBe(false);
        if(change==="tone")expect(warm.requested,name).toEqual(["synthesis"]);
        if(change==="jd" || change==="role")expect(warm.requested,name).toContain("M5");
        if(change==="layout" || change==="education")expect(warm.requested.some(id=>id.startsWith("B:")),name).toBe(false);
        if(change==="edit" || change==="layout")expect(warm.requests,name).toBeLessThan(cold.requests);
        const total=stats.get(change)??[0,0,0,0,0];
        [1,warm.requests,cold.requests,warm.ms,cold.ms].forEach((n,i)=>total[i]+=n);
        stats.set(change,total);
      }
    }
    console.info("scenario, pairs, warm/cold calls, warm/cold mean ms (mock)");
    for(const [name,[pairs,w,c,wm,cm]] of stats)console.info(name,pairs,w,c,(wm/pairs).toFixed(1),(cm/pairs).toFixed(1));
  } finally {vi.unstubAllGlobals()}
},120000);
