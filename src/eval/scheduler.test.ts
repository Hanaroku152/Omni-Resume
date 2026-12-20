// @vitest-environment node
import { expect, it } from "vitest";
import { prepare, ProviderError } from "./judge";
import { fallbackReviews, fallbackNotice } from "./pipeline/task";
import { blocksScore, runReview } from "./scheduler";

function setup() {
  const model = {
    baseUrl: "https://example.invalid",
    apiKey: "",
    model: "mock",
  };
  const entries = Array.from({ length: 7 }, (_, i) => ({
    id: String(i),
    title: "项目" + i,
    group: "项目",
    points: ["负责实现订单查询接口。"],
  }));
  return {
    models: { text: model, vision: model },
    data: {
      text: prepare(entries, {
        stage: "应届校招",
        roles: ["后端开发"],
        needs: [],
      }),
      visual: {
        pages: [],
        typography: undefined,
        bodyPt: 10,
        lineHeight: 1.5,
        boldPercent: 12,
      },
    },
    jd: "熟悉 Redis",
    visual: false,
    sheets: [],
    cache: new Map(),
    signal: new AbortController().signal,
    timeout: 5000,
    progress: () => {},
  };
}

it("岗位解析只阻塞岗位匹配，完成后工作槽继续审阅，结果保持原顺序", async () => {
  let ready = false,
    peak = 0,
    points = 0;
  let release!: () => void;
  const fourPoints = new Promise<void>((resolve) => {
    release = resolve;
  });
  const dependencies: boolean[] = [];
  const review = await runReview({
    ...setup(),
    progress(tasks) {
      const active = tasks.filter((t) => t.state === "执行中");
      peak = Math.max(peak, active.length);
      points = Math.max(
        points,
        active.filter((t) => t.id.startsWith("P:")).length,
      );
      if (points === 4) release();
    },
    async request(_, __, input) {
      const body = JSON.parse(String(input));
      if (body.jobEvidence)
        dependencies.push(ready && body.jobEvidence[0]?.label === "Redis");
      if (body.pointReview) await fourPoints;
      if (body.jd) {
        ready = true;
        return { requirements: [{ label: "Redis", bonus: false }] };
      }
      return { checked: [0], findings: [] };
    },
  });
  expect(dependencies).toEqual([true]);
  expect(peak).toBe(4);
  expect(points).toBe(4);
  expect(review.tasks.slice(-7).map((t) => t.id)).toEqual([
    "P:0",
    "P:1",
    "P:2",
    "P:3",
    "P:4",
    "P:5",
    "P:6",
  ]);
});

it("无 JD 直接评估方向，限流后剩余队列收敛到两路", async () => {
  let peak = 0;
  let limited!: () => void;
  const throttle = new Promise<void>((resolve) => {
    limited = resolve;
  });
  let release!: () => void;
  const pair = new Promise<void>((resolve) => {
    release = resolve;
  });
  const review = await runReview({
    ...setup(),
    jd: "",
    progress(tasks) {
      if (tasks.some((t) => t.id === "M5" && t.state === "失败")) limited();
      peak = Math.max(
        peak,
        tasks.filter((t) => t.state === "执行中" && t.id.startsWith("P:"))
          .length,
      );
      if (peak === 2) release();
    },
    async request(_, __, input) {
      const body = JSON.parse(String(input));
      if (body.jobEvidence) throw new ProviderError(429);
      await throttle;
      if (body.pointReview) await pair;
      return { checked: [0], findings: [] };
    },
  });
  expect(review.tasks.find((t) => t.id === "M5")?.reason).toContain("请求受限");
  expect(peak).toBe(2);
  expect(review.tasks.slice(-7).every((t) => t.state === "完成")).toBe(true);
});

it("同一服务的首轮并行启动视觉和长批审，读档释放后继续匹配", async () => {
  let release!: () => void;
  const held = new Promise<void>(resolve => {release=resolve});
  let first:string[]=[];
  const base=setup();
  const sheets=[{image:"page",width:100,height:100,regions:[]}];
  const pages=[{index:0,pageNumber:1,width:100,height:100,fill:10,lines:[]}];
  const result=await runReview({
    ...base, combined:true, jd:"", visual:true, sheets,
    data:{...base.data,visual:{...base.data.visual,pages}},
    parallelFacts: held, parallelReading: held,
    progress(tasks){
      const active=tasks.filter(t=>t.state==="执行中");
      if(!first.length && active.length===2) {
        first=active.map(t=>t.id);
        release();
      }
    },
    async request(){ await held; return { reviews:[] }; },
  });
  expect(first).toEqual(["M3","B:0"]);
  expect(result.tasks.some(t=>t.id==="M5" && t.state!=="排队")).toBe(true);
});

it("独立视觉服务不占文本并发，使用同一服务时共享限额", async () => {
  for (const separate of [true, false]) {
    const options = setup();
    let peak = 0;
    const vision = {
      ...options.models.vision,
      baseUrl: separate
        ? "https://vision.invalid"
        : options.models.text.baseUrl,
    };
    await runReview({
      ...options,
      visual: true,
      models: { ...options.models, vision },
      progress(ts) {
        peak = Math.max(peak, ts.filter((t) => t.state === "执行中").length);
      },
      async request() {
        return { checked: [0], findings: [] };
      },
    });
    expect(peak).toBe(separate ? 5 : 4);
  }
});

it("调换经历顺序后复用逐段结果，并按新顺序定位", async () => {
  const options = {
    ...setup(),
    entryIds: Array.from({ length: 7 }, (_, i) => String(i)),
  };
  options.data.text.entries.forEach((e, i) => (e.points[0] += "第" + i + "组"));
  let count = 0;
  const request = async (_: unknown, __: unknown, payload: unknown) => {
    const data = JSON.parse(String(payload));
    if (data.pointReview) count++;
    return {
      checked: [0],
      findings: data.pointReview
        ? [
            {
              dimension: "语言表达",
              title: "需要精简",
              body: "删去重复的描述",
              refs: [{ entry: 0, point: 0, quote: data.entries[0].points[0] }],
            },
          ]
        : [],
    };
  };
  await runReview({ ...options, request });
  expect(count).toBe(7);
  options.data.text.entries.reverse();
  options.entryIds.reverse();
  options.data.text.entries.forEach((entry, i) => (entry.entry = i));
  const repeated = await runReview({ ...options, request });
  expect(count).toBe(7);
  expect(repeated.findings).toHaveLength(7);
  for (const finding of repeated.findings) {
    const ref = finding.refs[0];
    expect(ref.quote).toBe(
      options.data.text.entries[ref.entry].points[ref.point],
    );
  }
  expect(
    repeated.tasks
      .filter((t) => t.id.startsWith("P:"))
      .every((t) => t.state === "复用"),
  ).toBe(true);
  options.data.text.entries[1].points[0] = "实现一项不同的工作。";
  await runReview({ ...options, request });
  expect(count).toBe(8);
  expect(
    [...options.cache.keys()].filter((k) => k.startsWith("point:")),
  ).toHaveLength(7);
});

it("仅在开启重试后对服务不可用重试一次", async () => {
  for (const enabled of [false, true]) {
    let attempts = 0;
    const result = await runReview({
      ...setup(),
      retryTransient: enabled,
      async request(_, __, input) {
        if (JSON.parse(String(input)).jd) {
          attempts++;
          if (attempts === 1) throw new ProviderError(503);
          return { requirements: [{ label: "Redis", bonus: false }] };
        }
        return { checked: [0], findings: [] };
      },
    });
    expect(attempts).toBe(enabled ? 2 : 1);
    expect(result.tasks[0].state).toBe(enabled ? "完成" : "失败");
  }
});

// Comparative transport fixture. Both schedulers receive identical judgments.
function fixture() {
  const base = setup();
  base.data.text.entries.forEach((e, i) => (e.points[0] += "分组" + i));
  const sizes: number[] = [];
  let bad = -1;
  const request = async (
    _: unknown,
    prompt: string,
    payload: unknown,
    _signal: AbortSignal,
    usage?: (n: number) => void,
  ) => {
    const x = JSON.parse(String(payload));
    sizes.push(prompt.length + String(payload).length);
    usage?.(12);
    if (x.pointReview) return { checked: [0], findings: [] };
    return {
      reviews: x.entries.map((e: { points: string[] }, entry: number) => {
        const quote = e.points[0];
        const r = { state: "pass", note: "能核对具体职责", quote, point: 0 };
        return x.batchReview
          ? {
              entry,
              M1: r,
              M2: r,
              M4: r,
              M6: quote.includes("分组" + bad)
                ? { ...r, quote: "未出现的引文" }
                : r,
              checked: [0],
              findings: [
                {
                  dimension: "语言表达",
                  title: "精简",
                  body: "删掉重复的铺垫",
                  refs: [{ point: 0, quote }],
                },
              ],
            }
          : { ...r, index: entry };
      }),
    };
  };
  return {
    opts: { ...base, jd: "", combined: true, request },
    sizes,
    corrupt: (index: number) => (bad = index),
  };
}
it("分批和原路径逐维证据相同，七段文字审阅从十二次降至四次", async () => {
  const { opts, sizes } = fixture();
  const legacy = await runReview({
    ...opts,
    combined: false,
    cache: new Map(),
  });
  const old = sizes.splice(0);
  const current = await runReview(opts);
  const facts = (r: typeof current) =>
    r.rows
      .map((row) => [row.id, row.entry, row.state, row.quote].join("/"))
      .sort();
  expect(facts(current)).toEqual(facts(legacy));
  expect(current.rows).toHaveLength(35);
  expect(
    current.tasks.every(
      (t) =>
        t.state === "完成" &&
        t.tokens === 12 &&
        t.queueMs != null &&
        t.requestMs != null,
    ),
  ).toBe(true);
  expect([old.length, sizes.length]).toEqual([12, 4]);
  const sum = (input: number[]) => input.reduce((a, b) => a + b, 0);
  console.info(
    "7 entries, text only, request characters",
    sum(old),
    sum(sizes),
  );
  expect(sum(sizes)).toBeLessThan(sum(old));
  sizes.length = 0;
  await runReview(opts);
  expect(sizes).toHaveLength(0);
  opts.data.text.entries[3].points[0] += "修复错误。";
  await runReview(opts);
  expect(sizes.splice(0)).toHaveLength(2);
  opts.data.text.entries.reverse().forEach((e, i) => (e.entry = i));
  const moved = await runReview(opts);
  expect(sizes.splice(0)).toHaveLength(1);
  expect(moved.findings).toHaveLength(7);
  for (const r of moved.findings.flatMap((f) => f.refs))
    expect(r.quote).toBe(opts.data.text.entries[r.entry].points[r.point]);
  opts.data.text.roles = ["前端开发"];
  await runReview(opts);
  // 岗位变化需要重评三个项目批次和岗位匹配。
  expect(sizes).toHaveLength(4);
});
it("一条假引文使判定待补，重试只发受影响的经历", async () => {
  const { opts, corrupt, sizes } = fixture();
  corrupt(1);
  const first = await runReview(opts);
  expect(first.rows.filter((r) => r.state === "unknown")).toHaveLength(1);
  expect(first.tasks.find((t) => t.id === "B:0")?.state).toBe("部分完成");
  sizes.length = 0;
  corrupt(-1);
  const retried = await runReview(opts);
  expect(
    retried.tasks.every((t) => t.state === "完成" || t.state === "复用"),
  ).toBe(true);
  expect(sizes).toHaveLength(1);
  expect(retried.tasks.find((t) => t.id === "B:0")?.reuse).toBe(2);
});
it("批次限流保留其他经历，缺失判定不能算通过", async () => {
  const { opts } = fixture();
  const r = await runReview({
    ...opts,
    request: async (...args) => {
      if (
        String(args[2]).includes("分组0") &&
        String(args[2]).includes("batchReview")
      )
        throw new ProviderError(429);
      return opts.request(...args);
    },
  });
  expect(r.tasks.find((t) => t.id === "B:0")?.reason).toContain("请求受限");
  expect(r.rows.filter((row) => row.state === "unknown")).toHaveLength(12);
  expect(r.rows.filter((row) => row.state === "pass")).toHaveLength(23);
});

it("仅漏审正文时保留分数，重试校验该段，不把遗漏当成没有问题", async () => {
  const { opts } = fixture();
  const partial = await runReview({
    ...opts,
    request: async (...args) => {
      const response = await opts.request(...args);
      if (String(args[2]).includes("batchReview"))
        response.reviews[0].checked = [];
      return response;
    },
  });
  const missing = partial.tasks.filter((t) => t.state === "部分完成");
  expect(missing).toHaveLength(3);
  expect(missing.every((t) => t.notesOnly)).toBe(true);
  const fixed = await runReview(opts);
  expect(
    fixed.tasks.every((t) => t.state === "复用" || t.state === "完成"),
  ).toBe(true);
});
it("不同风格不重算证据；不同服务不可共享判断", async () => {
  const { opts, sizes } = fixture();
  await runReview(opts);
  sizes.length = 0;
  await runReview({
    ...opts,
    data: { ...opts.data, text: { ...opts.data.text, tone: "mean" } },
  });
  expect(sizes).toHaveLength(0);
  opts.models.text.baseUrl = "https://other.invalid";
  await runReview(opts);
  expect(sizes).toHaveLength(4);
});
it("跨段复核只合并同一证据同一问题", async () => {
  const { mergeFindings } = await import("./workflow");
  const item = {
    title: "缺少基线",
    dimension: "成果说服力",
    body: "请补充对照基线",
    refs: [{ entry: 0, point: 0, quote: "耗时降低" }],
  };
  const second = { ...item, refs: [{ ...item.refs[0], point: 1 }] };
  expect(mergeFindings([item, { ...item, title: "比较基准" }, second])).toEqual(
    [item, second],
  );
});

it("自动补审只发送有误经历，保留其他维度已经通过的判定", async () => {
  const { opts, corrupt } = fixture();
  corrupt(1);
  const result = await runReview({ ...opts, retryTransient: true, request: async (...args) => {
    const packet = JSON.parse(String(args[2]));
    const repair = packet.batchReview && packet.entries.length === 1 &&
      packet.entries[0].points[0].includes("分组1");
    if (repair) corrupt(-1);
    const raw = await opts.request(...args);
    if (repair) raw.reviews[0].M1 = { ...raw.reviews[0].M1, state: "fail" };
    return raw;
  }});
  expect(result.tasks.find(t => t.id === "B:0")).toMatchObject({state:"完成", attempts:2, tokens:24, usage:[{attempt:1,total:12},{attempt:2,total:12}]});
  const baseline = await runReview(fixture().opts);
  expect(result.rows).toEqual(baseline.rows);
  expect(result.findings).toHaveLength(7);
});

it("自动补审仍失败时保留未知状态，阻止总分且最多重试两次", async () => {
  const { opts, corrupt, sizes } = fixture();
  corrupt(1);
  const result = await runReview({...opts, retryTransient:true});
  expect(sizes).toHaveLength(7);
  expect(result.tasks.find(t=>t.id==="M5")?.attempts).toBe(2);
  expect(result.tasks.find(t=>t.id==="B:0")?.checks).toContain("3:1:M6:quote");
  expect(result.rows.filter(r => r.state === "unknown")).toHaveLength(1);
  expect(result.tasks.filter(blocksScore).map(t => t.id)).toEqual(["B:0"]);
});

it("岗位补审只收缺项，不覆盖已采信的等级和明确缺失项",async()=>{
  const {opts}=fixture();
  let calls=0;
  const result=await runReview({...opts,retryTransient:true,request:async(...args)=>{
    const packet=JSON.parse(String(args[2]));
    const raw=await opts.request(...args);
    if(packet.batchReview) return raw;
    const role="后端开发";
    const match={role,entry:0,point:0,quote:"负责实现订单查询接口"};
    calls++;
    return {...raw, absent:[{role,name:"可靠性"}],matches:[{...match,skills:calls===1?{"服务开发":4}:{"服务开发":1,"数据存储":3,"可靠性":5}}]};
  }});
  expect(calls).toBe(2);
  const rows=result.rows.flatMap(r=>r.matches??[]);
  expect(rows.map(r=>[r.name,r.grade])).toEqual([["服务开发",4],["数据存储",3]]);
  expect(result.tasks.find(t=>t.id==="M5")?.checks).toContain("2:alignment:recovered:1");
});

it("岗位补审重新映射原经历和引用，失败的批注不阻断评分", async () => {
  const {opts} = fixture();
  const result = await runReview({...opts, retryTransient:true, request:async (...args) => {
    const packet = JSON.parse(String(args[2]));
    const raw = await opts.request(...args);
    if (packet.batchReview) raw.reviews[0].checked = [];
    else if (packet.entries.length > 1) raw.reviews.splice(4,1);
    return raw;
  }});
  expect(result.tasks.some(t => t.notesOnly)).toBe(true);
  expect(fallbackNotice(fallbackReviews(result.tasks))).toContain("部分经历审阅未完成");
  expect(result.tasks.some(blocksScore)).toBe(false);
  expect(result.rows.find(r => r.id==="M5" && r.entry===4)?.comments?.[0].refs[0])
    .toMatchObject({source:4,exact:opts.data.text.entries[4].points[0]});
});

it("区分缓存读取和输出，不把未返回的用量当成零",async()=>{
  const {parseUsage}=await import("./judge");
  expect(parseUsage({prompt_tokens:100,completion_tokens:30,prompt_cache_hit_tokens:80})).toEqual({input:100,output:30,total:130,cached:80});
  expect(parseUsage({total_tokens:70,prompt_tokens_details:{cached_tokens:0}})).toMatchObject({total:70,cached:0});
  expect(parseUsage({total_tokens:20})?.cached).toBeUndefined();
  expect(parseUsage(undefined)).toBeUndefined();
});

it("视觉单独复查只重发引文不匹配的页，恢复 PDF 空格并回填原页码",async()=>{
 const base=setup();
 const sheets=["后端 开发","前端 开发"].map((text,index)=>({image:"image"+index,width:100,height:100,regions:[{text,kind:"body",x:0,y:0,w:1,h:1,page:index+1,id:"r"+index}]}));
 const pages=sheets.map((s,index)=>({index,pageNumber:index+1,width:100,height:100,fill:100,lines:s.regions.map((r,point)=>({point,kind:r.kind,text:r.text,box:[0,0,1,1]}))}));
 let calls=0;
 const response=await runReview({...base,visual:true,visionOnly:true,sheets,retryTransient:true,data:{...base.data,visual:{...base.data.visual,pages}},
 async request(_,__,payload){
   calls++;
   expect(Array.isArray(payload)).toBe(true);
   if(calls===2){expect(JSON.stringify(payload)).not.toContain("image0");expect(JSON.stringify(payload)).toContain("image1")}
   return {reviews:(calls===1?["后端开发","伪造引文"]:["前端开发"]).map((quote,index)=>({index,state:"pass",quote,note:"标题层次清楚，建议保留。"}))};
 }});
 expect(calls).toBe(2);
 expect(response.tasks).toHaveLength(1);
 expect(response.tasks[0]).toMatchObject({id:"M3",state:"完成",attempts:2,visualCheck:{firstMissing:[2],missing:[],issue:"citation"}});
 expect(response.rows.map(r=>r.quote)).toEqual(["后端 开发","前端 开发"]);
 expect(response.rows[1].comments?.[0].refs[0]).toMatchObject({id:"r1",source:1});
});

it("视觉缓存跨岗位复用，页面变化才需要重新审阅",async()=>{
 const base=setup();
 let calls=0;
 const sheets=[{image:"page",width:100,height:100,regions:[{text:"项目经历",kind:"section",x:0,y:0,w:1,h:.1,page:0,id:"r"}]}];
 const pages=[{index:0,pageNumber:1,width:100,height:100,fill:10,lines:[{point:0,kind:"section",text:"项目经历",box:[0,0,1,.1]}]}];
 const run=(role:string)=>runReview({...base,sheets,visual:true,visionOnly:true,data:{text:{...base.data.text,roles:[role]},visual:{...base.data.visual,pages}},
 async request(_,__,payload){
   calls++;
   expect(JSON.stringify(payload)).not.toContain(role);
   return {reviews:[{index:0,state:"pass",quote:"项目经历",note:"层次分明，保留当前分区。"}]};
 }});
 for(const role of ["后端开发","前端开发","Agent 开发","AI Infra","推荐算法","测试开发","大模型算法"])await run(role);
 expect(calls).toBe(1);
 sheets[0].image="updated";
 await run("测试开发");
 expect(calls).toBe(2);
});

it("只补审失败页并回填完整视觉缓存，接下来的复评可以直接复用",async()=>{
 const {retryVisual}=await import("./workflow");
 const {beginEvaluation}=await import("./scoring/evaluate");
 const {summarizeUsage}=await import("./pipeline/usage");
 const base=setup();
 const sheets=["项目经历","实习经历"].map((text,i)=>({image:"page"+i,width:100,height:100,regions:[{text,kind:"section",x:0,y:0,w:1,h:.1,page:i,id:"r"+i}]}));
 const pages=sheets.map((s,index)=>({index,pageNumber:index+1,width:100,height:100,fill:10,lines:[{point:0,kind:"section",text:s.regions[0].text,box:[0,0,1,.1]}]}));
 let calls=0;
 const options={...base,sheets,visual:true,visionOnly:true,data:{...base.data,visual:{...base.data.visual,pages}},
 async request(_:unknown,__:unknown,payload:unknown){
   const request=JSON.parse((payload as {text:string}[])[0].text);
   calls++;
   if(calls===2)expect(request.pages.map((p:{pageNumber:number})=>p.pageNumber)).toEqual([2]);
   return {reviews:(calls===1?["项目经历","错误引文"]:["实习经历"]).map((quote,index)=>({index,state:"pass",quote,note:"标题清晰，保持一致。"}))};
 }};
 const before=await runReview(options);
 const {assess}=beginEvaluation({facts:{contact:true,entries:[],skills:"",layout:[],bodyPt:10,boldRatio:5,lineRatio:1.5,stable:true,placeholders:0,dateErrors:0},target:{roles:["后端开发"],needs:[],stage:"日常实习"},planning:{},sheets});
 const result=await retryVisual({...before,assess,assessment:assess(),synthesis:undefined,currentTasks:before.tasks,
  timings:{...summarizeUsage(before.tasks),reviewMs:0,scoringMs:0,totalMs:0,synthesisMs:0}},options);
 expect(result.rows.map(r=>r.page)).toEqual([1,2]);
 expect(result.rows[1].comments?.[0].refs[0].source).toBe(1);
 expect((await runReview(options)).tasks[0].state).toBe("复用");
 expect(calls).toBe(2);
});

it("末次补审仅返回缺项即可恢复，日志不留模型内容", async()=>{
  const {opts,corrupt}=fixture();
  corrupt(1);
  const result=await runReview({...opts,retryTransient:true,request:async (...args)=>{
    if (!args[1].includes("仅返回 reviews")) return opts.request(...args);
    expect(args[1]).toContain("M6:quote");
    corrupt(-1);
    const raw=await opts.request(...args);
    const {entry,M6}=raw.reviews[0];
    return {reviews:[{entry,M6}]};
  }});
  const batch=result.tasks.find(t=>t.id==="B:0")!;
  expect(batch).toMatchObject({state:"完成",attempts:3,checks:["1:1:M6:quote","2:1:M6:quote"]});
  const {diagnostic,safeLog}=await import("./diagnostics");
  const log=diagnostic([batch],"PDF","结束",10);
  log.tasks[0].checks!.push("1:1:M6:quote 私人信息");
  expect(safeLog(log)?.tasks[0].checks).toEqual(batch.checks);
});
it("缺失下标只从段内唯一原文恢复，错误下标仍拒绝",async()=>{
  const {opts}=fixture();
  const result=await runReview({...opts,request:async(...args)=>{
    const raw=await opts.request(...args);
    if(JSON.parse(String(args[2])).batchReview) {
      const r=raw.reviews[0];
      r.M1={...r.M1,point:undefined};
      r.M2={...r.M2,point:9};
    }
    return raw;
  }});
  expect(result.tasks.find(t=>t.id==="B:0")?.checks).toEqual(["1:0:M1:recovered","1:0:M2:point"]);
});

it.each([false,true])("批审 JSON 损坏沿用请求上限，自动重试 %s",async enabled=>{
  const {opts}=fixture();
  let calls=0;
  const result=await runReview({...opts,retryTransient:enabled,request:async(...args)=>{
    const packet=JSON.parse(String(args[2]));
    if(packet.batchReview && packet.entries[0].points[0].includes("分组0")){
      calls++;
      if(calls===2) expect(args[1]).not.toContain("精简补审");
      if(calls<3) throw new SyntaxError("private");
      expect(args[1]).toContain("精简补审");
      expect(args[1]).toContain("上次 JSON");
    }
    return opts.request(...args);
  }});
  const task=result.tasks.find(t=>t.id==="B:0")!;
  expect(calls).toBe(enabled?3:1);
  expect(task.state).toBe(enabled?"完成":"失败");
  expect(task.checks).toEqual(enabled?["1:json","2:json"]:["1:json"]);
});
it("补审 JSON 损坏不重复发送通过的经历",async()=>{
  const {opts,corrupt}=fixture();
  corrupt(1);
  let calls=0;
  const result=await runReview({...opts,retryTransient:true,request:async(...args)=>{
    const p=JSON.parse(String(args[2]));
    if(p.batchReview && p.entries.length===1 && p.entries[0].points[0].includes("分组1")){
      if(++calls===1) throw new SyntaxError();
      corrupt(-1);
    }
    return opts.request(...args);
  }});
  expect(result.tasks.find(t=>t.id==="B:0")).toMatchObject({state:"完成",attempts:3});
  expect(calls).toBe(2);
});

it("只在唯一项目时接回错位 project，多段绝不猜测归属",async()=>{
  const {opts}=fixture();
  const result=await runReview({...opts,request:async(...args)=>{
    const raw=await opts.request(...args);
    const data=JSON.parse(String(args[2]));
    if(!data.batchReview) return raw;
    return {...raw,project:{levels:[2,2,1,2,0,0],method:[0,"负责实现订单查询接口"]}};
  }});
  const withProject=result.rows.filter(r=>r.project);
  expect(withProject.map(r=>r.entry)).toEqual([6]);
  expect(result.tasks.find(t=>t.id==="B:0")?.checks).toContain("1:0:entry:project");
});
it("JSON 诊断只记录类型和位置，补审不回传错误正文",async()=>{
  const {parseBatchReply}=await import("./ai/gateway");
  const {diagnostic,safeLog}=await import("./diagnostics");
  const {opts}=fixture();
  const invalid='{"reviews":[{"entry":0,"private":"测试隐私"}';
  let repaired=false;
  const result=await runReview({...opts,retryTransient:true,request:async(...args)=>{
    const p=JSON.parse(String(args[2]));
    if(p.batchReview && p.entries[0].points[0].includes("分组0")){
      if(!repaired){ repaired=true; return parseBatchReply(invalid); }
      expect(args[1]).toContain("完整闭合");
      expect(args[1]).not.toContain("测试隐私");
    }
    return opts.request(...args);
  }});
  const batch=result.tasks.find(t=>t.id==="B:0")!;
  expect(batch.state).toBe("完成");
  const log=diagnostic([batch],"编辑器","结束",10);
  log.tasks[0].checks!.push("1:json:syntax:测试隐私");
  expect(safeLog(log)?.tasks[0].checks).toEqual(["1:json:truncated:"+invalid.length]);
});

it("整组方向漏评补一次，明确无证据可复用，漏评不能伪装成缺失",async()=>{
  const {opts}=fixture();
  let calls=0;
  const request:typeof opts.request=async(...args)=>{
    const packet=JSON.parse(String(args[2]));
    const raw=await opts.request(...args);
    if (!packet.roleCriteria || packet.batchReview) return raw;
    calls++;
    return calls===1 ? raw : {...raw,absent:packet.roleCriteria.flatMap(({role,core}:{role:string;core:string[]})=>core.map(name=>({role,name})))};
  };
  const result=await runReview({...opts,retryTransient:true,request});
  expect(calls).toBe(2);
  const gaps=result.rows.flatMap(row=>row.alignmentGaps??[]);
  expect(gaps.length).toBeGreaterThan(0);
  expect(gaps.every(g=>g.absent)).toBe(true);
  await runReview({...opts,retryTransient:true,request});
  expect(calls).toBe(2);
});

it("补审返回空列表时保留原来已核验的批注", async () => {
  const { opts } = fixture();
  const seen = new Set<string>();
  const result = await runReview({...opts,retryTransient:true,request:async (...args)=>{
    const raw = await opts.request(...args);
    if (JSON.parse(String(args[2])).batchReview) {
      for (const item of raw.reviews) {
        const quote = item.M1.quote;
        if (seen.has(quote)) item.findings = [];
        else item.checked = [];
        seen.add(quote);
      }
    }
    return raw;
  }});
  expect(result.findings).toHaveLength(7);
  expect(result.tasks.reduce((n,t)=>n+(t.findingsCount?.retained??0),0)).toBe(7);
});

it("独立审稿在评分返回前启动，评分与原稿引用分开校验",async()=>{
  const {opts}=fixture();
  let started=false;
  let release!:()=>void;
  const proof=new Promise<void>(resolve=>{release=resolve});
  const result=await runReview({...opts,independentProof:true,request:async(...args)=>{
    const packet=JSON.parse(String(args[2]));
    if(packet.pointReview){
      started=true;
      release();
      return {checked:[0],findings:[]};
    }
    if(packet.batchReview) {
      await proof;
      const raw=await opts.request(...args);
      return {...raw,reviews:raw.reviews.map((item:object)=>({...item,project:null}))};
    }
    return opts.request(...args);
  }});
  expect(started).toBe(true);
  expect(result.findings).toEqual([]);
  expect(result.tasks.filter(t=>t.id.startsWith("P:"))).toHaveLength(7);
  expect(result.tasks.every(t=>t.state==="完成")).toBe(true);
});

it.each([true,false])("项目单独修复，不能用缺字段覆盖已核验维度或冒充无依据 %s",async success=>{
  const {opts}=fixture();
  let calls=0;
  const result=await runReview({...opts,independentProof:true,retryTransient:true,request:async(...args)=>{
    const x=JSON.parse(String(args[2]));
    if(x.pointReview) return {checked:[0],findings:[]};
    const raw=await opts.request(...args);
    if(!x.batchReview) return raw;
    if(!x.entries[0].points[0].includes("分组0"))
      return {...raw,reviews:raw.reviews.map((r:object)=>({...r,project:null}))};
    calls++;
    if(calls===1) return {...raw,reviews:raw.reviews.map((r:object,i:number)=>({...r,project:i?null:{sameTask:true,scores:[65,65,30,65,0,0],method:0}}))};
    expect(x.entries).toHaveLength(1);
    expect(args[1]).toContain('"need":["project"]');
    return {reviews:[{entry:0,...(calls===3 && success && {project:{overall:65,sameTask:true,scores:[65,65,30,65,0,0],method:{point:0,quote:"负责实现订单查询接口"}}})}]};
  }});
  expect(calls).toBe(3);
  const batch=result.tasks.find(t=>t.id==="B:0")!;
  expect(blocksScore(batch)).toBe(!success);
  expect(result.rows.filter(r=>r.entry===0 && r.project)).toHaveLength(success?1:0);
  expect(result.rows.filter(r=>r.entry===0 && r.state==="unknown")).toHaveLength(0);
});
