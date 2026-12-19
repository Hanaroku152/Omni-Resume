import { it, expect } from "vitest";
import { distribute, resultMark } from "./editorial";
import type { Note } from "./manuscript";
import { evaluate, type Facts, type Entry } from "./engine";
import { assessWork } from "./experience";
import { scoreReport } from "./competition";

const job: Entry = {
  id: "a",
  group: "实习经历",
  title: "示例团队",
  points: ["导师主导设计，负责接入。", "负责优化接口。"],
  pointIds: ["a1", "a2"],
};
const f: Facts = {
  entries: [job],
  education: "软件工程 本科",
  skills: "",
  layout: [],
  contact: true,
  placeholders: 0,
  dateErrors: 0,
  bodyPt: 10,
  lineRatio: 1.5,
  boldRatio: 12,
  stable: true,
};
function work(text: string, roles: string[]) {
  const e = { ...job, points: [text], pointIds: ["a1"] };
  return assessWork(
    e,
    evaluate({ ...f, entries: [e] }, { roles, stage: "日常实习", needs: [] }),
  );
}
it.each([
  ["Agent 开发", "断点恢复", "执行控制"],
  ["前端开发", "虚拟列表", "渲染机制"],
  ["后端开发", "异步采集", "并发处理"],
  ["AI Infra", "算子融合", "算子编译"],
  ["推荐算法", "多目标学习", "多目标学习"],
  ["大模型算法", "偏好对", "偏好对齐"],
  ["测试开发", "质量门禁", "测试平台"],
])("%s 识别岗位实践，增选方向不改变主方向实习评价", (role, task, skill) => {
  const s = "负责实现" + task + "，完成回归验证。";
  const w = work(s, [role]);
  expect(w.skills).toContain(skill);
  expect(
    work(s, [role, role === "后端开发" ? "前端开发" : "后端开发"]),
  ).toEqual(w);
  expect(work("熟悉" + task, [role]).skills).not.toContain(skill);
});
it("区分搭配使用与协助他人", () => {
  const w = (s: string) => work(s, ["后端开发"]).ownership;
  expect(w("基于线程池配合显式任务包装实现异步采集")).toBe(
    w("基于线程池结合显式任务包装实现异步采集"),
  );
  expect(w("协助导师完成异步采集")).toBeLessThan(w("独立负责异步采集"));
});
it("没有截图和实测行数时不推断满分", () => {
  const facts = {
    ...f,
    entries: [{ ...job, points: Array(5).fill("负责优化接口") }],
  };
  const r = evaluate(facts, {
    roles: ["后端开发"],
    stage: "暑期实习",
    needs: [],
  });
  const score = scoreReport(r, facts, false, {});
  expect(score.groups[6].score).toBeNull();
  expect(score.layoutBasis).toContain("未计入");
});
const note = (body: string, rule = "model"): Note => ({
  type: "AI",
  title: "核实指标",
  body,
  lineId: "a1",
  quote: "指标",
  rule,
});
it("复合建议只有在同一行的每个问题都已覆盖时才合并", () => {
  const a = note("一致率不能替代准确率", "proof"),
    b = note("成本缺少基线", "proof"),
    both = note(a.body + "；" + b.body);
  expect(distribute([a, b, both], [job]).notes).toEqual([a, b]);
  expect(
    distribute([a, { ...b, lineId: "a2" }, both], [job]).notes,
  ).toHaveLength(3);
  expect(
    distribute([a, b, { ...both, severity: "优先" }], [job]).notes,
  ).toHaveLength(3);
});
it("过滤纯面试追问，保留可编辑建议和事实核对", () => {
  const n = note("为何选择这个方案");
  const draft = { ...n, edit: { original: "指标", action: "精简", order: 1 } };
  const out = distribute([n, n, draft, { ...n, type: "核对" }], [job]);
  expect(out).not.toHaveProperty("questions");
  expect(out.notes).toHaveLength(2);
});
it("只标原文已有的量化结果", () => {
  expect(resultMark("延迟从 40ms 降至 20ms。")?.quote).toBe(
    "延迟从 40ms 降至 20ms",
  );
  expect(resultMark("计划将延迟从 40ms 降至 20ms。")).toBeUndefined();
  const bounded = "耗时从 5 秒以上降至 2 秒以内";
  expect(resultMark(bounded)?.quote).toBe(bounded);
  expect(resultMark("日均处理 20 万条日志")?.quote).toContain("20 万条日志");
});

it("已有样本数量时只追问未说明的判定标准", () => {
  const n = {
    ...note("说明验收方式", "proof"),
    quote: "基于 60 条测试样本",
    title: "通过率缺少样本和判定标准",
  };
  expect(distribute([n], [job]).notes[0].title).toBe("通过率缺少判定标准");
});

it("同一行已有对照和并发时，只提示缺失的测试条件", () => {
  const e = { ...job, points: ["相比旧版，16 路并发下耗时下降 12%。"] };
  const out = distribute(
    [
      { ...note("未说明输入长度"), title: "缺少并发条件" },
      { ...note("未说明覆盖率的具体范围"), title: "缺少对照基线" },
    ],
    [e],
  );
  expect(out.notes.map((n) => n.title).join("")).not.toMatch(
    /缺少并发|缺少对照/,
  );
});
it("禁止从另一条结果借用实验基线", () => {
  const e = { ...job, points: ["耗时降低 22%。", "相比旧实现，内存降低 8%。"] };
  const n = {
    ...note("点明对比基线是旧实现。"),
    edit: {
      order: 1,
      action: "替换",
      original: e.points[0],
      draft: "对照组为旧实现。",
    },
  };
  const out = distribute([n], [e]);
  expect(out.notes[0].edit).toBeUndefined();
  expect(out.notes[0].body).not.toContain("旧实现");
});

it("保留实测条件与分位指标，不把计划当作亮点",()=>{
 const raw="单机模拟 300 个连接，P99 延迟 24ms";
 expect(resultMark(raw)?.quote).toBe(raw);
 expect(resultMark("计划"+raw)).toBeUndefined();
});
