// @vitest-environment node
import { expect, it } from "vitest";
import { asserted, unsafeAdvice, substantiated } from "./claims";
import { entryEvidence } from "./practice";
import {
  prepare,
  requestJudge,
  requestSummary,
  OutputLimitError,
} from "./judge";
import { readEdits } from "./synthesis";
import { verifiedFindings } from "./proofIssues";
import { vi } from "vitest";

const cases = [
  [
    "AI Infra",
    "针对推理显存瓶颈，改用分页 KV 缓存，固定 H20 单卡和输入长度，压测吞吐从 220 提升至 360 tokens/s。",
  ],
  [
    "Agent 开发",
    "为避免工具超时重复执行，设计幂等键与失败恢复，独立测试集 200 条任务的成功率从 71% 提升至 86%。",
  ],
  [
    "测试开发",
    "针对订单重试设计幂等断言，模拟并发重放，修复后 20 组回归用例全部通过。",
  ],
  [
    "前端开发",
    "为减少首屏阻塞，采用路由懒加载拆分包体积，同一移动设备冷启动测试 LCP 从 4.2 秒降至 2.5 秒。",
  ],
  [
    "后端开发",
    "针对库存超卖，利用版本号实现乐观锁，并发重放 200 个请求，错误率从 6% 降至 1%。",
  ],
  [
    "搜广推算法",
    "针对点击偏差，设计负采样并训练排序模型，同一时间窗口的线上 A/B 实验 CTR 从 3% 提升至 3.8%。",
  ],
  [
    "大模型算法",
    "为减少幻觉，采用 LoRA 微调模型，固定独立测试集进行消融实验，准确率从 61% 提升至 76%。",
  ],
];
it.each(cases)("%s 主体和交付状态应保持到下一次明确转折", (role, body) => {
  const depth = (prefix: string) =>
    entryEvidence({ points: [prefix + body] }, role).depth;
  expect(depth("本人负责实现，")).toBeGreaterThan(0);
  for (const p of [
    "导师负责实现，",
    "计划开展以下工作，",
    "尚未完成，",
    "团队主要负责，",
  ])
    expect(depth(p)).toBe(0);
  expect(depth("导师负责架构，我负责实现，")).toEqual(depth("本人负责实现，"));
});
it("同一句保留已完成的个人工作，不采纳团队方案或后续目标", () => {
  const s = asserted(
    "同事负责迁移，完成了路由优化，我负责限流，已完成并发回放，计划将吞吐提升30%。",
  );
  expect(s).toContain("限流");
  expect(s).toContain("并发回放");
  expect(s).not.toMatch(/迁移|路由|吞吐/);
});
it("区分有条件的前后测量、数字列表和将来时", () => {
  expect(
    substantiated("在沙箱回放 300 次，改动前失败 15 次，改动后 0 次。"),
  ).toBe(true);
  expect(
    substantiated("准备在沙箱回放 300 次，改动前失败 15 次，改动后 0 次。"),
  ).toBe(false);
  expect(substantiated("回放 300 条数据，运行 40 分钟。")).toBe(false);
});
it("改写与批注都不允许将计划写成实绩", () => {
  const source = "计划接入支付，预计下月上线。";
  const action = "把预计上线改写为已完成交付。";
  const packet = prepare(
    [{ id: "i", group: "项目", title: "收银台", points: [source] }],
    { roles: ["后端开发"], stage: "日常实习", needs: [] },
  );
  expect(readEdits([{ entry: 0, point: 0, action }], packet)).toHaveLength(0);
  expect(
    verifiedFindings(
      [
        {
          dimension: "语言表达",
          title: "目标",
          body: action,
          refs: [{ entry: 0, point: 0, quote: "计划接入支付" }],
        },
      ],
      packet,
    ),
  ).toHaveLength(0);
  expect(unsafeAdvice("不能把计划写成已交付。", source)).toBe(false);
  expect(unsafeAdvice("建议改为本人主导。", "我仅负责联调。")).toBe(true);
});
it("汇总关闭深度思考，审阅保留推理，输出截断与 HTTP 413 分开", async () => {
  const config = {
    model: "deepseek-flash",
    apiKey: "",
    baseUrl: "https://api.deepseek.com/v1",
  };
  const answers: string[] = [];
  vi.stubGlobal("fetch", async (_: unknown, o: RequestInit) => {
    answers.push(JSON.parse(String(o.body)).thinking.type);
    return Response.json({
      choices: [{ finish_reason: "length", message: { content: "{}" } }],
    });
  });
  try {
    for (const ask of [requestJudge, requestSummary])
      await expect(
        ask(config, "JSON", "{}", new AbortController().signal),
      ).rejects.toBeInstanceOf(OutputLimitError);
    expect(answers).toEqual(["enabled", "disabled"]);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("有固定条件的定性回归属于验证；目标不等于实测结果", async () => {
  const { hasConcreteNeed, effectPhrase } = await import("./engine");
  expect(
    substantiated("同一组异常场景回归，修复前失败 4 组，修复后全部通过。"),
  ).toBe(true);
  expect(hasConcreteNeed("为降低峰值带宽改用差量传输。")).toBe(true);
  expect(effectPhrase("为降低峰值带宽改用差量传输。")).toBeUndefined();
  expect(effectPhrase("差量传输降低峰值带宽。")).toBeTruthy();
  expect(
    unsafeAdvice("将计划对照标注为进行中", "拟在另一数据集开展对照。"),
  ).toBe(true);
});
it("指标名保留，凭据和相似邮箱继续遮盖", async () => {
  const { mask } = await import("./judge");
  expect(mask("Recall@10、NDCG@20、Pass@k")).toBe("Recall@10、NDCG@20、Pass@k");
  for (const secret of [
    "Recall@10.example",
    "someone@10",
    "name@example.org",
    "sk-123456789012345",
  ])
    expect(mask(secret)).toBe("[隐藏]");
});

it("多个要点共同限制结论范围，部分重叠不代表全部测试样本参与训练", () => {
  const packet = prepare(
    [
      {
        id: "a",
        title: "实验",
        group: "项目",
        points: ["验证样本与训练数据存在交集。", "模型效果明显改善。"],
      },
    ],
    { stage: "日常实习", roles: ["大模型算法"], needs: [] },
  );
  const edit = { entry: 0, point: 1, action: "改为仅反映训练样本上的表现。" };
  expect(readEdits([edit], packet)).toHaveLength(0);
  expect(
    readEdits([{ ...edit, action: "删去未经独立验证的泛化结论。" }], packet),
  ).toHaveLength(1);
});

it("区分选择依据和超参数的取值", () => {
 for(const [parameter,metric] of [["温度","最高分"],["学习率","最低损失"],["阈值","最高准确率"]]){
 const source="对比多组"+parameter+"，选择"+metric+"对应的配置。";
 expect(unsafeAdvice("在测试集遍历并选"+metric.slice(0,2)+parameter+"。",source)).toBe(true);
 expect(unsafeAdvice("选择"+metric+"对应的"+parameter+"。",source)).toBe(false);
 }
});
it("区分未披露与明确未执行的验证",()=>{
 const source="复现分块优化，未比较内置实现。";
 expect(unsafeAdvice("未做内置实现对照和正确性测试。",source)).toBe(true);
 expect(unsafeAdvice("未说明是否做过正确性测试。",source)).toBe(false);
 expect(unsafeAdvice("如果未做正确性测试，建议先验证。",source)).toBe(false);
 expect(unsafeAdvice("未做正确性测试。","尚未进行正确性测试。")).toBe(false);
});
it("允许原文中的延迟分位名称，不能从普通数值推导分位",async()=>{
 const {readNarrative}=await import("./synthesis");
 const packet=prepare([{id:"i",title:"调度",group:"项目",points:["固定 99 个请求，P95 首字延迟下降。"]}],{stage:"日常实习",roles:["AI Infra"],needs:[]});
 const data={headline:"你擅长调度优化",strength:"你用P95首字延迟验证调度效果。",improvement:"没有说明长请求的吞吐变化。"};
 expect(readNarrative(data,packet)).toBeTruthy();
 expect(readNarrative({...data,strength:data.strength.replace("95","99")},packet)).toBeUndefined();
});

it("保留实验事实，先做新验证才能改写方法",()=>{
 const packet=prepare([{id:"e",title:"检索",group:"项目",points:["随机切分后报告准确率。"]}],{roles:["搜广推算法"],stage:"日常实习",needs:[]});
 const edits=(action:string)=>readEdits([{entry:0,point:0,action}],packet);
 expect(edits("把随机切分改为按时间切分。")).toHaveLength(0);
 expect(edits("先按时间切分重新评估，再补充独立结果。")).toHaveLength(1);
 expect(edits("将随机切分的结果改为仅代表当前样本。")).toHaveLength(1);
});
