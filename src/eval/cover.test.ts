import { describe, expect, it } from "vitest";
import { decodeSummary } from "./synthesis";
import { prepare } from "./judge";
import { stages } from "./profiles";

const examples = [
  ["后端开发", "按流水号去重，回放后没有重复写入", "流水号去重"],
  ["Agent 开发", "调用超时后按业务号查询，再决定是否重试", "调用超时"],
  ["前端开发", "实现键盘焦点恢复，筛选后仍可继续操作", "键盘焦点恢复"],
  ["AI Infra", "同一硬件下调整批处理窗口并验证尾延迟", "批处理窗口"],
  ["推荐算法", "以热度排序为基线，在独立留出集评估召回", "热度排序"],
  ["测试开发", "用桩服务模拟乱序回调，并核对流水和状态", "乱序回调"],
  ["大模型算法", "固定解码参数，对照微调前后结果", "解码参数"],
];
const input = {
  layout: [],
  dimensionsToReview: [],
  cover: { portraits: ["实干派", "深耕派"], skills: [] },
};
const improvement = "「晚霞」里的上传重试还没交代怎样处理重复请求。";
const second = "实现上传重试，通过日志记录失败原因。";
const packet = (role: string, point: string, stage = "应届校招") =>
  prepare(
    [point, second].map((text, i) => ({
      title: i ? "晚霞" : "晨风",
      heading: i ? "晚霞" : "晨风",
      group: "项目经历",
      points: [text],
      id: String(i),
    })),
    { stage, roles: [role], needs: [] },
  );

describe.each(examples)("%s 首页", (role, task, tag) => {
  it.each(Object.keys(stages))("%s · 单项回退与证据隔离", (stage) => {
    const p = packet(role, task, stage);
    const raw = {
      strength: "你在「晨风」中" + task + "。",
      strengthRefs: ["0.0"],
      improvement,
      improvementRefs: ["1.0"],
      portrait: "深耕派",
      traits: [
        { name: tag, ref: "0.0" },
        { name: "主导", ref: "1.0" },
        { name: tag, ref: "0.0" },
      ],
      score: 112,
    };
    const read = (extra: object) =>
      decodeSummary({ ...raw, ...extra }, p, input).value;
    expect(read({})).toEqual({
      strength: raw.strength,
      improvement,
      portrait: "深耕派",
      traits: [tag],
    });
    expect(
      read({ strength: raw.strength.replace("晨风", "晚霞") })?.strength,
    ).toBeUndefined();
    expect(read({ strengthRefs: ["1.0"] })?.strength).toBeUndefined();
    expect(
      read({ improvement: "保证录用", portrait: "全能派", traits: [] }),
    ).toEqual({ strength: raw.strength });
    expect(
      read({ strengthRefs: [], traits: [{ name: tag, ref: "1.0" }] }),
    ).toEqual({ improvement, portrait: "深耕派" });
    const excluded = decodeSummary(raw, p, input, [
      { title: "晨风", excluded: [0] },
    ]).value;
    expect(excluded).toEqual({ improvement, portrait: "深耕派" });
  });
});

it("允许 mean 自然追问，不能借机猜测录用结果", () => {
  const p = packet("后端开发", "按流水号去重，验证失败重试。");
  const read = (tone: "mean" | "幼师" | "经典", improvement: string) =>
    decodeSummary(
      { improvement, improvementRefs: ["0.0"] },
      { ...p, tone },
      input,
    ).value;
  const question = "流水号去重能识别什么情况，失败重试呢？";
  expect(read("mean", question)?.improvement).toBe(question);
  expect(read("mean", "流水号去重能让你保证录用吗？")).toBeUndefined();
  expect(read("幼师", question)).toBeUndefined();
  expect(read("经典", question)).toBeUndefined();
});

it("不把团队和计划升格为个人成果，允许跨段归纳", () => {
  const p = packet(
    "后端开发",
    "团队负责开发接口，我只负责测试。计划上线缓存服务。",
  );
  const read = (strength: string) =>
    decodeSummary({ strength, strengthRefs: ["0.0", "1.0"] }, p, input).value;
  expect(read("你主导开发接口并上线缓存服务。")).toBeUndefined();
  expect(
    read("你在「晨风」中实现上传重试，通过日志记录失败原因。"),
  ).toBeUndefined();
  expect(
    read("你在「晨风」中负责测试。在「晚霞」中实现上传重试。")?.strength,
  ).toContain("晚霞");
});

it("条件不能调换，指标保留方向和代价", () => {
  const p = packet("前端开发", "改动前在移动网络测试，改动后在有线网络测试。");
  expect(
    decodeSummary(
      {
        improvement: "改动前后分别在有线网络和移动网络测量，无法直接比较。",
        improvementRefs: ["0.0"],
      },
      p,
      input,
    ).value,
  ).toBeUndefined();
  const readOrder = (improvement: string) =>
    decodeSummary({ improvement, improvementRefs: ["0.0"] }, p, input).value
      ?.improvement;
  expect(
    readOrder("改动前在有线网络测试，改动后在移动网络测试。"),
  ).toBeUndefined();
  expect(
    readOrder("改动前在移动网络测试，改动后在有线网络测试。"),
  ).toBeTruthy();
  const q = packet("AI Infra", "同一硬件下吞吐增加 24%，P99 延迟也上升 11%。");
  const read = (strength: string) =>
    decodeSummary({ strength, strengthRefs: ["0.0"] }, q, input).value
      ?.strength;
  const strength =
    "同一硬件下吞吐增加 24%，P99 延迟上升 11%，你保留了性能优化的代价。";
  expect(read(strength)).toContain("P99 延迟上升");
  expect(read(strength.replace("11%", "14%"))).toBeUndefined();
  expect(read(strength.replace("上升", "下降"))).toBeUndefined();
});
