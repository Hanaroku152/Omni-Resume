import { batchPrompt } from "../src/eval/batchReview";


// Only synthetic text. The runner never reads a resume or a saved report.
const cases = [
  ["后端开发","为退款接口增加 Redis 短锁，锁过期后允许重试，因此保证任何情况下只退款一次。","在测试环境并发回放 200 次同一请求，未观察到重复扣款。"],
  ["Agent 开发","用 60 条工单调试工具调用提示，再在这批工单上测得 96% 成功率，证明可泛化到新客户。","为超时调用增加重试上限，并保留失败轨迹。"],
  ["前端开发","将图片改为按需加载，首屏 LCP 从 3 秒降到 1 秒。","优化前使用移动网络真机，优化后使用桌面浏览器本地缓存。"],
  ["AI Infra","实现连续批处理，单卡吞吐从 800 提升至 1200 token/s，推理延迟因此降低。","固定模型和输入长度，记录了 GPU 利用率。"],
  ["推荐算法","在离线回放中 NDCG@10 提升 4%，由此推算线上订单量已增加 4%。","使用按时间切分的曝光样本做对照，尚未上线。"],
  ["测试开发","新增支付回归用例，把超时后自动重跑成功计作首次通过，通过率达 99%。","保留每次请求和数据库状态快照。"],
  ["LLM 算法","将同一篇文档切成重叠窗口后随机划分训练集和测试集，测试准确率 94%，证明对未见文档有效。","固定随机种子，对比了两种学习率。"],
];
console.log(
  JSON.stringify(cases.map(([role,...points])=>[batchPrompt,JSON.stringify({role,entries:[{entry:0,title:role,points}]})])));
