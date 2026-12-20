import type { Page, Route } from "@playwright/test";

export async function mockChecks(page:Page) {
  const calls:string[]=[];
  await page.route("**/chat/completions",async route=>{
    const req=route.request();
    const body=req.postDataJSON();
    const value=body.messages[1].content;
    const visual=Array.isArray(value);
    if (value !== "ping" && !(visual && value[0].text.startsWith("请识别纯色图片"))) {
      if (/^https:\/\/api\.(deepseek\.com|minimax\.cn)\//.test(req.url())) return route.abort();
      return route.fallback();
    }
    const key=req.headers().authorization;
    calls.push(key);
    if(key==="Bearer denied") return route.fulfill({status:401,body:"invalid"});
    if(key==="Bearer limited") return route.fulfill({status:429,body:"busy"});
    const color=visual ? await page.evaluate(async src=>{
      const img=new Image();
      img.src=src;
      await img.decode();
      const ctx=document.createElement("canvas").getContext("2d")!;
      ctx.drawImage(img,0,0);
      return ctx.getImageData(0,0,1,1).data[0] ? "red":"blue";
    },value[1].image_url.url) : undefined;
    await route.fulfill({json:{choices:[{message:{content:JSON.stringify({ok:true,color})}}]}});
  });
  return calls;
}

export async function answerBatch(route:Route, data:{entries:{points:string[]}[]}, withIssue=false){
 const reviews=data.entries.map(({points},entry)=>{
   const point=points.findIndex(p=>p.length>4 && !p.includes("[隐藏]"));
   const r={point,state:"pass",quote:points[point]?.slice(0,10),note:"依据可回查"};
   const index=points.findIndex(p=>p.includes("规则校验和模型评审"));
   const findings=withIssue && index>=0?[{dimension:"技术合理性",impact:"core",title:"说明评审分歧的处理方式",body:"规则校验和模型评审得出不同结论时，如何处理？举一个核验步骤。",refs:[{point:index,quote:"规则校验和模型评审"}]}]:[];
   return {entry,M1:r,M2:r,M4:r,M6:r,checked:points.map((_,i)=>i),findings};
 });
 await route.fulfill({json:{choices:[{message:{content:JSON.stringify({reviews})}}]}});
}

export function isSupportingReview(data: Record<string, unknown>) {
  return data.extractFacts === true || data.technicalReading === true || data.portfolio === true || data.strategy === true;
}

export async function reviewAnswer(route: Route) {
  const payload = route.request().postDataJSON().messages[1].content;
  const image = Array.isArray(payload);
  const data = JSON.parse(image ? payload[0].text : payload);
  if(data.portfolio===true||data.strategy===true){
    const ref={entry:0,point:0,quote:data.entries[0].points[0].slice(0,10)};
    const choice=data.candidates?.find((o:{role:string; text?:string})=>o.role==="后端开发" && o.text && o.text.length>=10);
    const picks=choice?[{id:choice.id,quote:choice.text.slice(0,10),field:"业务后端",angle:"先说明异常分支的处理方式与验证过程。"}]:[];
    const info=data.portfolio===true?{lead:ref}:{ref,picks,action:"准备讲清任务编排里的个人分工。",defer:"暂缓扩充工具清单，把时间留给故障复盘。",question:"同一时间戳下如何避免漏读？"};
    return route.fulfill({json:{choices:[{message:{content:JSON.stringify(info)}}]}});
  }
  if(data.extractFacts || data.technicalReading)return route.fulfill({json:{choices:[{message:{content:JSON.stringify({slots:[],readings:[]})}}]}});
  if(data.batchReview)return answerBatch(route,data);
  const answer = data.pointReview
    ? { checked: data.entries[0].points.map((_:string,i:number)=>i), findings:[] }
    : data.jd ? {requirements:[{label:"Redis",bonus:false}]}
    : {absent:data.roleCriteria?.flatMap(({role,core}:{role:string;core:string[]})=>core.map(name=>({role,name}))),reviews: (image ? data.pages : data.entries).map((item:any,index:number)=>({
        index, state:"pass", note:"依据可回查",
        assessment:image ? "标题和正文之间有清楚的层次。" : undefined,
        quote:(image ? item.lines.map((l:any)=>l.text) : item.points)
          .find((line:string)=>line.length>6 && !line.includes("[隐藏]"))?.slice(0,8)
      }))};
  await route.fulfill({json:{choices:[{message:{content:JSON.stringify(answer)}}]}});
}

export async function requestStubReview(page: Page, respond:typeof reviewAnswer=reviewAnswer) {
  await page.route("https://review.invalid/**",respond);
  await mockChecks(page);
  const dialog = page.locator(".oe-dialog");
  await dialog.getByLabel("管理模型服务").click();
  await dialog.getByLabel("单独配置视觉模型").check();
  await dialog.getByLabel("接口地址", {exact:true}).fill("https://review.invalid/v1");
  await dialog.getByLabel("视觉接口地址").fill("https://review.invalid/v1");
  await dialog.getByLabel("文本 API Key").fill("stub-key");
  await dialog.getByLabel("视觉 API Key").fill("stub-image");
  await dialog.getByText("完成", {exact:true}).click();
  await dialog.locator(".oe-main").click();
  await dialog.getByRole("button",{name:"查看报告"}).waitFor();
}
