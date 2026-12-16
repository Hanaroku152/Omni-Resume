import { prepare } from "./judge";
export const cases = [
  [
    "后端开发",
    "为解决超时重试重复扣款，用唯一流水号和事务条件更新拦截重复请求",
    "重复扣款率",
  ],
  [
    "Agent 开发",
    "为避免工具重试重复发信，用调用令牌和执行日志恢复中断步骤",
    "重复发送率",
  ],
  [
    "前端开发",
    "为避免列表滚动触发同步回流，用元素高度缓存和分帧测量更新可视区",
    "掉帧率",
  ],
  [
    "AI Infra",
    "为避免长请求阻塞解码，用分块预填充和动态令牌预算调度批次",
    "请求超时率",
  ],
  [
    "推荐算法",
    "为消除曝光位置偏差，用逆倾向加权重训排序模型并截断极端权重",
    "排序错误率",
  ],
  [
    "测试开发",
    "为隔离并发用例污染，用独立命名空间和事务回滚清理测试数据",
    "用例误报率",
  ],
  [
    "大模型算法",
    "为抑制微调后的遗忘，用旧任务回放和分层采样调整训练集",
    "旧任务错误率",
  ],
];
export function sample(i: number) {
  const [role, method, metric] = cases[i];
  const base =
    "我独立实现了以下方案，" +
    method +
    "。在同一批一万条样本上回放，" +
    metric +
    "从8%降至2%。";
  const points = [
    base,
    "计划下季度实现以下方案，" + method + "，目标是" + metric + "降低75%。",
    "导师负责实现以下方案，" + method + "，我仅旁听评审。",
    "熟悉 " + role + "、Kafka、Redis、CUDA、RAG、Transformer、Kubernetes。",
    "为拥有9万 Stars 的仓库修改 README 拼写，PR 已合并。",
    "作为维护者，我主导修复并发缺陷，用版本号校验拒绝乱序写入；复现旧版覆盖问题，补充回归用例后通过，PR 已合并。",
    "我参与优化流程，" + metric + "降低75%。",
    base,
  ];
  return prepare(
    points.map((text, j) => ({
      id: String(j),
      group: j === 7 || j === 4 || j === 5 ? "开源经历" : "项目经历",
      heading: "示例模块" + j,
      title: "示例模块" + j,
      points: [text],
    })),
    { roles: [role], stage: "日常实习", needs: [] },
  );
}
