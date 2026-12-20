import { expect, it, vi } from "vitest";
import { parseBatchReply, parseReply } from "./ai/gateway";
import { atPosition, readItem, batches } from "./batchReview";
import { evidence } from "./deep";
import type { Entry, Facts, Decision } from "./engine";
import { prepare } from "./judge";
import { portfolioOf } from "./perspective";
import { entryEvidence } from "./practice";
import { projectLens, projectReview, retainedReview } from "./projectReview";
import {
  assessProject,
  projectPortfolio, projectWeights,
  projectValue,
} from "./projectQuality";
import { runReview } from "./scheduler";
import { beginEvaluation } from "./scoring/evaluate";

import { stages } from "./profiles";
const examples = [
  [
    "后端开发",
    "仓库回调偶尔重复扣库存。我在同一事务写入事件唯一键和库存流水，冲突时返回首次结果。注入提交后断连并重放 300 次，账本只有一条扣减记录。",
    "使用 Redis 锁防重，设置 5 秒过期，保证订单永不重复。",
  ],
  [
    "Agent 开发",
    "我为开票工具记录请求指纹，超时先查票据再决定补发，避免盲目重试。用 64 条未参与调试的超时轨迹回放，重复开票从 9 次降到 0 次。",
    "我接入工具调用并调试提示词，在同一批调试工单上测得 99% 成功率，证明可泛化。",
  ],
  [
    "前端开发",
    "长表格展开行后视口跳动，我用前缀高度索引和行锚点补偿滚动偏移。同一安卓机重放 40 次展开操作，最大偏移由 96px 降至 2px。",
    "我用懒加载优化首屏，优化前用低端手机蜂窝网络，优化后用桌面有线网络，LCP 从 5s 降至 1s。",
  ],
  [
    "AI Infra",
    "长请求占满显存时，我按剩余页数限制预填充批次，给解码预留页。同一张 A10、相同请求序列压测，P99 从 420ms 降至 240ms，吞吐下降 2%。",
    "我做了推理批处理，吞吐从 60 提升至 180 tokens/s，测试卡数从一张改为四张。",
  ],
  [
    "推荐算法",
    "我按曝光时间重建历史特征快照，避免召回用到未来点击。按周滚动留出，固定候选集与负样本，消融时间衰减后 NDCG@10 从 0.44 降至 0.39。",
    "我用全量点击构建用户画像后随机划分训练测试集，离线 AUC 达 0.98，证明线上收益。",
  ],
  [
    "测试开发",
    "我在支付回调测试中以账本差额替代状态码断言，注入乱序与重复消息。用相同 24 个已知缺陷回放，检出从 15 个增至 23 个，另用正常样本确认未新增误报。",
    "我搭建了接口自动化平台，失败用例重跑成功就计为首次通过，通过率 99%。",
  ],
  [
    "大模型算法",
    "我先按文档来源分组去重再切分问答集，固定底座与训练预算，对照 LoRA 和冻结基线。留出来源上准确率由 71% 提至 79%，通用题下降 1 个百分点。",
    "我将同一篇文章切成重叠窗口后随机分到训练集和验证集，微调后准确率 99%，证明泛化能力。",
  ],
];
const job = (point: string, id = "p"): Entry => ({
  group: "项目经历",
  id,
  title: "示例" + id,
  points: [point],
});
const facts = (entries: Entry[]): Facts => ({
  entries,
  skills: "",
  contact: true,
  layout: [],
  placeholders: 0,
  bodyPt: 10,
  lineRatio: 1.5,
  boldRatio: 8,
  dateErrors: 0,
  stable: true,
  education: "大学 本科 计算机科学与技术",
});
it("将混合批次末尾的项目移入有余量的项目批，不增加调用",()=>{
  const item=prepare([job("实现连接重试并验证超时")],{stage:"日常实习",roles:["后端开发"],needs:[]}).entries[0];
  expect(batches([{...item,kind:"工作实践"},item,item,item])).toEqual([[0],[1,2,3]]);
});
const target = { stage: "日常实习", roles: ["后端开发"], needs: [] };
function raw(body: string, levels = [3, 3, 3, 3, 3, 2]) {
  const [method, test] = body.split("。");
  return { levels, method: [0, method], test: [0, test], impact: [0, test] };
}
function batch(e: Entry, project: unknown) {
  const packet = prepare([e], target);
  const r = {
    point: 0,
    quote: e.points[0].slice(0, 12),
    state: "pass",
    note: "原文明确说明做法",
  };
  return readItem(evidence(packet, [], facts([e])), packet.entries[0], {
    project,
    M1: r,
    M2: r,
    M4: r,
    M6: r,
    checked: [0],
    findings: [],
  });
}
const report = (entries: Entry[], rows: Decision[] = [], role = "后端开发") =>
  beginEvaluation({
    facts: facts(entries),
    target: { ...target, roles: [role] },
    planning: {},
  }).assess(rows, [], true).score.groups[1];

it("同一引文能证明可用功能时，不因验证不足连带清零",()=>{
  const e=job("设计并实现订单回溯工具，支持按流水号还原订单状态。");
  const usage=[0,"支持按流水号还原订单状态"];
  const rows=batch(e,{levels:[2,2,2,2,1,1],method:[0,"设计并实现订单回溯工具"],test:usage,impact:usage}).rows;
  const trace=beginEvaluation({facts:facts([e]),target,planning:{}}).assess(rows,[],true).score.qualityTrace;
  expect(trace.projects[0][12]).toBe(1);
});

it("技术深度随模型判断变化，无法核对的引文不生效",()=>{
  const point="负责设计离线编辑的合并协议，采用操作日志处理并发冲突。";
  const e={...job(point),group:"实习经历",title:"示例科技 | 研发实习生"};
  const packet=prepare([e],target);
  function trace(designDepth:number,quote="设计离线编辑的合并协议"){
    const rows=readItem(evidence(packet,[],facts([e])),packet.entries[0],{
      M6:{point:0,quote,state:"pass",responsibility:2,designDepth,note:"承担合并协议设计"}
    }).rows;
    return beginEvaluation({facts:facts([e]),target,planning:{}}).assess(rows,[],true).score.qualityTrace.scoring[1];
  }
  expect(trace(12).slice(6)).toEqual([12,0,0,1]);
  expect(trace(7)[6]).toBe(7);
  expect(trace(16)[9]).toBe(0);
  expect(trace(12,"未出现的语句")[9]).toBe(0);
});
it("核验后的模块职责参与评分，无效引文回退到原有判断",()=>{
  const point="负责开发订单服务，设计去重协议并实现幂等校验，重放请求验证无重复订单。";
  const e={...job(point),group:"实习经历",title:"示例科技 | 后端开发实习生"};
  const packet=prepare([e],target);
  function score(quote:string,state="pass") {
    const rows=readItem(evidence(packet,[],facts([e])),packet.entries[0],{
      M6:{point:0,quote,state,responsibility:2,note:"负责订单模块中的幂等校验"}
    }).rows;
    return beginEvaluation({facts:facts([e]),target,planning:{}}).assess(rows,[],true).score.qualityTrace.work[0];
  }
  expect(score("设计去重协议并实现幂等校验").slice(1,4)).toEqual([2,1,13]);
  expect(score("设计去重协议并实现幂等校验","partial").slice(1,5)).toEqual([2,1,13,13]);
  expect(score("不存在的工作").slice(1,4)).toEqual([4,1,15]);
});
it.each(examples)("%s 同项目独立模块整项比较，验证不可串用",(_,point)=>{
  const first="我实现账号筛选列表";
  const e={...job(first),points:[first,point]};
  const [method,test]=point.split("。");
  const alternative={...raw(point),method:[1,method],test:[1,test],impact:[1,test]};
  const input={levels:[2,1,1,2,0,0],method:[0,first],alternative};
  const v=projectReview(input,e.points)!;
  expect(v.alternative).toBeDefined();
  const grade=assessProject(e,0,[],entryEvidence(e),v)!;
  expect(grade.method).toBe(1);
  expect(grade.value).toBe(projectValue(alternative.levels));
  expect(retainedReview(v,[true,false])?.alternative).toBeUndefined();
  expect(retainedReview(v,[false,true])?.method.point).toBe(0);
  expect(projectReview({...input,test:[1,test]},e.points)?.test).toBeUndefined();
  expect(projectReview({...input,alternative:{...alternative,method:[1,"不存在的实现方案"]}},e.points)?.alternative).toBeUndefined();
});
it.each(examples)("%s 各阶段本人模块需有对应动作，不能因缺少对照抹掉实现", (role, point)=>{
  const p=job(point);
  const project=batch(p,{levels:[3,4,3,3,0,0],method:[0,point.slice(0,12)]}).rows;
  expect(project[0].project).toBeDefined();
  const e={...p,group:"实习经历",title:"示例科技 | 研发实习生"};
  for(const stage of Object.keys(stages)){
    const t={...target,roles:[role],stage};
    const packet=prepare([e],t);
    const review=(quote:string)=>readItem(evidence(packet,[],facts([e])),packet.entries[0],{
      M6:{point:0,quote,state:"pass",responsibility:2,note:"本人承担具体模块实现"}
    }).rows.find(c=>c.id==="M6");
    expect(review(point.slice(0,12))?.responsibility).toBe(2);
    expect(review("虚构未出现的个人贡献")?.responsibility).toBeUndefined();
    const score=beginEvaluation({facts:facts([p]),target:t,planning:{}}).assess(project,[],true).score;
    expect(score.qualityTrace.projects[0][8]).toBe(4);
  }
});

it.each(examples)(
  "%s 有引文的等级可升可降，不凭栏目、主方向、语气加分",
  (role, point) => {
    const e = job(point);
    const strong = batch(e, raw(point)).rows;
    const weak = batch(e, raw(point, [1, 1, 1, 1, 1, 0])).rows;
    expect(strong[0].project).toBeDefined();
    const scored = report([e], strong, role);
    expect(scored.score).toBe(projectValue([3, 3, 3, 3, 3, 2]));
    expect(scored.score).toBeGreaterThan(report([e], weak, role).score!);
    expect(
      report(
        [{ ...e, group: "开源经历", title: "示例 | 开源贡献" }],
        strong,
        "前端开发",
      ).score,
    ).toBe(scored.score);
    expect(report([e, e], strong).score).toBe(scored.score);
    expect(report([e]).score).toBe(
      report([{ ...e, title: "示例｜个人开源" }]).score,
    );
    expect(report([e]).score).toBe(report([job("为降低开销，" + point)]).score);
    expect(scored.lines[0].parts?.map((p) => p.max)).toEqual([
      2, 6, 3, 3, 4, 2,
    ]);
  },
);
it.each(examples)("%s 原文、角色和失效引用隔离", (role, point, weak) => {
  const a = job(point),
    b = job(weak, "b");
  const item = batch(a, raw(point));
  const moved = atPosition(item, 1);
  expect(report([b, a], moved.rows, role).lines[0].entry).toBe(1);
  expect(report([b], item.rows, role).score).toBe(report([b], [], role).score);
  expect(batch(b, raw(point)).rows[0].project).toBeUndefined();
  expect(
    batch({ ...a, group: "实习经历" }, raw(point)).rows[0].project,
  ).toBeUndefined();
});
it("无效或含糊的枚举和引文不进计分，缺可选项不引发重试", () => {
  const text = examples[0][1],
    input = raw(text);
  for (const change of [
    { levels: [5] },
    { levels: [5, 5, 5, 5, 5, 6] },
    { method: [1, text] },
    { method: [0, "[隐藏]"] },
    { method: "实现架构" },
  ])
    expect(projectReview({ ...input, ...change }, [text])).toBeUndefined();
  expect(
    projectReview({ ...input, method: input.method[1] }, [text, text]),
  ).toBeUndefined();
  expect(projectReview({ ...input, method: input.method[1] }, [text])).toEqual(
    projectReview(input, [text]),
  );
  expect(
    projectReview({ ...input, method: [0, "库存流水"] }, [
      "技术栈：库存流水",
      text,
    ]),
  ).toBeUndefined();
});
it("单条验证不能冒充另一任务的测试，采纳、Star、上线不能证明技术深度", () => {
  const method = "我设计订单去重流程",
    test = "压测后没有重复扣减";
  const run = (suffix: string, quote: string) => {
    const e = job(method + "。" + suffix);
    const rows = batch(e, {
      levels: [5, 5, 5, 5, 5, 5],
      method: [0, method],
      test: [0, quote],
      impact: [0, quote],
    }).rows;
    return assessProject(e, 0, rows, entryEvidence(e), rows[0].project)!;
  };
  for (const [suffix, q] of [
    ["另一个模块" + test, test],
    ["仅在本地部署", "仅在本地部署"],
    ["PR #23 已合并", "PR #23 已合并"],
    ["仓库 800 Stars", "仓库 800 Stars"],
  ]) {
    const g = run(suffix, q);
    expect(g.value, suffix).toBeLessThan(100);
    expect(g.levels[4]).toBe(0);
  }
  expect(run(test, test).value).toBeLessThan(150);
  expect(projectValue([5, 5, 5, 5, 5, 5])).toBe(150);
});
it("只在两段均有独立验证且关联通过核验时，给予有界互补收益", () => {
  const entries = [job(examples[0][1]), job(examples[1][1], "2")];
  const grades = entries.map(
    (e, i) =>
      assessProject(
        e,
        i,
        [],
        entryEvidence(e),
        batch(e, raw(e.points[0])).rows[0].project,
      )!,
  );
  const [a, b] = entries.map((e, entry) => ({
    entry,
    point: 0,
    quote: e.points[0].slice(0, 12),
  }));
  const links = portfolioOf(
    {
      lead: a,
      projects: [
        [a, b],
        [a, a],
        [b, { ...a, quote: "编造的引文" }],
      ],
    },
    prepare(entries, target),
  );
  expect(links?.projects).toEqual([[a, b]]);
  const single = projectPortfolio(grades, []).score;
  const combined = projectPortfolio(grades, [
    [0, 1],
    [1, 0],
  ]);
  expect(combined.score).toBeGreaterThan(single);
  expect(combined.score).toBeLessThanOrEqual(single + 4);
  expect(projectPortfolio(grades.slice().reverse(), [[1, 0]]).score).toBe(
    combined.score,
  );
  expect(
    projectPortfolio([grades[0], { ...grades[1], evaluated: false }], [[0, 1]])
      .score,
  ).toBe(single);
  const low = { ...grades[1], value: 17, levels: [1, 1, 0, 1, 0, 0] };
  expect(
    projectPortfolio([grades[0], low], []).projectAfter(1, "validation"),
  ).toBe(single);
});
it("批审只还原对象之间多出的单个闭括号，保留引文原样", () => {
  const a = { entry: 0, quote: '代码示例 }}, {"entry":1}' },
    b = { entry: 1 };
  const raw =
    '{"reviews":[' + JSON.stringify(a) + "}," + JSON.stringify(b) + "]}";
  expect(() => parseReply(raw)).toThrow();
  expect(parseBatchReply(raw)).toEqual({ reviews: [a, b] });
  expect(() => parseBatchReply(raw + "garbage")).toThrow();
  expect(() => parseBatchReply(raw.slice(0, -4))).toThrow();
});

it("只移除重复任务，保留其余引文和对应的模型判定", () => {
  const v = {
    levels: [3, 3, 2, 2, 3, 2],
    method: { point: 1, quote: "实现新增记录" },
    test: { point: 2, quote: "验证结果一致" },
  };
  expect(retainedReview(v, [false, true, true])).toMatchObject({
    method: { point: 0 },
    test: { point: 1 },
  });
  expect(retainedReview(v, [true, false, true])).toBeUndefined();
  expect(retainedReview(v, [true, true, false])).toBeUndefined();
});

it("纯项目批审复用已有请求，换序缓存重定位，混合批审保留推理", async () => {
  const models = {
    baseUrl: "https://api.deepseek.com/v1",
    apiKey: "",
    model: "deepseek-flash",
  };
  const entries = [job(examples[0][1]), job(examples[1][1], "b")];
  const modes: string[] = [];
  const cache = new Map();
  async function check(es: Entry[]) {
    return runReview({
      data: evidence(prepare(es, target), [], facts(es)),
      models: { text: models, vision: models },
      cache,
      combined: true,
      jd: "",
      sheets: [],
      visual: false,
      timeout: 5000,
      signal: new AbortController().signal,
      progress: () => {},
    });
  }
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    const req = JSON.parse(String(init.body));
    const x = JSON.parse(req.messages[1].content);
    if (x.batchReview) {
      if (!modes.length) expect(req.messages[0].content).not.toContain("workEvidence");
      modes.push(req.thinking.type==="disabled" ? "off" : req.reasoning_effort);
    }
    const reviews = (x.entries ?? []).map(
      (e: { points: string[] }, entry: number) => {
        const r = {
          point: 0,
          state: "pass",
          quote: e.points[0].slice(0, 12),
          note: "说明实现细节",
        };
        return x.batchReview
          ? {
              entry,
              checked: [0],
              findings: [],
              M1: r,
              M2: r,
              M4: r,
              M6: r,
              project: raw(e.points[0]),
            }
          : {
              index: entry,
              state: r.state,
              comments: [
                { note: r.note, refs: [{ point: 0, quote: r.quote }] },
              ],
            };
      },
    );
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: JSON.stringify({ reviews }) } }],
      }),
    );
  });
  try {
    const first = await check(entries);
    expect(first.rows.filter((row) => row.project)).toHaveLength(2);
    const swapped = await check(entries.slice().reverse());
    expect(
      swapped.rows.find((row) => row.entry === 0 && row.project)?.project
        ?.method.quote,
    ).toContain("开票");
    expect(modes).toEqual(["off"]);
    const mixed = await check([
      entries[0],
      { ...entries[1], group: "实习经历" },
    ]);
    expect(modes).toEqual(["off", "high"]);
    expect(mixed.rows.filter((row) => row.project)).toHaveLength(1);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("独立项目不改变两段对口大厂交付的画像和勋章", () => {
  const jobs = [
    {
      id: "j",
      title: "腾讯 | 后端开发实习生",
      group: "实习",
      points: [
        "独立负责设计订单服务接口，通过 Redis SETNX 实现请求幂等，使用消息队列重试失败任务。上线后在相同流量下，重复订单率从 2% 降至 0.1%。",
      ],
    },
    {
      id: "k",
      title: "字节跳动 | 后端开发实习生",
      group: "实习",
      points: [
        "独立负责设计缓存同步服务接口，通过版本校验实现乱序事件去重。上线后在相同流量下，缓存错误率从 4% 降至 0.3%。",
      ],
    },
  ];
  const run = (entries: Entry[]) =>
    beginEvaluation({ facts: facts(entries), target, planning: {} }).assess()
      .score;
  const first = run(jobs),
    next = run([...jobs, job(examples[1][1])]);
  expect(first.portrait?.label).toBe("大厂实战派");
  expect(next.portrait?.label).toBe(first.portrait?.label);
  expect(next.groups[0].score).toBe(first.groups[0].score);
  expect(first.extra?.lines.some((x) => x.symbol === "work")).toBe(true);
  expect(next.extra?.earned).toBe(first.extra?.earned);
});

it("末条多一个闭括号时仅修复结构，拒绝截断、多对象及二次损坏",()=>{
  const row={entry:0,quote:'内容含 }]} 和 "引号"'};
  const raw='{"reviews":['+JSON.stringify(row)+'}]}';
  expect(parseBatchReply(raw)).toEqual({reviews:[row]});
  for(const invalid of [raw+"{}",raw.slice(0,-1),raw.slice(0,-2)+"}]}"])
    expect(()=>parseBatchReply(invalid)).toThrow(SyntaxError);
});
it("项目与精简协议均提供可解析且同层的完整示例",async()=>{
  const {batchInstructions}=await import("./batchReview");
  for(const compact of [true,false]){
    const prompt=batchInstructions(true,compact);
    const parsed=JSON.parse(prompt.split("仅输出 JSON ").at(-1)!);
    expect(parsed.project).toBeUndefined();
    const [review]=parsed.reviews;
    expect(review.project.scores).toHaveLength(4);
    const points=["实现事务去重逻辑","对重复提交做幂等校验","回放请求未产生重复记录"];
    const parsedProject=projectReview(review.project,points)!;
    expect(parsedProject.scores).toEqual([70,75,60,72,0,45]);
    expect(parsedProject.impact?.point).toBe(1);
    const withTest={...review.project,test:{point:2,score:80},impact:null};
    expect(projectReview(withTest,points)?.test?.point).toBe(2);
    expect(projectReview({...withTest,test:{point:3,score:80}},points)).toBeUndefined();
    expect(review.M4.writing).toHaveLength(5);
    expect(review.M6.responsibility).toBe(2);
    expect(!!review.M1.assessment).toBe(!compact);
  }
});

it("已关联的项目引文允许跨小标题，按同一任务的独立验证与收益计分",()=>{
  const points=["仅参与早期调研，后来独立重写调度逻辑","回放验证：同流量下丢单率降到千分之一","生产观察：已合并并投入使用，每天节约两小时"];
  const entry={id:"demo",title:"调度平台",group:"项目",points};
  const raw={sameTask:true,levels:[3,4,3,4,4,3],method:[0,"独立重写调度逻辑"],test:[1,points[1]],impact:[2,points[2]]};
  const review=projectReview(raw,points)!;
  expect(assessProject(entry,0,[],entryEvidence(entry),review)?.levels).toEqual(raw.levels);
  expect(projectReview({...raw,test:null},points)).toBeUndefined();
  expect(projectReview({...raw,sameTask:false},points)).toBeUndefined();
  expect(projectReview({...raw,impact:[1,points[2]]},points)).toBeUndefined();
});

it("项目错误只返回失败字段，不保留无效引文", async()=>{
  const {projectReview}=await import("./projectReview");
  const reasons:string[]=[];
  const result=projectReview({levels:[2,2,2,2,0,0],method:[0,"不存在的引文"]},
    ["实现任务重试与恢复"],reason=>reasons.push(reason));
  expect(result).toBeUndefined();
  expect(reasons).toEqual(["method"]);
});

it("七类项目在五个阶段沿用连续分，验证缺失不改变实现分",()=>{
  for(const [,body] of examples) {
    const e=job(body);
    const method=body.split("。")[0];
    const scores=[74,81,69,78,0,46];
    const review=projectReview({scores,method,impact:method,sameTask:true},e.points)!;
    expect(review.scores).toEqual(scores);
    for(const stage of ["日常实习","暑期实习","应届校招","社招","转岗"]) {
      const scale=projectWeights(stage);
      expect(scale.reduce((a,b)=>a+b)).toBe(20);
      const g=assessProject(e,0,[],entryEvidence(e),review,stage)!;
      expect(g.value).toBe(Math.round(scores.reduce((a,b,i)=>a+b*scale[i],0)/20));
      const direct=assessProject(e,0,[],entryEvidence(e),{...review,overall:73},stage)!;
      expect(direct.value).toBe(73);
      expect(direct.checkValue).toBe(g.value);
      const portfolio=projectPortfolio([direct,{...direct,entry:1,overall:72,value:72}],[[0,1]]);
      expect(portfolio.score).toBe(73);
      expect(portfolio.projectAfter(0,"validation")).toBe(73);
      expect(g.parts[1].earned).toBeCloseTo(0.81*scale[1]);
      expect(projectPortfolio([g],[]).projectAfter(0,"validation")).toBeGreaterThan(g.value);
    }
  }
});
it("多模块引用逐条归属，拒绝越界分数、缺失验证和已移除证据",()=>{
  const points=["实现按请求指纹去重","为避免重复提交采用事务写入","断连后回放未发生重复写入"];
  const input={scores:[75,80,74,70,82,0],sameTask:true,method:points[0],support:[points[1]],test:points[2]};
  const r=projectReview(input,points)!;
  expect(r.support?.[0].point).toBe(1);
  const indexed={...input,method:0,support:[1],test:2};
  expect(projectReview(indexed,points)).toEqual(r);
  expect(projectReview({...indexed,method:3},points)).toBeUndefined();
  expect(projectReview({...indexed,test:-1},points)).toBeUndefined();
  expect(retainedReview(r,[true,false,true])).toBeUndefined();
  for (const patch of [{scores:[75,101,74,70,82,0]},{test:null},{support:["另一段的实现"]},{sameTask:false}])
    expect(projectReview({...input,...patch},points)).toBeUndefined();
});

it("整体判断直接展示，旧报告保留加权结果",()=>{
  const e=job("我实现并发请求的事务去重，避免重复提交");
  const base={sameTask:true,method:0,scores:[70,80,60,70,0,50],impact:0};
  for (const overall of [0,57,100,101,undefined]) {
    const parsed=projectReview({...base,overall},e.points)!;
    const kept=retainedReview(parsed,[true])!;
    const grade=assessProject(e,0,[],entryEvidence(e),kept,"暑期实习")!;
    expect(grade.overall).toBe(overall===101 ? undefined : overall);
    expect(grade.checkValue).toBe(60);
    expect(grade.value).toBe(grade.overall ?? 60);
  }
});
it("七方向五阶段只注入当前专业视角和阶段参照",()=>{
  const contexts=examples.flatMap(([role])=>["日常实习","暑期实习","应届校招","社招","转岗"]
    .map(stage=>projectLens(role,stage)));
  expect(new Set(contexts.map(c=>c.discipline)).size).toBe(7);
  expect(new Set(contexts.map(c=>c.expectation)).size).toBe(5);
  expect(new Set(contexts.map(c=>JSON.stringify(c))).size).toBe(35);
});
