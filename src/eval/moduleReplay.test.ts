// @vitest-environment node
import { describe, it, expect, vi } from "vitest";
import cases from "../../scripts/review-cases.json";
import { replayModules } from "../../scripts/module-replay";
import { asserted, substantiated, unsafeAdvice } from "./claims";
import { prepare } from "./judge";
import { readEdits, synthesize } from "./synthesis";
import { verifiedFindings } from "./proofIssues";
import type { Task } from "./scheduler";
import { pipeline } from "./registry";
const wrong: Record<string, string> = {
  agent: "写成该方案在独立测试集上也取得同等效果。",
  backend: "将退款回放结果写为线上实测效果。",
  frontend: "改为所有机型加载均加快。",
  infra: "改为吞吐上升且尾延迟下降。",
  ranking: "建议写为线上实际点击率提升。",
  qa: "建议将故障复现写成本人独立修复。",
  llm: "将计划比较标注为进行中。",
};
const target = { stage: "日常实习" as const, roles: ["后端开发"], needs: [] };
const facts = {
  entries: cases[1].entries,
  contact: true,
  skills: "",
  layout: [],
  placeholders: 0,
  bodyPt: null,
  lineRatio: null,
  boldRatio: null,
  dateErrors: 0,
  stable: true,
};
for (const c of cases)
  describe(c.id, () => {
    const packet = prepare(c.entries, { ...target, roles: [c.role] });
    it("evidence 限制结论范围并保留正确提醒", () => {
      const source = c.entries.flatMap((e) => e.points).join("。");
      expect(unsafeAdvice(wrong[c.id], source)).toBe(true);
      expect(unsafeAdvice("不要" + wrong[c.id], source)).toBe(false);
      if (c.id === "qa") {
        expect(asserted(c.entries[0].points[0])).not.toContain("修复任务丢失");
        expect(asserted(c.entries[0].points[0])).toContain("复现");
      }
      if (["qa", "backend"].includes(c.id))
        expect(substantiated(c.entries[0].points[1])).toBe(true);
      if (c.id === "ranking")
        expect(packet.entries[1].points[0]).toContain("Recall@10");
    });
    if (c.edits.length + c.findings.length)
      it("summary 重放留存的建议与批注", () => {
        const edits = readEdits(c.edits, packet);
        const findings = verifiedFindings(c.findings, packet);
        expect(edits.map((e) => e.action)).toEqual(
          c.edits
            .filter((e) => c.id !== "llm" || e.action.includes("基线"))
            .map((e) => e.action),
        );
        expect(findings.length).toBe(c.id === "llm" ? 1 : c.findings.length);
      });
  });
it("archive 按请求编号读取，隔离其他模块和损坏回复", () => {
  const packet = prepare(facts.entries, target);
  const prompts = [
    { index: 1, input: JSON.stringify({ ...packet, batchReview: true }) },
    {
      index: 2,
      input: JSON.stringify({
        ...packet,
        synthesis: true,
        dimensionsToReview: [],
        layout: [],
      }),
    },
    { index: 3, input: JSON.stringify({ ...packet, abilities: [] }) },
  ];
  const replies = [
    { index: 2, content: JSON.stringify({ edits: cases[1].edits }) },
    { index: 1, content: "{}" },
    { index: 3, content: "{}" },
  ];
  expect(replayModules(prompts, replies, facts, "summary")).toEqual([
    expect.objectContaining({ index: 2, edits: 1, narrative: false }),
  ]);
  expect(replayModules(prompts, replies, facts, "batch")[0]).toMatchObject({
    incomplete: 2,
  });
  expect(replayModules(prompts, replies, facts, "match")[0]).toMatchObject({
    states: [
      ["M5", "unknown"],
      ["M5", "unknown"],
    ],
  });
  expect(replayModules(prompts, [], facts, "summary")[0]).toHaveProperty(
    "error",
  );
});
it.each(["network", "413", "partial"])(
  "summary %s 中断或仅有分项时不得标为完整，也不重复计费",
  async (mode) => {
    const fetchMock = vi.fn(async () => {
      if (mode === "network") throw new TypeError();
      return Response.json(
        {
          choices: [
            { message: { content: JSON.stringify({ edits: cases[1].edits }) } },
          ],
        },
        { status: mode === "413" ? 413 : 200 },
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    const task: Task = {
      id: "synthesis",
      title: "综合解读",
      ms: 0,
      reuse: 0,
      state: "执行中",
    };
    try {
      const result = await synthesize(
        {
          baseUrl: "https://example.invalid",
          model: "deepseek-flash",
          apiKey: "",
        },
        prepare(facts.entries, target),
        pipeline.evaluate(facts, target),
        [],
        new AbortController().signal,
        task,
      );
      expect(task.state).toBe("本地补充");
      expect(fetchMock).toHaveBeenCalledTimes(1);
      if (mode === "partial") expect(result?.edits).toHaveLength(1);
      if (mode === "413") expect(task.reason).toContain("413");
    } finally {
      vi.unstubAllGlobals();
    }
  },
);

it("layout 仅用已遮盖的页面行核验视觉引用，不接受跨页错引", () => {
  const lines = ["第一页标题", "第二页标题"].map((text, index) => ({
    index,
    width: 600,
    height: 800,
    lines: [{ text, kind: "title", box: [0, 0, 1, 1] }],
  }));
  const prompts = [{ index: 0, input: [JSON.stringify({ pages: lines })] }];
  const reviews = [0, 1].map((index) => ({
    index,
    state: "partial",
    quote: "第二页标题",
    note: "核对标题层级",
  }));
  expect(
    replayModules(
      prompts,
      [{ index: 0, content: JSON.stringify({ reviews }) }],
      facts,
      "layout",
    )[0],
  ).toMatchObject({
    states: [
      ["M3", "unknown"],
      ["M3", "partial"],
    ],
  });
});

it("首页只补缺少的字段，保留首轮已通过的优势", async()=>{
  const task:Task={id:"synthesis",title:"综合解读",ms:0,reuse:0,state:"执行中"};
  const strength="你负责购票退款，按交易号去重，并在事务中校验订单状态。";
  const improvement="购票退款的回调乱序场景还缺少验证结果，读者难以判断重复退款的风险。";
  const bodies:any[]=[];
  vi.stubGlobal("fetch",async (_url:string,init:RequestInit)=>{
    bodies.push(JSON.parse(JSON.parse(String(init.body)).messages[1].content));
    const answer=bodies.length===1 ? {strength,strengthRefs:["0.0"]} :
      {strength:"不应覆盖",improvement,improvementRefs:["0.0"]};
    return Response.json({choices:[{message:{content:JSON.stringify(answer)}}]});
  });
  try {
    const result=await synthesize({baseUrl:"https://example.invalid",apiKey:"",model:"deepseek-flash"},
      prepare(facts.entries,target),pipeline.evaluate(facts,target),[],new AbortController().signal,task,
      undefined,undefined,[],undefined,undefined,undefined,undefined,undefined,[],undefined,true);
    expect(bodies[0].entries[0].points[0]).toMatch(/^0\.0 \| /);
    expect(bodies[1].issues).toEqual({improvement:"format"});
    expect(bodies[1]?.missing).toEqual(["improvement"]);
    expect(result?.value).toMatchObject({strength,improvement});
    expect(task.attempts).toBe(2);
  } finally {vi.unstubAllGlobals();}
});
