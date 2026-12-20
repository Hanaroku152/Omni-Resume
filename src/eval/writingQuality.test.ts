import { it, expect } from "vitest";
import { evaluate, type Decision, type Facts } from "./engine";
import { prepare } from "./judge";
import { evidence, instructionFor, validateGroup } from "./deep";
import { readItem, atPosition, coreBatchPrompt } from "./batchReview";
import { scoreReport } from "./competition";
import { beginEvaluation } from "./scoring/evaluate";
import { improvement } from "./improvement";
import { writing } from "./writing";
import { reportView } from "./reportView";

const cases = [
  [
    "后端开发",
    "支付通知偶尔晚于撤单。我在同一事务里核对订单状态再入账，回放乱序通知后，已撤销订单不再扣款。",
    "断线恢复后只重发缺失的文件分片，已上传的分片沿用原记录。",
  ],
  [
    "Agent 开发",
    "会议助手在超时后会重复建会。我用请求编号查询日历，确认未创建才补发。断网重放时，每场会议只生成一条邀请。",
    "出票超时后先查订单，已出票就返回原票号，查不到再重试。",
  ],
  [
    "前端开发",
    "订单筛选后焦点会跳回页首。我按订单编号找回触发筛选的行，键盘用户关闭菜单后能从原处继续浏览。",
    "在弹窗关闭时把焦点还给触发按钮，键盘用户能接着向下浏览。",
  ],
  [
    "AI Infra",
    "长输入占满推理队列时，我分段调度 Prefill。同卡同负载压测，首字延迟从 360ms 降至 220ms，吞吐下降 3%。",
    "按剩余显存页分批接收长请求，给正在生成的请求留出解码空间。",
  ],
  [
    "推荐算法",
    "新物品缺少历史点击。我按上架时长分桶补充曝光样本，固定候选集做离线对照，冷启动组 NDCG@10 提升 0.02。",
    "按曝光时刻截断历史行为，避免把点击后的搜索词带入训练样本。",
  ],
  [
    "测试开发",
    "退款接口返回成功但钱没到账。我把断言改成核对余额和退款流水，重放历史故障时拦下了这类误报。",
    "将库存流水与订单逐笔核对，复现了重复退款后库存多加一次的缺陷。",
  ],
  [
    "大模型算法",
    "为检查训练数据泄漏，我按题目来源切分训练集和验证集。保持底座和训练步数不变，去重后留出集准确率从 87% 降至 79%。",
    "把同一篇文档的所有改写放入同一分区，避免相似问题同时进入训练集和验证集。",
  ],
];
const target = (role: string) => ({
  roles: [role],
  stage: "日常实习",
  needs: [],
});
function sample(...points: string[]): Facts {
  return {
    entries: [{ id: "demo", title: "示例团队", group: "实习经历", points }],
    education: "示例大学 本科 软件工程",
    contact: true,
    skills: "",
    bodyPt: 10,
    lineRatio: 1.5,
    boldRatio: 10,
    layout: [],
    placeholders: 0,
    dateErrors: 0,
    stable: true,
  };
}
function review(
  text: string,
  levels: number[],
  note = "动作明确，读者看得到具体做法。",
  patch: Record<string, unknown> = {},
) {
  const facts = sample(text),
    packet = prepare(facts.entries, target("后端开发"));
  const item = readItem(evidence(packet, [], facts), packet.entries[0], {
    M4: { point: 0, quote: text.slice(0, 14), writing: levels, note, ...patch },
    checked: [0],
    findings: [],
  });
  return item.rows.find((r) => r.id === "M4")!;
}
function score(role: string, text: string, row?: Decision) {
  const facts = sample(text);
  return beginEvaluation({ facts, target: target(role), planning: {} }).assess(
    row ? [row] : [],
    [],
    !!row,
  ).score.groups;
}
const clear = [5, 4, 5, 4, 5];
const empty =
  "我负责推动关键问题优化，提出方案并实施改进，整体效率从 60% 提高到 90%。";
it.each(cases)(
  "%s 清楚具体胜过数字包装，措辞、方向和分页不产生额外奖励",
  (role, body, short) => {
    const local = (s: string) => score(role, s)[5].score!;
    expect(local(short)).toBeGreaterThan(local(empty));
    expect(local(body)).toEqual(local(body.replace("我", "我负责")));
    const excellent = review(body, clear);
    const strong = score(role, body, excellent);
    const weak = review(
      empty,
      [3, 2, 3, 2, 4],
      "缺少具体对象，整体效率没有定义。",
    );
    expect(strong[5].score!).toBeGreaterThan(
      score(role, empty, weak)[5].score!,
    );
    expect(strong[5].score).toBe(score("前端开发", body, excellent)[5].score);
    const f = sample(body);
    f.entries[0].pointRows = [10];
    f.pdfSource = true;
    const r = evaluate(f, target(role));
    r.checks.push(excellent);
    expect(scoreReport(r, f).groups[5].score).toBe(strong[5].score);
  },
);
it.each(cases)(
  "%s 语言判断只改变表达，铺垫不重复扣分，预估只针对可执行改动",
  (role, body) => {
    const long =
      "在推进工作的过程中，经过多次反复的充分沟通，终于完成了以下工作。" + body;
    const issue = review(
      long,
      [4, 4, 4, 4, 2],
      "开头的铺垫埋没了关键动作，删去铺垫直接写做法。",
      {editNow:true},
    );
    const withIssue = score(role, long, issue),
      plain = score(role, long);
    expect(withIssue.filter((_, i) => i !== 5).map((g) => g.score)).toEqual(
      plain.filter((_, i) => i !== 5).map((g) => g.score),
    );
    const f = sample(long),
      r = evaluate(f, target(role));
    r.checks.push(issue);
    const lines = writing(r, f);
    expect(lines.filter((l) => l.concern).map((l) => l.name)).toEqual([
      "精炼与重点",
    ]);
    const g = withIssue[5],
      plan = improvement(g, r, f)!;
    expect(plan.stages[0].steps).toHaveLength(1);
    expect(plan.target).toBeGreaterThan(g.score!);
    expect(plan.target).toBe(90);
    expect(g.score!).toBeLessThan(
      score(role, body, review(body, clear))[5].score!,
    );
  },
);
it("批审、单独审阅及复用都需要本段引文，非法等级不能绑定", () => {
  const f = sample(empty),
    p = prepare(f.entries, target("后端开发"));
  expect(instructionFor(3)).toContain("writing");
  expect(coreBatchPrompt).toContain("writing");
  const item = review(empty, clear);
  expect(item.writing).toEqual(clear);
  const moved = atPosition({ rows: [item] }, 2).rows[0];
  expect(moved.comments![0].refs[0].source).toBe(2);
  const separate = validateGroup(
    3,
    evidence(p, [], f),
    [],
    [
      {
        index: 0,
        writing: clear,
        state: "pass",
        comments: [
          { note: "原句可读。", refs: [{ quote: empty.slice(0, 12) }] },
        ],
      },
    ],
  )[0];
  expect(separate.writing).toEqual(clear);
  for (const v of [[], [1, 2], [6, 1, 2, 3, 4], [3.5, 2, 3, 4, 5]])
    expect(
      review(empty, v, "原文含糊。", { state: "partial" }).writing,
    ).toBeUndefined();
  for (const patch of [
    { quote: "原文没有这句话" },
    { point: 2 },
    { state: "fail" },
    { state: "na" },
  ])
    expect(review(empty, clear, "原句可读。", patch).writing).toBeUndefined();
  const old = review(empty, clear, "动作较抽象。", {
    writing: undefined,
    state: "partial",
  });
  expect(old.state).toBe("partial");
  expect(score("后端开发", empty, old)[5].score!).toBeLessThan(80);
});
it("只要求补证据时不预支表达提升，缺失原文不展示过期建议", () => {
  const f = sample(empty),
    r = evaluate(f, target("后端开发"));
  const opinion = review(
    empty,
    [4, 2, 3, 3, 4],
    "需要补充指标的定义和具体操作。",
  );
  r.checks.push(opinion);
  const g = scoreReport(r, f).groups[5];
  expect(improvement(g, r, f)!.target).toBe(g.score);
  expect(writing(r, sample(cases[1][1]))[0].summary).not.toContain("补充指标");
  const portable = reportView({
    score: scoreReport(r, f),
    evaluation: { ...r, diff: null, comments: [], source: "fixture" },
    entries: f.entries,
    notes: [],
    sheets: [],
    name: "示例",
    pages: 1,
    sections: [],
    sectionLengths: [],
    findings: [],
  });
  expect(JSON.stringify(portable)).not.toContain('"writing":[4,2');
  expect(portable.score!.groups[5].lines[0].summary).toContain("补充指标");
});
it("不同经历只重用工具不算重复，复制整句只归精炼", () => {
  const f = sample(cases[0][1]);
  f.entries.push({
    ...f.entries[0],
    id: "b",
    points: [cases[0][1], cases[1][1]],
  });
  const r = evaluate(f, target("Agent 开发"));
  expect(
    writing(r, f)
      .filter((l) => l.concern)
      .map((l) => l.name),
  ).toEqual(["精炼与重点"]);
  f.entries[1].points = [cases[1][1]];
  expect(writing(r, f).some((l) => l.concern)).toBe(false);
});

it("长段保留含验证条件的结果原句，不展示隐藏信息",()=>{
  const result="同一组请求下，P95 延迟从 300ms 降至 90ms";
  const content="订单查询：为减少跨服务查询，先收集本页订单编号，再按商户分组查询，每组限制最大请求数。"+"将返回结果按原顺序合并，保留未查到的订单记录，并为超时请求单独标记状态。".repeat(3)+result+"。";
  const read=(text:string)=>{
    const f=sample(text);
    return writing(evaluate(f,target("后端开发")),f)[0].example;
  };
  expect(read(content)?.quote).toBe(result);
  expect(read("[隐藏]"+content)).toBeUndefined();
});

it("相同的表达问题覆盖更多正文时，评分和预测使用相同的影响范围",()=>{
  const short=cases[0][1],long=cases.map(c=>c[1]).join("。");
  const measure=(weak:number)=>{
    const f=sample(short);
    f.entries.push({...f.entries[0],id:"other",points:[long]});
    const r=evaluate(f,target("后端开发"));
    [short,long].forEach((text,i)=>{
      const row=review(text,i===weak?[4,4,4,4,2]:[4,4,4,4,4],i===weak?"将结果前置，拆分长句。":"贡献明确。");
      r.checks.push(atPosition({rows:[row]},i).rows[0]);
    });
    return writing(r,f)[4];
  };
  const a=measure(0), b=measure(1);
  expect(a.earned).toBeGreaterThan(b.earned);
  expect(a.repairPoints).toBeLessThan(b.repairPoints);
  expect(a.earned+a.repairPoints).toBeCloseTo(b.earned+b.repairPoints,0);
});

it("措辞不改变表达等级，当天是否可改使用明确判断",()=>{
  const f=sample(empty);
  const run=(note:string)=>{
    const r=evaluate(f,target("后端开发"));
    r.checks.push(review(empty,[3,2,3,4,2],note,{editNow:false}));
    return writing(r,f).map(l=>[l.earned,l.repairPoints]);
  };
  expect(run("开头的铺垫埋没了关键动作，删去铺垫直接写做法。")).toEqual(run("工作细节分散，读者难以定位成果。"));
});
