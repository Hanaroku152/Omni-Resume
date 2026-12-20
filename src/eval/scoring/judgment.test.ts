import { reconcile } from "../reconcile";
import { adaptFacts } from "../factSlots";
import { runReview } from "../scheduler";
import { describe, it, expect, vi } from "vitest";
import { beginEvaluation } from "./evaluate";
import { reviewDocument } from "../workflow";
import { evidence } from "../deep";
import { prepare } from "../judge";
import { blocksScore, type Task } from "../pipeline/task";
import type { Decision, Facts } from "../engine";
import { mergeRequirements } from "./requirements";
import { reviewLimits } from "./judgment";

const method = "设计双缓冲区轮换写入算法",
  result = "相同负载下查询耗时从120ms降至40ms";
const facts: Facts = {
  entries: [
    {
      id: "p",
      title: "订单系统",
      group: "项目",
      points: ["为解决写入瓶颈，负责" + method + "，" + result + "。"],
    },
  ],
  education: "天津大学 软件工程 本科",
  contact: true,
  skills: "",
  layout: [],
  placeholders: 0,
  bodyPt: 10,
  lineRatio: 1.5,
  boldRatio: 12,
  dateErrors: 0,
  stable: true,
};
const target = { stage: "日常实习", roles: ["后端开发"], needs: [] };
const context = { facts, target, planning: {} };
const model = { baseUrl: "https://example.invalid", model: "mock", apiKey: "" };
const assess = beginEvaluation(context).assess;
const point = facts.entries[0].points[0];
const row = (id: string, note: string, quote = method): Decision => ({
  entry: 0,
  id,
  state: "fail",
  title: id,
  area: "",
  note,
  quote,
  comments: [{ note, refs: [{ point: 0, exact: quote }] }],
});
describe("模型举证，代码计分", () => {
  it("计划和他人工作按原文排除，保留同句内的个人交付", () => {
    const points = [
      "计划开发订单接口",
      "团队负责平台搭建",
      "团队负责整体设计，我独立实现订单服务",
    ];
    const input = { ...facts, entries: [{ ...facts.entries[0], points }] };
    const local = adaptFacts(input);
    expect(local.facts.entries[0].excluded).toEqual([0, 1]);
    expect(
      adaptFacts(input, [
        ["0.0", "planned", points[0]],
        ["0.1", "other", points[1]],
        ["0.2", "other", points[2]],
      ]).facts,
    ).toEqual(local.facts);
  });
  it("同一证据不因技术难度标签、空结果或辅助请求失败而跳分", async () => {
    const data = evidence(prepare(facts.entries, target), [], facts);
    const totals = [];
    try {
      for (const depth of ["复杂", "常规", "", "error"]) {
        vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
          const x = JSON.parse(
            JSON.parse(String(init.body)).messages[1].content,
          );
          if (x.technicalReading && depth === "error") throw Error("mock");
          const answer = x.technicalReading
            ? {
                slots: [],
                readings: depth
                  ? [
                      [
                        "0.0",
                        "参与",
                        depth,
                        "验证",
                        "对照",
                        "工程",
                        method,
                        result,
                      ],
                    ]
                  : [],
              }
            : {};
          return new Response(
            JSON.stringify({
              choices: [{ message: { content: JSON.stringify(answer) } }],
            }),
          );
        });
        const r = {
          point: 0,
          state: "pass",
          quote: method,
          note: "依据可回查",
        };
        const run = await reviewDocument(context, {
          models: { text: model, vision: model },
          data,
          visual: false,
          sheets: [],
          jd: "",
          cache: new Map(),
          signal: new AbortController().signal,
          timeout: 5000,
          progress: () => {},
          request: async (_model, _prompt, input) => {
            const body = JSON.parse(String(input));
            return body.batchReview
              ? {
                  reviews: [
                    {
                      entry: 0,
                      project: {overall:72,sameTask:true, scores:[65,85,65,65,85,65], method:[0,method], test:[0,result], impact:[0,result]},
                      M1: r,
                      M2: r,
                      M4: r,
                      M6: r,
                      checked: [0],
                      findings: [],
                    },
                  ],
                }
              : {
                  matches:[{role:"后端开发",entry:0,point:0,quote:method,skills:{"服务开发":3}}],
                  reviews: [
                    {
                      index: 0,
                      state: "pass",
                      comments: [
                        { note: r.note, refs: [{ point: 0, quote: method }] },
                      ],
                    },
                  ],
                };
          },
        });
        const { score } = run.assessment;
        if (depth === "error")
          expect(run.assessment.r.fallbacks).toContain("facts");
        expect(score.total).not.toBeNull();
        totals.push([score.groups[1].score, score.total]);
      }
      expect(new Set(totals.map((t) => JSON.stringify(t))).size).toBe(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("同一条意见只归一项，拒绝失效引文，正向评语不重复加分", () => {
    const m1 = row("M1", "没有说明方案取舍");
    const first = reviewLimits([m1], 0, [point]);
    const opinions = [
      row("M2", "缺少对照基线", result),
      row("M4", "缺少比较基准", method),
    ];
    expect(reconcile([], opinions).map((c) => c.state)).toEqual(["fail", "na"]);
    expect(opinions[1].state).toBe("fail");
    expect(first).toEqual({ design: 0.5, ownership: 1, validation: 1 });
    const m2 = {
      ...row("M2", "缺少对照测试", result),
      state: "partial" as const,
    };
    const m6 = row("M6", "个人职责不明确");
    expect(reviewLimits([m2, m6], 0, [point])).toEqual({
      design: 1,
      validation: 0.75,
      ownership: 0.5,
    });
    expect(
      reviewLimits([m1, m2, m6], 0, [point], { design: 1, validation: 1 }),
    ).toEqual({ design: 1, validation: 1, ownership: 0.5 });
    expect(reviewLimits([m1, m1, { ...m1, id: "M6" }], 0, [point])).toEqual(
      first,
    );
    expect(reviewLimits([m1], 0, ["换了内容"]).design).toBe(1);
    expect(reviewLimits([m1], 0, ["原行被删除", point]).design).toBe(1);
    expect(reviewLimits([m1], 0, [point, point]).design).toBe(1);
    expect(reviewLimits([{ ...m1, state: "pass" }], 0, [point]).design).toBe(1);
    expect(assess([m1], [], true).score.groups[1].score).toBeLessThan(
      assess().score.groups[1].score!,
    );
  });
  it("岗位补充审阅可以降级，核心任务失败仍暂缓出分", () => {
    const failed = (id: string): Task => ({
      id,
      title: id,
      state: "失败",
      ms: 1,
      reuse: 0,
    });
    const missing = { ...row("M5", "未返回"), state: "unknown" as const };
    expect(blocksScore(failed("M5"))).toBe(false);
    expect(assess([missing], [failed("M5")], true).score.total).toBe(
      assess().score.total,
    );
    expect(assess([], [failed("B:0")], true).score.total).toBeNull();
  });
  it("JD 词项尊重用户删除、必备与可选，模型补充只保留可回查的新语义", () => {
    const jd = "熟悉 Redis 和 Kafka，负责支付对账";
    const needs = [{ label: "Redis", bonus: true }];
    const answer = ["Redis", "Kafka", "支付对账", "支付对账", "编造内容"].map(
      (label) => ({ label, bonus: false }),
    );
    expect(mergeRequirements(jd, needs, answer)).toEqual([
      ...needs,
      { label: "支付对账", bonus: false, semantic: true },
    ]);
  });
  const scoreJob = (name: string, checks: Decision[] = []) =>
    beginEvaluation({
      ...context,
      target: { ...target, stage: "应届校招" },
      facts: {
        ...facts,
        education: "",
        entries: [
          {
            id: "w",
            group: "实习",
            title: name + " | 后端开发实习生",
            points: [
              "主导订单服务改造，为解决高并发下的重复写入问题，基于 Redis 实现幂等校验和分布式锁，采用 Kafka 异步消费替代同步写库，完成故障注入和回归测试后上线。在相同 1000 QPS 压测下，P99 延迟从 320ms 降至 80ms。",
            ],
          },
        ],
      },
    }).assess(checks, [], true).score;
  it("技术项限分不再触发第二次降档或改变权重、勋章", () => {
    const base = scoreJob("腾讯");
    const limit = row("M1", "没有说明技术取舍", "主导订单服务改造");
    const limited = scoreJob("腾讯", [limit]);
    expect(base.groups[0].score! - limited.groups[0].score!).toBe(Math.round(7 * 20/15));
    expect(limited.groups.map((g) => g.weight)).toEqual(
      base.groups.map((g) => g.weight),
    );
    expect(limited.extra?.earned).toBe(base.extra?.earned);
    expect(scoreJob("腾讯", [limit, limit]).total).toBe(limited.total);
  });
  it("企业档位影响工作维度与独立勋章，不影响其他维度", () => {
    const a = scoreJob("腾讯"),
      b = scoreJob("普通公司");
    expect(a.groups[0].score! - b.groups[0].score!).toBe(11);
    expect(a.groups.slice(1).map(g=>g.score)).toEqual(b.groups.slice(1).map(g=>g.score));
    expect(a.extra?.earned).toBe(2);
    expect(a.total! - b.total!).toBeGreaterThan(2);
  });
  it("方向补证需要同一段通过、真实引文和已实施动作，不能由模型直接升到满档", () => {
    const quote = "独立开发订单服务";
    const check = (
      prefix = "",
      citation = quote,
      state: Decision["state"] = "pass",
    ) => {
      const f = {
        ...facts,
        entries: [
          {
            ...facts.entries[0],
            points: [
              prefix +
                quote +
                "，基于 Kafka 实现异步投递，单机压测 100 并发，P95 延迟 60ms。",
            ],
          },
        ],
      };
      const decision = {
        ...row("M5", "方向有对应实践", citation),
        state,
        matches: [{ name: "服务开发", entry: 0, point: 0, quote: citation }],
      };
      return beginEvaluation({ ...context, facts: f })
        .assess([decision], [], true)
        .r.abilities.find((a) => a.name === "服务开发")?.level;
    };
    expect(check()).toBe(0.75);
    expect(check("计划")).toBe(0);
    expect(check("", "不存在的引文")).toBe(0);
    expect(check("", quote, "fail")).toBe(0);
  });
  it("JD 缓存复用仍按本次确认的要求审阅，语义补充不参与权重", async () => {
    const jd = "熟悉 Redis 和 Kafka，负责支付对账";
    const cache = new Map();
    const called: string[] = [];
    const seen: unknown[] = [];
    for (const needs of [[{ label: "Redis", bonus: true }], []]) {
      const t = { ...target, needs };
      const r = await runReview({
        data: evidence(prepare(facts.entries, t), [], facts),
        confirmedRequirements: true,
        models: { text: model, vision: model },
        cache,
        jd,
        visual: false,
        sheets: [],
        signal: new AbortController().signal,
        timeout: 5000,
        progress: () => {},
        request: async (_m, _p, input) => {
          const x = JSON.parse(String(input));
          if (x.jd) {
            called.push(x.jd);
            return {
              requirements: ["Redis", "Kafka", "支付对账"].map((label) => ({
                label,
                bonus: false,
              })),
            };
          }
          if (x.jobEvidence) seen.push(x.jobEvidence);
          return {
            reviews: [
              {
                index: 0,
                state: "pass",
                comments: [
                  { note: "与方向相关", refs: [{ point: 0, quote: method }] },
                ],
              },
            ],
          };
        },
      });
      expect(r.goals).toEqual([
        ...needs,
        { label: "支付对账", bonus: false, semantic: true },
      ]);
      expect(seen.at(-1)).toEqual(r.goals);
      const result = beginEvaluation({
        ...context,
        target: { ...t, needs: r.goals },
      }).assess();
      expect(
        result.r.abilities.find((a) => a.name === "支付对账")?.weight ?? 0,
      ).toBe(0);
    }
    expect(called).toHaveLength(1);
    expect(seen).toHaveLength(2);
  });
});
