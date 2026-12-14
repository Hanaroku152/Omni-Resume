// Profile vocabulary and policies are independent of the editor and model provider.
export const profiles: Record<string, string[]> = {
  后端开发: ["服务开发", "数据存储", "可靠性"],
  "Agent 开发": ["任务编排", "工具调用", "上下文管理", "效果评测", "可靠性"],
  大模型应用: ["模型接入", "上下文管理", "效果评测"],
  前端开发: ["界面开发", "交互体验", "性能优化", "工程质量"],
  推荐算法: ["特征工程", "模型训练", "召回排序", "效果评测"],
  "AI Infra": ["推理优化", "性能优化", "可靠性"],
  大模型算法: ["模型训练", "实验设计", "效果评测", "数据质量"],
  科研岗位: ["研究方法", "实验设计", "效果评测", "研究复现"],
  基础架构: ["服务开发", "并发处理", "性能优化", "可靠性"],
  客户端开发: ["界面开发", "交互体验", "性能优化", "工程质量"],
  搜索广告: ["召回排序", "特征工程", "效果评测"],
  自然语言处理: ["模型训练", "实验设计", "效果评测"],
  计算机视觉: ["模型训练", "图像处理", "实验设计", "效果评测"],
  测试开发: ["工程质量", "可靠性"],
  嵌入式开发: ["硬件接口", "可靠性", "性能优化", "工程质量"],
  数据工程: ["数据存储", "数据管道", "数据质量", "可靠性"],
};
// Extra practice can illustrate a role, but only an explicit JD can require it.
const specialties: Record<string, string[]> = {
  后端开发: ["并发处理", "可观测性"],
  前端开发: ["可观测性"],
  基础架构: ["可观测性"],
  数据工程: ["可观测性"],
  测试开发: ["可观测性", "性能优化"],
  "AI Infra": ["分布式训练", "可观测性"],
  推荐算法: ["在线实验"],
  搜索广告: ["在线实验"],
  大模型应用: ["检索增强", "推理优化"],
  大模型算法: ["推理优化"],
  自然语言处理: ["检索增强"],
};
export const stages: Record<string, { hint: string; focus: RegExp }> = {
  首次实习: {
    hint: "用一个完整项目说明个人工作及验证方法。",
    focus: /实现|搭建|设计|验证|测试/,
  },
  日常实习: {
    hint: "说明接手任务后如何实现、联调和验证。",
    focus: /实现|联调|开发|交付|回归/,
  },
  暑期实习: {
    hint: "关注独立交付、技术取舍与成长潜力，不推断转正结果。",
    focus: /设计|独立|负责|验证|复盘/,
  },
  实习: {
    hint: "交代你亲自实现的部分，以及用什么用例验证。",
    focus: /实现|开发|编写|测试|验证|复现|逐题标注|回归用例|评测/,
  },
  应届校招: {
    hint: "补充从问题到交付的个人负责范围。",
    focus: /独立|负责|主导|交付|上线|部署/,
  },
  社招: {
    hint: "说明关键决策、约束条件和上线后的影响。",
    focus: /取舍|权衡|决策|成本|上线|业务|收益|迁移/,
  },
  转岗: {
    hint: "把原有工作的可迁移经验对应到目标岗位的具体任务。",
    focus: /复用|迁移|应用于|实践|落地|交付/,
  },
};
export const vocabulary: Record<string, RegExp> = {
  分布式训练: /多卡|并行训练|分布式训练|DeepSpeed|FSDP/i,
  实验设计: /消融|对照实验|基线|baseline|ablation/i,
  研究方法: /提出|假设|推导|研究方法|方法改进/,
  研究复现: /复现|开源代码|实验脚本|reproduce/i,
  图像处理: /图像|目标检测|分割|视觉|卷积/,
  硬件接口: /驱动|串口|GPIO|UART|I2C/i,
  服务开发:
    /业务逻辑|业务功能|增删改查|接口|服务端|(?:实现|设计|开发|提供).{0,8}API|Spring|后端|微服务/i,
  数据存储:
    /持久化|落库|数据读写|增删改查|数据库|MySQL|PostgreSQL|SQL|Redis|缓存|索引/i,
  并发处理: /并发|线程|异步|消息队列|MQ|Kafka|WebSocket/i,
  可靠性:
    /异常处理|错误处理|参数校验|输入校验|事务处理|回归用例|回归测试|重试|熔断|恢复|隔离|容灾|幂等|容错|降级|一致性|回滚/,
  可观测性:
    /可观测性|日志采集|日志追踪|服务监控|指标监控|链路追踪|分布式追踪|\bTrace\b|OpenTelemetry|链路跟踪|告警治理/i,
  任务编排: /编排|工作流|Workflow|DAG|任务调度/i,
  工具调用: /Tool Use|工具调用|MCP|Skill|function calling|tool calling/i,
  上下文管理: /上下文|记忆|Prompt Cache/i,
  效果评测: /评测|评估|评测集|benchmark|命中率|召回率|AUC|准确率/i,
  模型接入: /模型调用|大模型|LLM|OpenAI|模型接口/i,
  检索增强: /检索|RAG\b|Rerank|Embedding|向量|BM25/i,
  推理优化: /量化|推理|vLLM|KV Cache|Token/i,
  界面开发: /React|Vue|组件|前端|网页|页面/i,
  交互体验: /无障碍|响应式|交互|动效|可访问性/,
  性能优化: /耗时|性能|延迟|首屏|懒加载|体积/,
  工程质量: /单元测试|回归测试|构建|CI\/CD|自动化测试/,
  特征工程: /样本|特征工程|特征处理/,
  模型训练: /训练|微调|蒸馏|LoRA/i,
  召回排序: /召回|推荐|排序|重排/,
  在线实验: /灰度|AB 实验|A\/B|分流/i,
  数据管道: /ETL|数据管道|数仓|Flink|Spark/i,
  数据质量: /清洗|校验|去重|缺失值/,
};
export const policy = {
  version: "9.7",
  longLine: 120,
  bodyPt: 8.5,
  minLineRatio: 1.2,
  maxBold: 40,
  primary: 2,
  shared: 2,
  secondary: 1,
  must: 3,
  partial: 0.25,
};
export const tech = [
  "Java",
  "Go",
  "Python",
  "TypeScript",
  "JavaScript",
  "C++",
  "Rust",
  "SQL",
  "MySQL",
  "PostgreSQL",
  "Redis",
  "Spring Boot",
  "Spring",
  "Kafka",
  "RocketMQ",
  "Docker",
  "Kubernetes",
  "Linux",
  "Git",
  "React",
  "Vue",
  "Node.js",
  "Agent",
  "RAG",
  "MCP",
  "LangChain",
  "LLM",
  "Prompt",
  "PyTorch",
  "Flink",
  "Spark",
  "大模型",
  "可观测性",
  "链路追踪",
  "Trace",
  "OpenTelemetry",
  "在线实验",
  "分布式训练",
  "推理优化",
  "任务编排",
  "并发处理",
  "高并发",
  "分布式",
  "消息队列",
  "微服务",
  "数据库",
  "缓存",
  "检索",
  "模型训练",
  "模型评测",
  "工具调用",
  "工作流",
  "性能优化",
  "数据分析",
  "推荐算法",
  "机器学习",
  "深度学习",
  "前端开发",
  "后端开发",
  "单元测试",
];
function literal(word: string) {
  const escaped = word
    .replace(/[.*+?^$()|[\]\\]/g, "\\$&")
    .replace(/ /g, "\\s*");
  return new RegExp(
    /^[a-z]/i.test(word) ? "(?<![a-z0-9])" + escaped + "(?![a-z0-9])" : escaped,
    "i",
  );
}
export type Need = { label: string; bonus: boolean };
export function parseJD(text: string): Need[] {
  const result = new Map<string, Need>();
  let optional = false;
  for (const part of text.split(/[\n。；;]+/)) {
    if (/^\s*(任职要求|必备|岗位要求|岗位职责|加分项|优先条件)/.test(part))
      optional = /^\s*(加分项|优先条件)/.test(part);
    for (const piece of part.split(/[，,]/)) {
      const bonus = optional || /优先|加分|nice to have|preferred/i.test(piece);
      const hits = tech
        .map((t) => ({ t, m: literal(t).exec(piece) }))
        .filter((x) => x.m)
        .sort((a, b) => a.m!.index - b.m!.index || b.t.length - a.t.length);
      let end = -1,
        labels: string[] = [];
      for (const { t, m } of hits) {
        if (m!.index < end) continue;
        if (
          end >= 0 &&
          /^\s*(或是|或者|或|or|\/)\s*$/i.test(piece.slice(end, m!.index))
        )
          labels[labels.length - 1] += " 或 " + t;
        else labels.push(t);
        end = m!.index + m![0].length;
      }
      for (const label of labels)
        if (!result.has(label) || !bonus) result.set(label, { label, bonus });
    }
  }
  return [...result.values()];
}
export interface Target {
  tone?: import("./tone").Tone;
  stage: string;
  school?: boolean;
  roles: string[];
  needs: Need[];
}
export function blend(target: Target, includeSpecialties = false) {
  const map = new Map<
    string,
    {
      name: string;
      sources: string[];
      test: (text: string) => boolean;
      weight: number;
    }
  >();
  for (const [i, role] of target.roles.entries()) {
    for (const name of Object.hasOwn(profiles, role) ? profiles[role] : []) {
      const prev = map.get(name);
      if (prev) {
        prev.sources.push(role);
        prev.weight = policy.shared;
        continue;
      }
      map.set(name, {
        name,
        sources: [role],
        test: (t) => vocabulary[name].test(t),
        weight: i ? policy.secondary : policy.primary,
      });
    }
  }
  if (includeSpecialties) {
    for (const role of target.roles) {
      if (!Object.hasOwn(specialties, role)) continue;
      for (const name of specialties[role]) {
        const prev = map.get(name);
        if (prev) {
          if (!prev.weight) prev.sources.push(role);
        } else {
          map.set(name, {
            name,
            sources: [role],
            weight: 0,
            test: (t) => vocabulary[name].test(t),
          });
        }
      }
    }
  }
  for (const { label, bonus } of target.needs) {
    const name = label.trim();
    if (!name) continue;
    const key = name.toLowerCase(),
      prev = [...map.values()].find((v) => v.name.toLowerCase() === key);
    const terms = name
      .split(/\s*或\s*|\s+or\s+/i)
      .filter(Boolean)
      .map((term) =>
        term === "可观测性" ? vocabulary.可观测性 : literal(term),
      );
    const source = bonus ? "JD 加分" : "JD 要求";
    if (prev) {
      if (!prev.sources.includes(source)) prev.sources.push(source);
      if (!bonus) prev.weight = policy.must;
      continue;
    }
    map.set(name, {
      name,
      sources: [source],
      test: (t) => terms.some((r) => r.test(t)),
      weight: bonus ? 0 : policy.must,
    });
  }
  return [...map.values()];
}

export function inferTarget(lines: string[], documentName = ""): Target {
  const intent =
    lines
      .join("\n")
      .match(
        /(?:求职意向|求职方向|目标岗位|应聘岗位)\s*[:：]\s*([^|｜\n]+)/,
      )?.[1] ?? documentName;
  const roles = Object.keys(profiles)
    .map((name) => {
      const keyword = name.replace(/开发$/, "").trim();
      return { name, pos: intent.toLowerCase().indexOf(keyword.toLowerCase()) };
    })
    .filter((r) => r.pos >= 0)
    .sort((a, b) => a.pos - b.pos)
    .map((r) => r.name);
  const stage = /校招|应届/.test(intent)
    ? "应届校招"
    : /转岗/.test(intent)
      ? "转岗"
      : /社招/.test(intent)
        ? "社招"
        : /暑期|转正实习/.test(intent)
          ? "暑期实习"
          : /首次实习/.test(intent)
            ? "首次实习"
            : "日常实习";
  return { roles, stage, needs: [] };
}
