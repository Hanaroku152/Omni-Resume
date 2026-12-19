// A common verb can occur in several domains. Disambiguate at the sentence
// level before counting a skill for either job fit or employment.
const algorithmData = /训练|测试集|数据集|语料|标注|样本|特征|曝光|偏好对|去污染|污染检测|缺失值|同源隔离|模型|微调|预训练/;
const ranking = /搜广推|推荐(?:系统|模型|算法|排序|策略|效果|场景)|搜索(?:排序|相关性|算法|广告)|广告(?:排序|算法|预估)|精排|粗排|多路召回|负采样|双塔|点击率|转化率|\b(?:CTR|CVR|GAUC|NDCG|AUC)\b|特征交叉|多目标学习/i;
const agent = /Agent|智能体|工具(?:执行|路由|调用|重试|编排|选择|超时|权限|参数校验|失败恢复)|MCP|RAG\b|LLM|大模型|提示词|Prompt|上下文裁剪|函数调用|function calling|tool use|记忆压缩|检索增强|向量召回|混合检索/i;
const infra = /分块预填充|令牌预算|推理(?:系统|引擎|服务|调度|加速|优化)|训练(?:框架|集群|平台)|多卡|并行训练|分布式训练|显存|算子|GPU|CUDA|NCCL|RDMA|KV\s*Cache|vLLM|Prefill|Decode|张量并行|通信重叠|FSDP|DeepSpeed|AllReduce|NVLink|Triton|SGLang|TensorRT|分布式推理|训练加速|PD\s*分离/i;
const llm = /预训练|后训练|大模型训练|指令(?:微调|模型)|微调|LoRA|SFT|DPO|GRPO|RLHF|奖励模型|偏好对|语料|蒸馏|训练.{0,8}(?:大模型|LLM)|(?:LLM|大模型).{0,12}(?:消融|评测集|去污染|训练|对齐)/i;
const test = /测试平台|测试框架|测试调度|自动化(?:接口|回归|集成|端到端|单元|UI)?测试|测试自动化|回归平台|测试用例|用例(?:设计|生成|初始化)|故障注入|流量回放|质量门禁|契约测试|测试替身|测试数据|边界值|等价类|断言|缺陷(?:复现|定位)|失败归因|误报率|录制回放/;
const web = /分帧测量|滚动回流|同步回流|可视区|掉帧率|React|Vue|DOM|浏览器|前端|首屏|虚拟列表|键盘导航|渲染|交互|界面|页面|组件|LCP|CLS|INP|代码分割|分包|跨端|WebView/i;
const server = /服务端|后端|后台研发|接口|服务(?!商|器型号)|网关|数据库|幂等|事务|消息队列|异步投递|Redis|MySQL|Spring|Kafka|限流|持久化|条件(?:更新|写入|扣减)|乐观锁|版本号.{0,10}(?:并发写|更新冲突|写入冲突|扣减)|多版本存储|分片上传|索引优化|熔断|分布式锁|连接池|并发写|异步采集|业务逻辑|增删改查|CRUD|(?:实现|开发|设计|提供).{0,8}API/i;

function serverAction(text:string) {
  // Exercising or calling an API is distinct from implementing it.
  const implemented = text
    .replace(/接口(?:自动化|回归|契约|性能|集成|单元)?测试|测试接口|桩服务|服务端测试/g, "")
    .replace(/(?:调用|接入|对接|封装调用).{0,10}?(?:API|接口)/gi,"")
    .replace(/(?:外部|第三方|模型|推理|云|桩)服务/g,"");
  return server.test(implemented);
}

export function skillInContext(skill: string, sentence: string, role: string) {
  switch (skill) {
    case "服务开发": return serverAction(sentence);
    case "数据质量": return algorithmData.test(sentence);
    case "在线实验": return ranking.test(sentence) || /A\s*\/?\s*B\s*实验|随机分流|分桶实验/i.test(sentence);
    case "效果评测":
      return !/命中率/.test(sentence) || /召回率|评测|检索|推荐|重排|测试集|AUC|NDCG|任务成功率/i.test(sentence);
    case "任务编排":
    case "执行控制":
      return !/审批|工单流转|报销|业务工作流|订单状态机/.test(sentence) || agent.test(sentence);
    case "推理优化": return infra.test(sentence) || /推理|模型量化|量化模型/.test(sentence);
    case "召回排序": return !/数组排序|列表排序|按时间排序|排序字段|重排布局/.test(sentence) || ranking.test(sentence);
    case "模型训练":
      return role !== "大模型算法" || llm.test(sentence) || !ranking.test(sentence);
    default: return true;
  }
}

// Independent of the heading. A matching job title can support an
// implementation, but cannot turn an unrelated task into direct experience.
export function domainWork(role: string, text: string, exact: boolean) {
  switch (role) {
    case "后端开发": return serverAction(text);
    case "Agent 开发":
      if (agent.test(text) && /工具|编排|调用预算|上下文|评测|MCP|工作流|执行|记忆|检索|召回|RAG|路由|接收任务|验证结果|断点恢复|结构化输出|意图校验|tool use|function calling/i.test(text)) return true;
      return exact && /工作流|断点恢复|任务调度|评测集|判分规则|自动化评测/.test(text) &&
        skillInContext("任务编排",text,role);
    case "前端开发": return web.test(text);
    case "AI Infra": return infra.test(text) && /调度|显存|吞吐|算子|量化|编译|并行|通信|批处理|缓存|KV|Prefill|解码|推理引擎|推理加速|内核|加速|负载|多卡|训练平台|FSDP|DeepSpeed|AllReduce|NVLink|Triton|分布式推理|训练加速|PD\s*分离/i.test(text);
    case "搜广推算法": return ranking.test(text) || exact && /特征|排序|召回|样本|模型训练|分桶实验/.test(text);
    case "测试开发": return test.test(text) || exact && /测试|缺陷|回归|用例|压测|复现/.test(text);
    case "大模型算法": return llm.test(text) || exact && /训练|消融|样本|数据集|基线|盲评|模型评测/.test(text);
    default: return undefined;
  }
}
