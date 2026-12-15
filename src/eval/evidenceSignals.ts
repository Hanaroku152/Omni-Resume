import { asserted } from "./claims";

// A parallel algorithm alone is not a claim about concurrent writes or recovery.
export function riskScenario(point: string) {
  const text = asserted(point);
  if (
    /并发写|写冲突|消息队列|跨实例|重复提交|异步任务|资源耗尽|重复投递/.test(
      text,
    )
  )
    return true;
  return (
    /高并发|分布式/.test(text) &&
    !/分布式(?:训练|推理)|并行计算|多卡推理|算子并行/.test(text)
  );
}

export const prevention =
  /(?:防止|规避|解决|消除|避免).{0,26}(?:冲突|耗尽|竞争|死锁|泄漏|重复写)|(?:租约|版本号|互斥锁|原子操作).{0,24}(?:保护|校验|互斥|隔离)|(?:显存|缓存)淘汰后.{0,8}重载|性能回归门禁/;
export const mechanism =
  /(?:基于|使用|引入).{1,18}(?:租约|互斥锁|版本号|信号量).{1,28}(?:规避|保护|防止|避免|限制)|(?:按|根据|基于).{2,24}(?:分配|调度|分摊|分桶|路由|卸载|切分)|(?:抽象|复用|合并|接入|直写).{1,24}(?:接口|连接|内存|拷贝|引擎)|(?:批量|异步|并行).{1,18}替代.{2,30}|将.{2,24}(?:卸载至|绑定到|拆成|映射到).{2,24}/;

export function missingBenchmarkContext(point: string) {
  const text = asserted(point);
  const missing: string[] = [];
  if (
    !/并发|连接|负载|请求量|用户数|每秒发送|单流|[0-9]+\s*(?:路|[kKmM]?\s*tokens?|QPS|TPS)|(?:百|千|万|亿)级\s*(?:key|请求)/i.test(
      text,
    )
  )
    missing.push("测试负载");
  if (
    !/单机|双机|多机|集群|\d+\s*核|机器|实例|(?:\d+\s*[×x*]\s*)?(?<![a-z0-9])(?:[HABLV]\d{2,3}|RTX\s*\d{4}|MI\d{3}|昇腾\s*\d{3})(?:[SX])?(?![a-z0-9])|(?:测试|运行)环境[：:为]\s*\S|(?:CPU|GPU)\s*(?:集群|型号|服务器)/i.test(
      text,
    )
  )
    missing.push("运行环境");
  return missing;
}
