// Entirely fictional. Identical text across structured, text-layer and OCR inputs.
export const fields = [
  [
    "后端开发",
    "预约服务",
    "实现带版本号的库存条件扣减",
    "冲突率",
    "按流水号校验重复预约",
  ],
  [
    "Agent 开发",
    "行程助理",
    "设计工具超时后的订单查询与补偿",
    "重复调用率",
    "在授权撤销后拦截写入工具",
  ],
  [
    "前端开发",
    "航线看板",
    "实现分帧测量与元素高度复用，减少滚动回流",
    "掉帧率",
    "恢复弹窗关闭后的键盘焦点",
  ],
  [
    "AI Infra",
    "推理集群",
    "实现分块预填充，按令牌预算调度解码请求",
    "排队超时率",
    "按序列长度分组复用显存",
  ],
  [
    "推荐算法",
    "书目排序",
    "设计双塔召回的曝光负采样策略",
    "漏召率",
    "按曝光时点截断历史特征",
  ],
  [
    "测试开发",
    "结算回归",
    "设计乱序回放和重复入账断言",
    "误报率",
    "注入链路超时并核对最终流水",
  ],
  [
    "大模型算法",
    "表单识别",
    "实现按文档来源分组的指令微调和消融实验",
    "字段错误率",
    "构造未见模板的独立评测集",
  ],
];
export function fixture(i: number) {
  const [role, title, method, metric, secondary] = fields[Math.floor(i / 12)];
  const index = i % 12;
  const job = "澄岸科技 | " + role + "实习生";
  const first = "我独立" + method + "。";
  const proof = "在相同负载下对照，" + metric + "从9%降至3%。";
  const cases = [
    ["工作经历", job, first + proof],
    ["Professional Experience", "澄岸科技 | Engineering Intern", first + proof],
    ["实习与项目经历", title + " | 个人项目", first + proof],
    ["工程实践", title, "团队负责基础环境。" + first + proof],
    ["个人作品", title, first + proof + "后续计划增加告警。"],
    ["项目经历", title, "团队负责" + method.slice(2) + "，我仅旁听了评审。"],
    [
      "项目经历",
      title,
      "计划" + method + "，目标是将" + metric + "降至1%，尚未开始。",
    ],
    [
      "开源贡献",
      title + " | 上游开源贡献",
      "我为上游仓库" + method + "，PR #73 已合并，尚未上线。",
    ],
    ["项目经历", title, first + proof + "同时内存占用从4GB增加至6GB。"],
    ["实习经历", "澄岸科技 | 派驻客户美团 | " + role + "实习生", first + proof],
    ["项目经历", title, first + "已在沙箱完成回归，尚未上线。"],
    [
      "项目经历",
      title,
      first + proof,
      "我负责" + secondary + "，尚未验证效果。",
    ],
  ];
  const [group, heading, ...points] = cases[index];
  return { role, group, heading, points, method, proof, index };
}
