import { ambiguousLatency, cachePromise, omitPromise } from "./proofAdvice";
import { it, expect } from "vitest";
import { prepareProof, unbold, incompleteDraft } from "./proofReading";
import type { Note } from "./manuscript";

function note(rule: string, body: string, quote?: string): Note {
  return {
    rule,
    body,
    title: rule === "L2" ? "这条描述占了 4 行，建议精简" : body,
    type: "建议",
    severity: "优化",
    lineId: "a",
    quote,
    dimension: rule === "case" ? "语言表达" : "视觉与排版",
    targets: [
      {
        id: "a",
        kind: quote ? "text" : "block",
        exact: quote,
        boxes: [{ x: 0, y: 0, w: 1, h: 1, page: 0 }],
      },
    ],
  };
}
const long = note("L2", "可以另起一条");
const typo = note("case", "统一拼写", "Mysql");
const source =
  "**批量更新：**在该项目中，使用 Mysql 存储记录。只在压测中耗时降低 63%。";
it("同一个指标的基线问题合并，其他指标和一致性承诺独立处理", () => {
  const claim = "保证缓存与数据库最终一致";
  const text = "耗时降低 63%，成本降低 30%，" + claim + "。";
  const cards = run([
    note("C2", "需要对照", "降低 63%"),
    { ...note("proof", "缺少对照基线", "耗时降低 63%"), dimension: "成果说服力", severity: "建议" },
    note("C2", "需要对照", "降低 30%"),
    note("cachePromise", "没有提供验证依据", claim),
  ], text);
  expect(cards).toHaveLength(3);
  const first = cards.find(n => n.quote === "降低 63%")!;
  expect(first.dimensions).toEqual(["视觉与排版", "成果说服力"]);
  expect(first.severity).toBe("建议");
  expect(first.fill).toContain("耗时降低 63%");
  expect(cards.find(n => n.quote === "降低 30%")?.fill).toContain("成本降低 30%");
  expect(cards.find(n => n.rule === "cachePromise")?.edit?.draft).toBe("耗时降低 63%，成本降低 30%。");
});
it("前后数据足以反驳缺少量化结果，但不能证明测试条件", () => {
  const text = "响应耗时从 100ms 降至 30ms";
  const ai = (body: string) => ({...note("proof", body, text), type: "AI" as const});
  const cards = run([ai("缺少量化结果。"), ai("缺少测试环境"), ai("需要说明计时起点")], text);
  expect(cards.map(n => n.body)).toEqual(["缺少测试环境", "需要说明计时起点"]);
  expect(run([ai("缺少量化结果。")], text)).toHaveLength(0);
});
it("同一行不同证据不能互相借用，亮点不吞掉修改意见", () => {
  const metric = "响应耗时从 100ms 降至 30ms";
  const claim = "降低了存储成本";
  const cards = run([
    {...note("proof", "缺少量化结果", claim), type: "AI"},
    {...note("C1", "值得保留", metric), type: "亮点"},
  ], metric + "。" + claim);
  expect(cards).toHaveLength(2);
});
it("整句含多个指标时不把宽泛建议绑定到第一个指标", () => {
  const text = "耗时降低 63%，成本降低 30%。";
  const cards = run([
    note("C2", "需要对照", "降低 63%"),
    note("proof", "成本缺少对照基线", text),
    note("proof", "补充样本量", text),
    note("proof", "补充采样时长", text),
  ], text);
  expect(cards).toHaveLength(4);
  expect(cards.filter(n => n.fill)).toHaveLength(1);
});
function run(
  items: Note[],
  text = source,
  tone: "经典" | "mean" | "幼师" = "经典",
) {
  return prepareProof(
    items,
    [{ pointIds: ["a"], points: [unbold(text)] }],
    new Map([["a", text]]),
    tone,
  );
}
it("combines feedback and preserves emphasis, qualifiers and figures in every voice", () => {
  const versions = (["经典", "mean", "幼师"] as const).map((t) =>
    run([long, typo], source, t),
  );
  for (const result of versions) {
    expect(result).toHaveLength(1);
    expect(result[0].margin).toBe("精简");
    expect(result[0].edit?.draft).toBe(
      "**批量更新：**使用 MySQL 存储记录。只在压测中耗时降低 63%。",
    );
    expect(result[0].targets).toHaveLength(2);
    expect(result[0].dimensions).toEqual(["视觉与排版", "语言表达"]);
  }
  expect(new Set(versions.map((x) => x[0].title)).size).toBe(3);
});
it("keeps incomplete facts out of ready-to-apply drafts", () => {
  const [n] = run([note("C2", "需要对照", "降低 63%"), typo]);
  expect(n.edit?.draft).toBeUndefined();
  expect(incompleteDraft(n.fill!)).toBe(true);
  expect(n.fill).toContain("只在压测中耗时降低 63%");
  expect(
    run([long], "**示例：**在本项目中，保留[记录](https://example.org)")[0]
      .edit,
  ).toBeUndefined();
});
it("keeps the task and result bold without changing the text", () => {
  const text = "**检索：**使用 **索引** 与 **缓存**，**耗时下降 12%**。";
  const draft = run([note("M3", "加粗过多")], text)[0].edit?.draft;
  expect(draft).toBe("**检索：**使用 索引 与 缓存，**耗时下降 12%**。");
});
it("does not merge a contradiction, another row, or a highlight into an edit", () => {
  const check: Note = { ...typo, type: "核对" };
  const result = run([
    check,
    { ...typo, lineId: "b" },
    long,
    { ...typo, type: "亮点" },
  ]);
  expect(result).toHaveLength(4);
  expect(result.every((x) => !x.edit)).toBe(true);
});
it("restores Markdown in verified excerpts and rejects dropped numbers", () => {
  const item = {
    ...long,
    edit: {
      original: "检索：去重。记录命中率。",
      draft: "检索：去重。",
      order: 0,
      action: "删除重复内容",
    },
  };
  expect(run([item], "**检索：**去重。记录命中率。")[0].edit?.draft).toBe(
    "**检索：**去重。",
  );
  item.edit.original = "检索：去重。命中 12 道。";
  expect(
    run([item], "**检索：**去重。命中 12 道。")[0].edit?.draft,
  ).toBeUndefined();
});

it("无加粗原文也要拒绝擅自新增事实或删掉技术依据的改写",()=>{
  const original="检索：使用 BM25 与 RRF。点击引用可跳转原页。";
  for(const draft of ["检索：使用 BM25 与 RRF。已上线。","点击引用可跳转原页。"]){
    const card=run([{...long,edit:{original,draft,order:0,action:"精简"}}],original)[0];
    expect(card.edit?.draft).toBeUndefined();
  }
});
it("缓存承诺只审一次，保留单写机制、数字、样式及独立拼写问题", () => {
  const text =
    "**更新：**业务只写 Mysql，订阅变更日志异步更新 2 个缓存，保证缓存与数据库最终一致。";
  const claim = cachePromise(unbold(text), [unbold(text)])!;
  expect(claim).toBe("保证缓存与数据库最终一致");
  const ai = {
    ...note("proof", "未说明缓存一致性的验证方式", claim),
    edit: {
      original: unbold(text),
      action: "建议删除保证缓存与数据库最终一致",
      order: 0,
    },
  };
  const [card] = run(
    [
      note("C4", "为效果声明补充验证依据", "减少业务层双写"),
      ai,
      note("cachePromise", "保留同步方式，删去这句承诺。", claim),
      typo,
    ],
    text,
  );
  expect(card.rule).toBe("cachePromise");
  expect(card.details?.map((d) => d.body)).toEqual(["统一拼写"]);
  expect(card.edit?.draft).toBe(
    "**更新：**业务只写 MySQL，订阅变更日志异步更新 2 个缓存。",
  );
  expect(card.edit?.action).toBe("");
  expect(
    cachePromise(unbold(text), [unbold(text), "消费失败后写入死信队列并重试"]),
  ).toBeUndefined();
  expect(
    cachePromise("异步更新，无法保证缓存与数据库最终一致。", []),
  ).toBeUndefined();
  expect(omitPromise("异步更新，**" + claim + "**。", claim)).toBe(
    "异步更新。",
  );
});
it("计时范围独立于采样时长，普通线上数据和非延迟指标不套用提示", () => {
  const metric = "P95 延迟为 69 ms";
  const load = "单机同房间 10,000 个连接、每秒发送 1,000 条弹幕，";
  expect(ambiguousLatency(load + "采样 5 分钟，" + metric)).toBe(metric);
  for (const line of [
    "端到端 " + metric,
    "服务端处理 " + metric,
    "从发送到接收的 " + metric,
    "P95 内存为 20 MB",
  ])
    expect(ambiguousLatency(load + line)).toBeUndefined();
  expect(ambiguousLatency("线上" + metric)).toBeUndefined();
  const [n] = run(
    [note("C3", "请说明运行环境", metric)],
    "压测 200 并发，" + metric,
  );
  expect(n.fill).toBeUndefined();
});
