import { conflictsWithText, windowCheck } from "./proofContext";
import { expect, it } from "vitest";
import { prepare } from "./judge";
import { prioritizeFindings, verifiedFindings } from "./proofIssues";
import { curate } from "./curate";
import { distribute } from "./editorial";
import { prepareProof } from "./proofReading";
import { annotate, type Sheet, type Note } from "./manuscript";
import { readEdits } from "./synthesis";
import { readVerdicts } from "./proofReview";
import { restoreCompact, observedOnly } from "./proofRewrite";
import type { Evaluation } from "./engine";

const roles = [
  ["后端开发", "预约台"],
  ["Agent 开发", "会议助理"],
  ["前端开发", "排班面板"],
  ["AI Infra", "批量推理"],
  ["推荐算法", "书单排序"],
  ["测试开发", "代付回归"],
  ["大模型算法", "合同抽取"],
];
const stages = ["日常实习", "暑期实习", "应届校招", "社招", "转岗"];
function matrix(role: string, title: string, stage: string) {
  const target = { roles: [role], stage, needs: [] };
  function check(
    points: string[],
    quote: string,
    head: string,
    body: string,
    ids = [0],
  ) {
    const entries = [
      {
        id: "p",
        title,
        heading: title,
        points,
        group: "项目经历",
        pointIds: points.map((_, i) => "p" + i),
        pointRows: points.map(() => 1),
      },
    ];
    const packet = prepare(entries, target);
    const raw = ids.map((point) => ({
      title: head,
      body,
      dimension: "技术合理性",
      refs: [{ entry: 0, point, quote }],
    }));
    const findings = verifiedFindings(raw, packet);
    const originals = new Map(points.map((p, i) => ["p" + i, p] as const));
    const sheets = [
      {
        regions: points.map((text, i) => ({
          text,
          id: "p" + i,
          kind: "text",
          page: 0,
          x: 0.1,
          y: 0.1 + i * 0.05,
          w: 0.65,
          h: 0.02,
        })),
        width: 800,
        height: 1000,
      },
    ] as unknown as Sheet[];
    const notes = annotate(
      sheets,
      { target, checks: [], abilities: [] } as unknown as Evaluation,
      [],
      [],
      entries,
      findings,
      originals,
    );
    const group = prepareProof(notes, entries, originals);
    return curate(distribute(group, entries).notes, [role], 1, originals);
  }
  const packet = prepare(
    [
      {
        id: "p",
        title,
        group: "项目经历",
        points: ["在订单模块中，我负责对重复回调进行去重处理。"],
      },
    ],
    target,
  );
  const rewrite = (draft: string) =>
    readEdits(
      [{ entry: 0, point: 0, action: "把你负责的具体改动放在句首", draft }],
      packet,
    )[0]?.draft;
  const many: Note[] = Array.from({ length: 12 }, (_, i) => ({
    type: "AI",
    lineId: "L" + i,
    title: "说明数据" + i,
    body: "没有基线，不能证明收益" + i,
    severity: "建议",
    quote: "加速" + i,
  }));
  const same = check(
    ["支付重试场景需要设置幂等键。", "回调重试处理引入幂等键。"],
    "幂等键",
    "核对范围",
    "幂等键应该按用户还是按订单设置？",
    [0, 1],
  );
  const block = check(
    ["校验账本后触发重试，校验账本后结束。"],
    "校验账本",
    "核对结果",
    "对比两次的流水号。",
  );
  const repeated = check(
    ["校验账本后触发重试，校验账本后结束。", "校验账本失败。"],
    "校验账本",
    "核对结果",
    "对比两次的流水号。",
  );
  return {
    useful: check(
      ["调用超时后会自动重试扣款。"],
      "自动重试扣款",
      "工具超时后可能重复扣款",
      "支付请求没收到响应时，第一次可能已经成功。说明重试前能否按业务号查单。",
    ).some((n) => n.title.includes("重复扣款")),
    answered: !check(
      [
        "基于单卡 A100 推理，吞吐翻倍。",
        "该轮测试的并发数为 16，输入长度固定为 512。",
      ],
      "吞吐翻倍",
      "缺少并发数",
      "没有说明并发数和输入长度，建议把两项条件写出来。",
    ).length,
    network: !check(
      ["实测首屏从 3 秒降至 1 秒，改动前使用移动网络，改动后使用有线网络。"],
      "首屏从 3 秒降至 1 秒",
      "对照条件有变",
      "改动前是有线网络，改动后是移动网络，建议同一网络重测。",
    ).some((n) => n.title === "对照条件有变"),
    status: !check(
      ["用离线验证集比较排序模型，AUC 从 0.72 提升至 0.78。", "尚未上线。"],
      "AUC 从 0.72 提升至 0.78",
      "线上结果",
      "线上 AUC 已经提升，应保留这组结果。",
    ).some((n) => n.title === "线上结果"),
    merged: same.length === 1 && same[0].targets?.length === 2,
    repeated:
      block.length === 1 &&
      block[0].targets?.[0]?.kind === "block" &&
      !repeated.length,
    split: !check(
      [
        "按合同编号划分训练集和测试集，同一合同的改写样本归入同一集合。",
        "在测试集评估字段抽取准确率。",
      ],
      "字段抽取准确率",
      "缺少数据隔离",
      "没有交代同一合同是否跨训练集和测试集，建议按合同划分。",
      [1],
    ).length,
    compact: !!rewrite("我负责订单模块的重复回调去重。"),
    ownership: !rewrite("我主导订单模块的重复回调去重。"),
    budget: curate(many, [role]).length === 5,
  };
}

for (const [role, title] of roles)
  it.each(stages)(role + " · %s 保留有效批注并核对上下文", (stage) => {
    const results = matrix(role, title, stage);
    expect(Object.entries(results).filter(([, ok]) => !ok)).toEqual([]);
  });

it("综合复核不能借用其他经历或无效证据消掉批注，循环去重不丢双方", () => {
  const packet = prepare(
    ["甲", "乙"].map((id) => ({
      id,
      title: id,
      group: "项目经历",
      points: ["完成批量导入", "测试相同数据集"],
    })),
    { stage: "社招", roles: ["后端开发"], needs: [] },
  );
  const q = Array.from({ length: 7 }, (_, i) => ({
    id: "f" + i,
    title: "说明",
    body: "核对",
    refs: ["0.0"],
  }));
  expect(
    readVerdicts(
      [
        ["f0", "answered", "1.0"],
        ["f1", "answered", "0.2"],
        ["f2", "answered", "0.1"],
        ["f3", "duplicate", "f4"],
        ["f4", "duplicate", "f3"],
        ["f5", "duplicate", "f6"],
        ["f6", "core"],
      ],
      q,
      packet,
    ),
  ).toEqual({ f2: "omit", f5: "omit", f6: "core" });
  expect(
    readVerdicts(
      [["f0", "irrelevant"]],
      [{ ...q[0], refs: ["0.0", "1.0"] }],
      packet,
    ),
  ).toEqual({});
});
it("压缩保留强调和责任，收窄结论不删关键条件", () => {
  expect(
    restoreCompact("在并发 8, 16 时测量。", "在并发 816 时测量。"),
  ).toBeUndefined();
  expect(
    restoreCompact("合并查询，实现提速。", "合并查询，从而实现提速。"),
  ).toBeUndefined();
  const src = "在订单模块中，我负责对**重复回调**进行去重处理。";
  expect(restoreCompact(src, "我负责订单模块的重复回调去重。")).toBe(
    "我负责订单模块的**重复回调**去重。",
  );
  expect(
    restoreCompact(src, "我主要负责订单模块的重复回调去重。"),
  ).toBeUndefined();
  expect(
    restoreCompact(
      "P99 降至 20ms，P50 降至 5ms。",
      "P99 降至 5ms，P50 降至 20ms。",
    ),
  ).toBeUndefined();
  expect(
    observedOnly("在测试集上准确率为 86%，证明能够泛化。", "删去泛化结论"),
  ).toBe("在测试集上准确率为 86%。");
  expect(
    observedOnly("在测试集上准确率为 86%，说明仅在该集有效。", "收窄结论"),
  ).toBeUndefined();
});
it("相邻的时间切分和全期特征只提示核对，明确按时点回溯则不提示", () => {
  const split = "按日期切分训练和验证集。";
  expect(windowCheck([split, "用全周期的访问量生成画像。"])).toEqual([1, 0]);
  expect(
    windowCheck([split, "用截至预测前一日的全量记录生成画像。"]),
  ).toBeUndefined();
  expect(
    windowCheck([split, "另一个任务用全量记录生成画像。"]),
  ).toBeUndefined();
  expect(windowCheck(["按用户分组", "整月行为统计特征"])).toBeUndefined();
});
it("无关实验不能为另一条补充并发条件", () => {
  expect(
    conflictsWithText(
      "未说明并发数",
      ["实验一吞吐增加", "另一个实验并发为 16"],
      0,
    ),
  ).toBe(false);
});

it("普通批注按影响排序，事实矛盾不占普通名额", () => {
  const finding = {
    refs: [{ entry: 0, point: 0, quote: "目标" }],
    title: "指标",
    dimension: "技术合理性",
    body: "核对",
  };
  const rows = prioritizeFindings([
    { ...finding, impact: "minor" },
    finding,
    { ...finding, impact: "core" },
    { ...finding, dimension: "前后一致性" },
  ]);
  expect(rows.map((f) => f.impact ?? f.dimension)).toEqual([
    "前后一致性",
    "core",
    "技术合理性",
  ]);
});
