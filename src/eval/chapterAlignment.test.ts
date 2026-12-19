import { describe, it, expect } from "vitest";
import { alignChapters } from "./chapterAlignment";
import { chapterContext } from "./chapterContext";
import { readVerdicts, reviewQueue } from "./proofReview";
import type { ReviewData } from "./document";
import type { Evaluation } from "./engine";
import type { Packet } from "./judge";

const roles = [
  ["后端开发", "库存服务", "Redis"],
  ["Agent 开发", "差旅助手", "故障恢复"],
  ["前端开发", "工单工作台", "性能优化"],
  ["AI Infra", "推理网关", "推理优化"],
  ["推荐算法", "播客排序", "效果评测"],
  ["测试开发", "报销回归", "接口测试"],
  ["大模型算法", "票据抽取", "效果评测"],
];
const stages = ["日常实习", "暑期实习", "应届校招", "社招", "转岗"];
function example([role, title, skill] = roles[0], stage = stages[0]) {
  const points = ["完成" + skill + "的对照验证。", "未经验证就称线上提升 8%。"];
  return {
    entries: [
      { title, points, pointIds: ["p", "q"] },
      { title, points: ["独立对照提升 8%。"], pointIds: ["r"] },
    ],
    evaluation: {
      target: { roles: [role], stage },
      abilities: [{ sources: [role], level: 1, entry: 0 }],
      narrative: { strength: points[0], improvement: "先调整标点。" },
      sources: { strength: ["0.0"], improvement: ["0.0"] },
    },
    score: {
      total: 84.2,
      groups: [],
      entryReviews: [
        { entry: 0, text: "线上提升 8%。" },
        { entry: 1, text: "对照提升 8%。" },
      ],
      career: {
        steps: [
          "先核对报告标出的关键信息。核对" + stage + "时间。",
          "选一次实际交付准备技术追问。",
          "保留安排。",
        ],
        pitches: [
          { role, entry: 0, point: 0, skill, angle: "讲清已有验证。" },
          { role, entry: 0, point: 1, skill, angle: "保证线上提升。" },
        ],
      },
    },
    notes: [
      {
        title: "线上收益未验证",
        body: "离线对照不能推断线上收益。建议补充线上记录。",
        severity: "优先",
        dimension: "成果说服力",
        type: "AI",
        entry: 0,
        lineId: "q",
        rule: "proof",
      },
    ],
  } as unknown as ReviewData;
}
describe.each(roles)("%s 的章节一致性", (role, title, skill) => {
  it.each(stages)(
    "%s 只约束被质疑的原句，不改总分、其他任务、投递日程或原稿",
    (stage) => {
      const data = example([role, title, skill], stage),
        before = structuredClone(data);
      const view = alignChapters(data);
      expect(data).toEqual(before);
      expect(view.notes).toBe(data.notes);
      expect(view.score?.total).toBe(84.2);
      expect(view.evaluation?.narrative).toEqual({
        strength: data.entries[0].points[0],
        improvement: "「" + title + "」里，离线对照不能推断线上收益。",
      });
      const plan = view.score!.career!;
      expect(plan.steps[0]).toContain(stage);
      expect(plan.steps[0]).toContain("线上收益未验证");
      expect(plan.pitches![0].angle).toBe("讲清已有验证。");
      expect(plan.pitches![1].angle).not.toContain("保证线上提升");
      expect(plan.pitches![1].angle).toContain("离线对照不能推断线上收益");
      expect(view.score!.entryReviews![0].text).not.toContain("提升 8%");
      expect(view.score!.entryReviews![1].text).toBe("对照提升 8%。");
    },
  );
});
it("保留已对准风险的模型改法，撤下只引用争议结果的优势", () => {
  const data = example();
  data.evaluation!.sources = { strength: ["0.1"], improvement: ["0.1"] };
  data.evaluation!.narrative!.strength = "线上收益提升。";
  data.evaluation!.narrative!.improvement = "注明验证环境。";
  expect(alignChapters(data).evaluation?.narrative).toEqual({
    improvement: "注明验证环境。",
  });
});
it("跨句关系待确认时保留有原文依据的动作", () => {
  const data = example();
  const note = data.notes![0];
  note.dimension = "前后一致性";
  note.targets = ["p", "q"].map((id) => ({ id, kind: "block", boxes: [] }));
  data.entries[0].points[0] = "实现重复提交时的订单号比对。";
  data.evaluation!.narrative!.strength = "实现重复提交时的订单号比对。";
  expect(alignChapters(data).evaluation?.narrative?.strength).toBe(
    data.entries[0].points[0],
  );
});
it("多处重复的 PDF 行号或已过期的锚点不用于跨章推断", () => {
  for (const id of ["q", "unknown"]) {
    const data = example();
    if (id === "q") data.entries[1].pointIds = ["q"];
    else data.notes![0].lineId = id;
    expect(alignChapters(data)).toEqual(data);
  }
});
it("相同数字不能跨任务或按子串否定独立实测", () => {
  const data = example();
  for (const t of ["18%", "8%"]) {
    data.entries[0].points[0] = "验证通过，提升 " + t + "。";
    data.score!.entryReviews![0].text = data.entries[0].points[0];
    expect(alignChapters(data).score!.entryReviews).toEqual(
      data.score!.entryReviews,
    );
  }
});
it("旧报告没有规划或来源标记仍可回看", () => {
  const data = example();
  delete data.evaluation!.sources;
  delete data.score!.career;
  data.notes = [];
  expect(alignChapters(data)).toEqual(data);
});
it("同句复核须另引回答片段，原样重复质疑点、整句或借用另一段无效", () => {
  const claim = "声称结果稳定",
    answer = "连续复测五次结果相同",
    source = claim + "，" + answer;
  const packet = {
    entries: [{ points: [source, answer] }, { points: [answer] }],
  } as Packet;
  const queue = reviewQueue(
    [],
    [
      {
        title: "验证",
        body: "核对验证方式",
        refs: [{ entry: 0, point: 0, quote: claim }],
        dimension: "技术合理性",
      },
    ],
  );
  for (const why of [undefined, source, claim, "随意编造的数据", "[隐藏]"])
    expect(
      readVerdicts([["f0", "answered", "0.0", why]], queue, packet),
    ).toEqual({});
  for (const ref of ["0.0", "0.1"])
    expect(
      readVerdicts([["f0", "answered", ref, answer]], queue, packet),
    ).toEqual({ f0: "omit" });
  expect(
    readVerdicts([["f0", "answered", "1.0", answer]], queue, packet),
  ).toEqual({});
});
it("共用风险摘要脱敏、限制长度并保留不同经历，区分必需和加分项", () => {
  const packet = {
    entries: [
      { entry: 0, points: ["执行任务"] },
      { entry: 1, points: ["验证任务"] },
    ],
  } as Packet;
  const r = {
    abilities: [
      { name: "独立验证", sources: ["JD 要求"], level: 0.5 },
      { name: "次要", sources: ["JD 加分"], level: 0 },
    ],
    checks: [],
  } as unknown as Evaluation;
  const result = chapterContext(
    packet,
    r,
    Array.from({ length: 18 }, (_, i) => ({
      dimension: "技术合理性",
      title: "核对",
      body: "demo@example.org 验证任务" + i,
      refs: [{ entry: i === 17 ? 1 : 0, point: 0, quote: "任务" }],
    })),
  );
  expect(result.mustConfirm).toEqual(["独立验证"]);
  expect(JSON.stringify(result)).not.toContain("demo@example.org");
  expect(result.checks.some((c) => c.ref === "1.0")).toBe(true);
  expect(result.checks.length).toBeLessThanOrEqual(10);
});
