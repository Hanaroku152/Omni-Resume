// For matching only. Keep original points for citations and editor anchors.
const pending =
  /(?:尚未|并未|还未|没有|未能|无法|未)(?=完成|实现|使用|接入|采用|通过|提交|发布|部署|交付|落地|上线|验证|测试|压测|复测|实测|达到|提升|降低)|(?:计划|准备|拟|将要|待)(?=\s*(?:降低|提升|将|基于|通过|采用|使用|实现|接入|完成|引入|提交|发布|部署|交付|上线|验证|测试|压测|复测))|(?:预计|预期(?!行为|结果一致)|目标(?:是|为|达到|提升|降低)|旨在|有望|希望|力争)|(?:plan(?:ning)? to|not yet|never deployed)\b/i;
const failed =
  /(?:压测|测试|验收|验证|上线|发布|交付)(?:尚未通过|未通过|失败(?!重试|回滚|恢复|补偿|处理|降级)|未完成|中止)/;
export function asserted(text: string) {
  return text
    .split(/([，。；;！？\n]|,(?!\d)|但(?:是)?|然而)/)
    .map((part) => {
      const failure = part.search(failed);
      const i = part.search(pending);
      return part.slice(
        0,
        Math.min(...[failure, i].filter((n) => n >= 0), part.length),
      );
    })
    .join("");
}

const bareTest =
  /(?:回归|集成|负载|单元|端到端)?(?:测试|用例|压测|验收)(?:全部|均|已)?通过|通过\s*(?:全部|\d+\s*[项条个组]?)?\s*(?:回归|单元|集成|端到端|负载)?(?:测试|用例|压测)(?!工具|环境|平台|脚本|框架|数据)/;
const outcome =
  /上线(?!前|计划|流程|准备)|交付(?!计划|流程)|落地|发布(?!计划|流程|订阅|通知|消息|事件)|故障注入验证|回放验证|支撑.{0,15}(?:选型|最终选择)|(?:新增|编写|补充).{0,8}回归用例|验证.{1,12}(?:通过|成功)|(?:提升|降低|减少|缩短|降至|达到|增至|延迟为|命中率|实测|吞吐量|QPS|TPS|P(?:50|90|95|99)).{0,8}\d|(?:从|由)\s*\d[^，。；]{0,24}(?:至|到)\s*\d|deployed|reduced/i;
export function hasOutcome(text: string) {
  const claim = asserted(text);
  return outcome.test(claim) || bareTest.test(claim);
}

// Distinguish a bare test status from an observable outcome.
export function substantiated(text: string) {
  const claim = asserted(text);
  return (
    outcome.test(claim) ||
    (bareTest.test(claim) &&
      /\d+\s*[条个组项]|(?:场景|验证|覆盖|模拟|断网|重启|超时后|重复请求|故障注入)/.test(
        claim,
      )) ||
    /(?:模拟|复现|回放|验证|断网|重启|超时后|重复请求|故障注入).{0,32}(?:不再|未再|只生成|仅生成|只写入|仅写入|自动恢复|恢复正常|无重复|未丢失)/.test(
      claim,
    )
  );
}
