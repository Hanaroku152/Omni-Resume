import { describe, it, expect } from "vitest";
import { pdfDocument } from "../pdfLayout";
import { evidence, validateGroup } from "./deep";
import { prepare } from "./judge";
import { evaluate, type Facts } from "./engine";
import { scoreReport } from "./competition";
import { visualScore } from "./visualScore";
import { beginEvaluation } from "./scoring/evaluate";

const roles = [
  "后端开发",
  "Agent 开发",
  "前端开发",
  "AI Infra",
  "推荐算法",
  "测试开发",
  "大模型算法",
];
const target = { roles: [roles[0]], stage: "日常实习", needs: [] };
const points = [
  "梳理预约记录，定位重复请求。",
  "核对历史流水，按日期归并重复记录。",
  "回放相同请求，确认只会生成一条预约。",
];
const facts: Facts = {
  entries: [
    {
      id: "p",
      group: "项目经历",
      title: "预约平台",
      points,
      pointRows: [1, 1, 1],
    },
  ],
  stable: true,
  contact: true,
  skills: "",
  layout: [],
  pageFills: [0.85],
  dateErrors: 0,
  placeholders: 0,
  bodyPt: 10,
  lineRatio: 1.5,
  boldRatio: 0,
};
const page = {
  width: 595,
  height: 842,
  image: "",
  runs: ["林小样", "项目经历", "预约平台", ...points.map((p) => "• " + p)].map(
    (text, i) => ({
      text,
      x: 42,
      y: 42 + i * 24,
      w: 180,
      h: i < 2 ? 15 : 10,
      bold: i < 2,
    }),
  ),
};
const pass = {
  hierarchy: "pass",
  spacing: "pass",
  alignment: "pass",
  contrast: "pass",
  finish: "pass",
};
const comments = [
  {
    note: "标题和正文层次清楚，可以保留。",
    refs: [{ point: 1, quote: "项目经历" }],
  },
];
const checked = [
  { rule: "section", point: 1, quote: "项目经历" },
  { rule: "entry", point: 2, quote: "预约平台" },
  { rule: "rhythm", point: 3, quote: "梳理预约记录" },
];
const model = { state: "pass", index: 0, visual: pass, comments, checked };
async function setup(pages = [page]) {
  const doc = pdfDocument("虚构排版", pages);
  const sheets = (await doc.capture)!;
  const data = evidence(prepare(doc.facts.entries, target), sheets, doc.facts);
  return {
    doc,
    sheets,
    read: (...rows: unknown[]) => validateGroup(2, data, sheets, rows),
  };
}
const score = (override: Partial<Facts> = {}) => {
  const f = { ...facts, ...override },
    r = evaluate(f, target);
  return scoreReport(r, f).groups[6];
};
describe("视觉标尺", () => {
  it.each(roles)("%s 同一张纸的视觉刻度与岗位无关", async (role) => {
    const { read } = await setup();
    const r = evaluate(facts, { ...target, roles: [role] });
    const grade = (row: unknown) =>
      scoreReport({ ...r, checks: [...r.checks, ...read(row)] }, facts)
        .groups[6].score;
    expect(grade({ ...model, checked: [] })).toBe(score().score);
    expect(grade(model)).toBe(98);
    expect(grade({ ...model, checked: [...checked, ...checked] })).toBe(98);
    expect(
      grade({
        ...model,
        checked: [{ rule: "result", point: 2, quote: "不存在" }],
      }),
    ).toBe(92);
  });
  it("阈值前后连续，其他通过项不能稀释小字号", () => {
    for (const [key, at] of [
      ["bodyPt", 8.5],
      ["lineRatio", 1.2],
      ["boldRatio", 40],
    ] as const) {
      expect(
        Math.abs(
          score({ [key]: at - 0.01 }).score! - score({ [key]: at }).score!,
        ),
      ).toBeLessThanOrEqual(1);
    }
    expect(score({ bodyPt: 7.5, lineRatio: 1.1 }).score!).toBeLessThan(
      score({ bodyPt: 7.5 }).score!,
    );
    expect(score({ bodyPt: 8 }).score).toBe(
      score({
        bodyPt: 8,
        visualFacts: [{ id: "left", loss: 0, page: 1, note: "通过" }],
      }).score,
    );
  });
  it("对照预览与纸外文字，修复后仍需复查优点", () => {
    const a = score({ layout: ["有文字超出纸张范围"] });
    const b = score({
      pdfSource: true,
      visualFacts: [{ id: "clip", loss: 1, page: 1, note: "越界" }],
    });
    expect([a.score, b.score]).toEqual([80, 80]);
    expect(a.plan?.target).toBe(b.plan?.target);
    expect(a.plan?.target).toBe(score().score);
  });
  it("结构化问题不靠关键词，错轴或错引不能拿来扣分", async () => {
    const { read } = await setup();
    expect(visualScore(read(model), facts).highlight).toContain("分区清楚");
    const issue = {
      axis: "contrast",
      rule: "contrast",
      note: "字号正常，正文发灰，阅读吃力。",
      refs: [{ point: 3, quote: "梳理预约记录" }],
    };
    const packet = {
      ...model,
      state: "partial",
      visual: { ...pass, contrast: "partial" },
      comments: [issue],
    };
    expect(read(packet)[0].comments?.[0].rule).toBe("contrast");
    const bad = { ...issue, rule: "entry" };
    expect(read({ ...packet, comments: [bad] })[0].state).toBe("unknown");
    const valid = read({ ...packet, comments: [bad, issue] })[0];
    expect(valid.comments).toHaveLength(1);
    expect(valid.lineId).toBe("pdf-3");
    expect(
      read({
        ...packet,
        comments: [{ ...issue, note: "建议换色，个人喜好" }],
      })[0].state,
    ).toBe("unknown");
    expect(
      read({
        ...packet,
        comments: [{ ...issue, refs: [{ point: 3, quote: "别的页面" }] }],
      })[0].state,
    ).toBe("unknown");
  });
  it("扫描页既不污染文字页也不凭识别框推断排版", async () => {
    const scan = {
      ...page,
      confidence: 97,
      runs: page.runs.map((r) => ({ ...r, h: 4, bold: true })),
    };
    const single = await setup();
    const mixed = await setup([page, scan]);
    expect(mixed.doc.facts.scanPages).toEqual([2]);
    expect(mixed.doc.facts.bodyPt).toBe(single.doc.facts.bodyPt);
    expect(mixed.doc.facts.boldRatio).toBe(single.doc.facts.boldRatio);
    const context = ({ doc, sheets }: typeof mixed) =>
      beginEvaluation({ target, facts: doc.facts, sheets, planning: {} });
    const grade = (input: typeof mixed) =>
      context(input).assess().score.groups[6].score;
    expect(grade(single)).toBeGreaterThan(0);
    expect(grade(mixed)).toBe(grade(single));
    const only = await setup([scan]);
    expect(grade(only)).toBeNull();
    const result = context(only).assess(only.read(model), [], true);
    expect(result.score.groups[6].score).toBeGreaterThan(0);
    expect(
      result.score.visualReview.lines[0].parts.find((p) => p.id === "size")
        ?.earned,
    ).toBeNull();
  });
  it("视觉问题与本地描述指向同一原因时只列一次，修复预测不假定模型通过", async () => {
    const { read } = await setup();
    const rows = read({
      ...model,
      state: "partial",
      visual: { ...pass, contrast: "partial" },
      comments: [
        {
          axis: "contrast",
          rule: "contrast",
          note: "正文发灰，建议加深。",
          refs: [{ point: 3, quote: "梳理预约记录" }],
        },
      ],
    });
    const f: Facts = {
      ...facts,
      visualFacts: [{ id: "contrast", page: 1, loss: 0.8, note: "正文浅" }],
    };
    const checks = evaluate(f, target).checks;
    expect(visualScore([...checks, ...rows], f).score).toEqual(
      visualScore(checks, f).score,
    );
    expect(
      visualScore([...checks, ...rows], f, new Set(["contrast"])).score,
    ).toBeLessThan(92);
  });
});
