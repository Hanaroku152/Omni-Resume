// Profile vocabulary and policies are independent of the editor and model provider.
export const profiles: Record<string, string[]> = {
  后端开发: ["服务开发", "数据存储", "可靠性"],
  "Agent 开发": ["任务编排", "工具调用", "上下文管理", "效果评测", "可靠性"],
  大模型应用: ["模型接入", "上下文管理", "效果评测"],
  前端开发: ["界面开发", "交互体验", "性能优化", "工程质量"],
  推荐算法: ["特征工程", "模型训练", "召回排序", "效果评测"],
  "AI Infra": ["模型系统", "资源与通信", "性能优化", "可靠性"],
  大模型算法: ["模型训练", "实验设计", "效果评测", "数据质量"],
  科研岗位: ["研究方法", "实验设计", "效果评测", "研究复现"],
  基础架构: ["服务开发", "并发处理", "性能优化", "可靠性"],
  客户端开发: ["界面开发", "交互体验", "性能优化", "工程质量"],
  搜索广告: ["召回排序", "特征工程", "效果评测"],
  自然语言处理: ["模型训练", "实验设计", "效果评测"],
  计算机视觉: ["模型训练", "图像处理", "实验设计", "效果评测"],
  测试开发: ["工程质量", "可靠性", "缺陷定位", "测试设计"],
  嵌入式开发: ["硬件接口", "可靠性", "性能优化", "工程质量"],
  数据工程: ["数据存储", "数据管道", "数据质量", "可靠性"],
};
// Extra practice can illustrate a role, but only an explicit JD can require it.
export const specialties: Record<string, string[]> = {
  后端开发: ["并发处理", "可观测性","消息投递","容量治理"],
  前端开发: ["可观测性","渲染机制","构建优化","跨端兼容"],
  基础架构: ["可观测性"],
  数据工程: ["可观测性"],
  测试开发: ["可观测性", "性能优化","测试平台"],
  "AI Infra": ["推理优化", "分布式训练", "分布式推理", "显存管理", "高速网络", "算子编译", "可观测性"],
  推荐算法: ["在线实验","多目标学习","数据质量"],
  搜索广告: ["在线实验","多目标学习","数据质量"],
  "Agent 开发": ["检索增强","执行控制"],
  大模型应用: ["检索增强", "推理优化","执行控制"],
  大模型算法: ["推理优化","偏好对齐","训练效率"],
  自然语言处理: ["检索增强"],
};
export const stages: Record<string, { hint: string; focus: RegExp }> = {
  首次实习: {
    hint: "用一个完整项目说明个人工作及验证方法。",
    focus: /实现|搭建|设计|验证|测试/,
  },
  日常实习: {
    hint: "结合具体任务说明个人实现和验证过程，不预设团队分工。",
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
  模型系统: /推理(?:引擎|系统|服务|调度|优化)|模型(?:服务|部署|编译)|训练(?:平台|框架|系统|加速)|vLLM|SGLang|TensorRT|Prefill|Decode.{0,10}(?:调度|缓存|拉取)|KV\s*Cache|并行训练|分布式训练|FSDP|DeepSpeed|算子(?:开发|优化|融合)|LLM\s*Serving/i,
  资源与通信: /显存|多卡|跨机|内存池|通信开销|集合通信|并行策略|分片训练|RDMA|NVLink|NCCL|AllReduce|KV\s*(?:传输|缓存|卸载|Cache)|Token\s*预算|CUDA\s*Graph/i,
  显存管理: /显存|KV\s*(?:缓存|卸载|Cache)|Offload|PagedAttention/i,
  高速网络: /RDMA|NVLink|IBverbs|RoCE|GPUDirect/i,
  分布式推理: /分布式推理|多卡.{0,10}(?:推理|Serving|Prefill)|PD\s*分离|跨机\s*KV/i,
  算子编译: /算子(?:开发|融合|优化)|Triton|MLIR|TVM|CUDA\s*Graph/i,
  分布式训练: /多卡训练|并行训练|分布式训练|DeepSpeed|FSDP/i,
  实验设计: /消融|对照实验|基线|固定训练预算|留出集|独立评测集|baseline|ablation/i,
  研究方法: /提出|假设|推导|研究方法|方法改进/,
  研究复现: /复现|开源代码|实验脚本|reproduce/i,
  图像处理: /图像|目标检测|分割|视觉|卷积/,
  硬件接口: /驱动|串口|GPIO|UART|I2C/i,
  服务开发:
    /业务逻辑|业务功能|增删改查|接口|服务端|(?:实现|设计|开发|提供).{0,8}API|Spring|后端|微服务/i,
  数据存储:
    /多版本存储|条件更新|版本回退|逻辑删除|分片路由|数据建模|持久化|落库|数据读写|增删改查|数据库|MySQL|PostgreSQL|SQL|Redis|缓存|索引/i,
  并发处理: /并发|线程|异步|消息队列|MQ|Kafka|WebSocket/i,
  可靠性:
    /回归门禁|淘汰后.{0,8}重载|(?:规避|避免|解决).{0,26}(?:写冲突|资源耗尽|描述符耗尽)|异常处理|错误处理|参数校验|输入校验|事务处理|回归用例|回归测试|重试|熔断|恢复|隔离|容灾|幂等|容错|降级|一致性|回滚|版本回退|并发写入冲突|条件更新/,
  可观测性:
    /可观测性|日志采集|日志追踪|服务监控|指标监控|链路追踪|分布式追踪|\bTrace\b|OpenTelemetry|链路跟踪|告警治理/i,
  任务编排: /编排|工作流|Workflow|DAG|任务调度|动态路由|节点级检查点|任务状态机/i,
  工具调用: /Tool Use|工具调用|MCP|Skill|function calling|tool calling/i,
  上下文管理: /上下文|记忆|Prompt Cache/i,
  效果评测: /NDCG|盲评|任务成功率|评测|评估|评测集|benchmark|命中率|召回率|AUC|准确率/i,
  模型接入: /模型调用|大模型|LLM|OpenAI|模型接口/i,
  检索增强: /检索|RAG\b|Rerank|Embedding|向量|BM25/i,
  推理优化: /量化|推理|vLLM|Prefill|KV\s*Cache|Token/i,
  跨端兼容:/浏览器兼容|兼容性|小程序|跨端适配|WebView/i,
  消息投递:/消息顺序|重复消费|死信|消息积压|可靠投递|消费位点|消息队列/,
  容量治理:/容量规划|限流|扩容|降级|热点治理|负载均衡/,
  缺陷定位:/缺陷|复现|失败归因|误报|漏报|排障|根因|故障定位/,
  测试设计:/测试用例|断言|边界值|等价类|数据构造|用例设计|故障注入|流量回放|测试数据|用例初始化|成功判定标准|契约测试|测试替身/,
  测试平台:/测试平台|测试调度|环境隔离|质量门禁|录制回放|GUI\s*Agent/i,
  渲染机制:/增量渲染|虚拟列表|分帧|离屏绘制|重绘|重排布局/,
  构建优化:/Tree.Shaking|依赖图|代码分割|分包|构建耗时/i,
  多目标学习:/多任务|多目标|MMoE|LHUC|MMCN/i,
  偏好对齐:/奖励模型|偏好对|DPO|GRPO|RLHF/i,
  训练效率:/梯度累积|混合精度|梯度检查点|训练吞吐/,
  执行控制:/状态机|检查点|断点恢复|工具路由|人工接管/,
  界面开发: /浏览器|DOM|画布|虚拟列表|React|Vue|组件|前端|网页|页面/i,
  交互体验: /焦点管理|键盘导航|撤销栈|拖拽|虚拟滚动|无障碍|响应式|交互|动效|可访问性/,
  性能优化: /LCP|INP|CLS|帧率|长任务|耗时|性能|延迟|首屏|懒加载|体积|吞吐|带宽|TTFT|\bITL\b|P(?:95|99)/i,
  工程质量: /断言|测试平台|回归门禁|集成测试|单元测试|回归测试|构建|CI\/CD|自动化测试/,
  特征工程: /负采样|负样本|特征交叉|样本|特征工程|特征处理|特征组装|曝光偏差|时间切分/,
  模型训练: /SFT|DPO|GRPO|训练|微调|蒸馏|LoRA/i,
  召回排序: /召回|推荐|排序|重排/,
  在线实验: /灰度|AB 实验|A\/B|分流/i,
  数据管道: /ETL|数据管道|数仓|Flink|Spark/i,
  数据质量: /清洗|校验|去重|缺失值|同源隔离|污染检测|去污染|按来源切分/,
};
export const policy = {
  version: "12.17",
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
  "CUDA", "RDMA", "NCCL", "KV Cache", "vLLM", "SGLang", "TensorRT", "Triton", "分布式推理", "显存管理",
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
export type Need = { label: string; bonus: boolean; semantic?: boolean; duty?: boolean };
const exempt = /非必要|不作为必备|不需要有|不作要求|不(?:作(?:为)?硬性要求|要求|需要|强制|限制|限|必掌握)|无需|无须|非必[需须备]|不做要求|not required|no need/i;
const preferred = /优先|加分|更佳|更好|有则更好|可选|非硬性|nice to have|preferred|optional/i;
export function jdClauses(text:string) {
  let optional=false;
  return text.split(/[\n。；;]+/).flatMap(part=>{
    if(/^\s*(任职要求|必备|岗位要求|岗位职责|加分项|优先条件|基本要求|必须|必需)/.test(part))
      optional=/^\s*(加分项|优先条件)/.test(part);
    return part.split(/[，,]|但(?=需|须|要求|必须)|(?=不要求|无需|无须|不需要|不强制)/).map(piece=>({
      piece,excluded:exempt.test(piece),bonus:optional||preferred.test(piece)
    })).filter(x=>x.piece.trim());
  });
}
// Publication is a requirement about the role, not a literal technology to
// search for in every project. Keep the user's optional/removed chip authoritative.
export function researchRequirement(text: string) {
  return !exempt.test(text) && !/不限论文|论文不限|非必需|无论文要求|不看论文|不以论文|无需发表|无发表要求|不必发表/.test(text) &&
    /(?:发表|录用|接收|一作|第一作者|顶会|顶刊|要求|具备|至少).{0,14}论文|论文.{0,10}(?:发表|录用|一作|成果)|科研(?:经历|经验|成果|能力|工作)|原创研究|学术研究|(?:publish(?:ed)?|first.author).{0,20}papers?/i.test(text);
}
export function parseJD(text: string): Need[] {
  const result = new Map<string, Need>();
  for (const {piece,bonus,excluded} of jdClauses(text)) {
      if(excluded)continue;
      if (researchRequirement(piece)) {
        const label = piece.trim();
        if (!result.has(label) || !bonus) result.set(label, {label, bonus, semantic:true});
      }
      const hits = tech
        .map((t) => ({ t, m: literal(t).exec(piece) }))
        .filter((x) => x.m)
        .sort((a, b) => a.m!.index - b.m!.index || b.t.length - a.t.length);
      let end = -1,
        labels: string[] = [];
      for (const { t, m } of hits) {
        if (m!.index < end) continue;
        const gap=piece.slice(end,m!.index);
        if(end>=0 && !gap.trim() && (
          (t==="数据库" && /MySQL|PostgreSQL|Redis/i.test(labels.at(-1)!)) ||
          (t==="缓存" && labels.at(-1)==="Redis"))) continue;
        if (
          end >= 0 &&
          /^\s*(或是|或者|或|or|\/|／)\s*$/i.test(piece.slice(end, m!.index))
        )
          labels[labels.length - 1] += " 或 " + t;
        else labels.push(t);
        end = m!.index + m![0].length;
      }
      if(labels.length>1 && /任选其一|至少一种|任意一种|任选一种/.test(piece)) labels=[labels.join(" 或 ")];
      for (const label of labels)
        if (!result.has(label) || !bonus) result.set(label, { label, bonus });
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
// A named language is a stack preference. JVM internals, CUDA kernels and
// other specialist requirements remain independent competency checks.
export function languageOnly(label: string) {
  return label.split(/\s*(?:或|\/|、|\bor\b)\s*/i)
    .every(term=>/^(?:Java|Go(?:lang)?|Python|JavaScript|TypeScript|JS|TS|C\+\+|C#|C|Rust|Kotlin|Swift|Scala|PHP|Ruby)$/i.test(term.trim()));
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
  for (const { label, bonus, semantic, duty } of target.needs) {
    const name = label.trim();
    if (!name || researchRequirement(name)) continue;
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
      if (!bonus && (!semantic || duty)) prev.weight = policy.must;
      continue;
    }
    map.set(name, {
      name,
      sources: [source],
      test: (t) => terms.some((r) => r.test(t)),
      weight: bonus || (semantic && !duty) ? 0 : policy.must,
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
  const normalized = intent.replace(/搜广推(?:算法)?|广告算法|排序算法/g,"推荐算法")
    .replace(/LLM\s*算法/gi,"大模型算法").replace(/测开|质量工程|SDET/gi,"测试开发")
    .replace(/AI\s*Infra|推理系统|推理引擎/gi,"AI Infra");
  const roles = Object.keys(profiles)
    .map((name) => {
      const keyword = name.replace(/开发$/, "").trim();
      return { name, pos: normalized.toLowerCase().indexOf(keyword.toLowerCase()) };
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
          : "日常实习";
  return { roles, stage, needs: [] };
}
