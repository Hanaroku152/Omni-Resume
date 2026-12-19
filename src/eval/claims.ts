// For matching only. Keep original points for citations and editor anchors.
const pending =
  /(?:尚未|并未|还未|没有|未能|无法|未)(?=升|降|完成|实现|使用|接入|采用|通过|提交|发布|部署|交付|落地|上线|验证|测试|压测|复测|实测|达到|提升|降低)|(?:计划|准备|拟|将要|待|拟于下月)(?=\s*(?:降低|提升|将|基于|通过|采用|使用|实现|接入|完成|引入|提交|发布|部署|交付|上线|验证|测试|压测|复测))|(?:预计|预期(?!行为|结果一致)|目标(?:是|为|达到|提升|降低)|旨在|有望|希望|力争)|(?:plan(?:ning)? to|not yet|never deployed)\b/i;
const failed =
  /(?:压测|测试|验收|验证|上线|发布|交付)(?:尚未通过|未通过|失败(?!重试|回滚|恢复|补偿|处理|降级)|未完成|中止)/;
// Restrict the exclusion to a clause so the candidate's own work survives
// alongside a mentor's decision or a proposal. Keep citations on the original.
const unsupported =
  /(?:技术栈|相关技能|技术选型列表)[：:]|(?:未曾|未|没有|并非|不曾|不|尚未)(?:由我|由本人|本人|我)?(?:涉及|参与|担任|主导|独立|负责|牵头|引入|掌握|用过|开展|执行|做过|承担|使用|配置|做|实现|采用|支持过)|(?:后续|未来|准备|计划|拟于|拟在|打算|考虑)(?:在下个版本|于近期|进一步|将|再|尝试|增加|添加|加入|学习|开展|优化|支持|设计|接入|实现|使用|开发|引入|完成|负责|做|部署|上线|测试)|(?:仅|只|正在|自学)?(?:学习了|了解了|接触过|听说过)|(?:[：:])\s*(?:熟悉|了解|学习|掌握)(?!率)|(?:未合并|未合入|未被采纳|尚待合并|未验证|未测试|未上线|未交付|未落地|未曾负责|不属于我的工作|并非我负责|并非我主导|尚无计划|预计完成)/;
const otherActor =
  /(?:研发人员|开发人员|研发同学|开发同学|研发|导师|同事|组长|其他人|团队成员|他人|团队|小组|带教|架构师)(?:来|共同|独立|主要|最终|全程)?(?:负责|主导|牵头|设计|实现|完成|开发|上线|部署|交付|取得|达成)|(?:由|交给)(?:导师|同事|团队|他人|组长)/;
export function unconfirmed(text:string) {
  return pending.test(text) || failed.test(text) ||
    /未(?:获|任|曾|入|达|开始|合并|接收|录用|执行|实测|复现|做|经|能)|无权|并非|不再(?:任职|在岗|担任)|离职|拟(?:任|获|于)|计划|待上线|not |pending/i.test(text);
}
// A result without its own subject inherits the preceding actor. Keep
// source point indexes intact while separating an explicit hand-off.
const foreignTask = /^(?:由)?(?:团队|导师|同事|他人|队友)(?:主要|独立|全程)?(?:负责|完成|主导|实现|开发|设计|验证|上线|部署|交付|取得)/;
const selfTask = /本人|我(?!们|仅旁听|仅观摩|未参与)|个人(?:负责|完成|独立|承担|实现)/;
export function actorClaims(text: string) {
  const parts: string[] = [];
  let foreign = false;
  for (const sentence of text.split(/(?<=[。；;])/)) {
    const clause = sentence.trimStart();
    if (foreignTask.test(clause)) foreign = true;
    if (foreign && !selfTask.test(clause)) continue;
    const resumed = foreign;
    foreign = false;
    if (resumed || !parts.length || /^(?:后续计划|未来计划|下一步计划)/.test(clause))
      parts.push(sentence);
    else parts[parts.length - 1] += sentence;
  }
  return parts;
}

// Keep attribution and completion scope across commas. A new sentence or
// an explicit subject/status transition starts a separate claim.
export function claimScope(text: string) {
  let excluded = false;
  return text
    .split(/([。！？；;\n]|[，,](?!\d))/)
    .map((part) => {
      if (/^[。！？；;\n]$/.test(part)) {
        excluded = false;
        return part;
      }
      if (/^[，,]$/.test(part)) return part;
      const self =
        /(?:本人|我(?!们)|个人(?:独立|负责|只做|承担|完成|实现)|实际已|目前已|已经完成|现已|已完成|已实现|已交付|已验证|已上线|已通过)/;
      const change = part.search(self);
      if (excluded && change < 0) return "";
      if (excluded) part = part.slice(change);
      excluded = false;
      const start = part.search(
        /(?:研发人员|开发人员|研发同学|开发同学|研发|导师|带教|架构师|其他人|他人|同事|团队成员|组长|团队|小组)(?:来|共同|独立|主要|最终|全程)?(?:负责|主导|牵头|设计|实现|完成|开发|上线|部署|交付|取得|达成)|(?:尚未|还未|并未|未能|没有)(?:完成|实现|开展|执行|进行|验证|压测|开始|交付)|(?:计划|打算|拟于|预计|准备|拟将|将要|将会|拟(?=负责|开发|改造|搭建|参与|训练))\s*(?:负责|主导|参与|协助|设计|开发|搭建|构建|优化|训练|微调|改造|编写|接入|部署|上线|发布|交付|落地|为降低|为提升|为解决|在|于|下|明|开展|执行|进行|压测|部署|实现|引入|改用|采用|完成|验证|将)/,
      );
      if (start < 0) return part;
      const next = part.slice(start + 1).search(self);
      if (next >= 0) return part.slice(0, start) + part.slice(start + 1 + next);
      excluded = true;
      return part.slice(0, start);
    })
    .join("");
}

// Distinguish a measured optimum from the parameter that produced it.
// Missing evidence is not evidence that a specific check was skipped.
export function unsupportedInference(statement: string, source: string) {
  const parameter =
    /(?:选取?|取|采用|使用)(?:了)?(?:最高|最低|最大|最小)(?:的)?(温度(?:系数)?|学习率|阈值|批量大小|并发度|权重|采样率|参数值)/g;
  const optimum =
    /(?:最高|最低|最大|最小)(?:的)?(?:分|得分|准确率|损失|误差|收益|通过率|F1|AUC|召回率)|(?:得分|分数|准确率|损失|误差|F1|AUC)(?:最高|最低|最大|最小)/i;
  if (optimum.test(source)) {
    for (const match of statement.matchAll(parameter)) {
      if (source.includes(match[1]) && !source.includes(match[0])) return true;
    }
  }
  const absent =
    /(?:尚未|没有|未)(?:做过|做|进行过|进行|开展|执行|完成)([^，。；！？\n]{0,18}?(?:测试|评测|验证|压测|回归|消融|对照|实验|审查|复测))/g;
  for (const m of statement.matchAll(absent)) {
    if (
      /(?:若|如|如果|假如|如果你|若你|是否|可能|无法判断是否)$/.test(
        statement.slice(0, m.index),
      )
    )
      continue;
    const tail = statement
      .slice(m.index! + m[0].length)
      .match(
        /^(?:与|和|及|、)([^，。；！？\n]{1,12}?(?:测试|评测|验证|压测|回归|消融|对照|实验|审查|复测))/,
      );
    for (const check of [m[1], tail?.[1]]) {
      if (!check) continue;
      if (
        !source
          .split(/[，。；！？\n]/)
          .some(
            (part) =>
              /(?:尚未|还没|未做|未完成|未进行|未开展|没有|未执行|未验证|未比较|未测试|暂未|未用|未对)/.test(
                part,
              ) && part.includes(check),
          )
      )
        return true;
    }
  }
  return false;
}

// Treat proposals, third-party work and results with a limited scope as
// constraints on generated advice, including rewrites with no draft.
// A combined result supports the whole change. Ask for component attribution
// only where the writer actually claims separate gains or a single cause.
export function unsupportedSplit(message: string, source: string) {
  if (!/(?:拆分|分开|分别|分项|独立|各自|逐项|区分).{0,14}(?:收益|增益|提速|贡献|提升幅度|耗时占比)|各(?:环节|模块|项改动|项优化).{0,6}(?:贡献|收益)/.test(message)) return false;
  if (/个人|本人|团队分工|队友|合作者|统计口径|计时起点|测量范围|端到端范围/.test(message)) return false;
  const outcomes = source.split(/[。；\n]/).filter(t =>
    /\d/.test(t) && /时延|耗时|延迟|提速|吞吐|性能|成本|提升|降低|缩短|下降|减少|提高|降至|准确率|成功率|召回|通过率|显存|帧率|LCP|AUC|TTFT/i.test(t));
  return outcomes.length > 0 && !outcomes.some(t =>
    /(?:分别|各自)(?:带来|贡献|提升|降低|节省|缩短|减少|优化|提速)|贡献了|归因于|仅靠|单靠|独立带来|完全来自|得益于|仅通过|单项增益|单独提升|消融实验/.test(t));
}

export function unsafeAdvice(message: string, source: string) {
  if (unsupportedSplit(message, source)) return true;
  const limited =
    /尚未|未曾|未上线|未合并|未发布|待验证|目标|计划|拟于|预计|准备|打算|拟在|暂无|未完成|预期|未交付|未部署|未落地|评审中/.test(
      source,
    );
  const other = otherActor.test(source) || /协助|配合|参与|仅负责/.test(source);
  return message.split(/[。！？；;\n]/).some((sentence) => {
    const request = sentence.replace(
      /(?:不要|不得|不能|避免|切勿|不应|不可|禁止|不宜|勿)(?:将|把)?[^，,；。]*/g,
      "",
    );
    if (unsupportedInference(request, source)) return true;
    // Reject widening a bounded observation or reversing a measured trade-off.
    const rewrite =
      /(?:改写?为|写成|表述为|改成|宣称|强调|写为|标为|描述为|直接写)/.test(
        request,
      );
    if (
      rewrite &&
      !/(?:尚未|不能|无法|不代表|未验证|并非|不等于|不适用|缺少|没有证据)/.test(
        request,
      ) &&
      ((/(?:未发布到生产|未上线|仅在沙箱|线上.{0,5}未启动|尚未上线)/.test(
        source,
      ) &&
        /(?:已上线|线上实测|生产环境已|线上实际)/.test(request)) ||
        (/(?:其他|其余).{0,8}未测试|仅在单一/.test(source) &&
          /全机型|所有设备|各类机型|所有机型/.test(request)) ||
        (/(?:同一|同批|这\s*\d+\s*条).{0,12}(?:再次评测|复测|调参)/.test(
          source,
        ) &&
          /泛化能力强|独立测试集|新业务也|陌生业务也/.test(request)) ||
        (/(?:研发|开发|同事|导师)(?:人员|同学)?负责修复/.test(source) &&
          /(?:本人|独立|我|主导).{0,6}修复/.test(request)) ||
        (/(?:P99|尾延迟)[^，。；]{0,22}(?:升至|增至|上升)/i.test(source) &&
          /(?:尾延迟|P99).{0,8}(?:降低|下降|改善)|延迟和吞吐均改善/i.test(
            request,
          )))
    )
      return true;
    if (
      /(?:重叠|交集|混入|泄漏|泄露|污染)/.test(source) &&
      !/(?:全部|所有|完全|均已|每个|每条).{0,12}(?:重叠|来自训练|用于训练|参与训练|包含在训练)/.test(
        source,
      ) &&
      /(?:只|仅)(?:能)?(?:说明|反映|代表|证明).{0,8}训练(?:集|样本|数据)(?:内|上|中|的)|(?:测试|评测|验证)(?:集|样本|数据).{0,8}(?:全部|完全|都|均).{0,6}(?:重叠|参与训练|来自训练|用于训练)/.test(
        request,
      )
    )
      return true;
    if (
      limited &&
      /(?:改写?为|改写?成|写成|表述为|包装成|替换为|换成|写为|直接写|调整为|改述为|标注为|标明为|标为|应呈现|直接给出).{0,14}(?:进行中|已|实际|实测|最终|完成|实现|上线|验证结果|达成|取得|交付|落地|合并)|(?:删除|删去|去掉|移除|省略).{0,6}[“「]?(?:尚未|未上线|未合并|计划|预期|目标|预计)[”」]?(?:字样|二字|等限定|等表述|限定|措辞|$)/.test(
        request,
      )
    )
      return true;
    if (
      other &&
      /(?:写成|改为|强调|突出|改成|写为|改写为).{0,8}(?:独立|主导|牵头|全权)/.test(
        request,
      ) &&
      !/本人主导|独立完成|独立设计/.test(asserted(source))
    )
      return true;
    return (
      /(?:未上线|尚未发布|尚未上线|未投产)/.test(source) &&
      /(?:补充|交代|补上|补|未说明|说明|明确).{0,6}(?:上线|发布|投产)(?:或使用)?(?:状态|情况|与否)/.test(
        request,
      )
    );
  });
}

// Only a held-out dataset may qualify a negative participation clause.
// Keep "我未参与训练" as a denial, even when the quote starts after it.
export function heldOutSamples(text: string) {
  return text.replace(
    /未参与(?=(?:调试|调参|训练|微调)的(?:留出|独立|外部|测试|验证|超时|失败|历史|真实|回放)?(?:样本|数据|用例|语料|轨迹|任务集|测试集))/g,
    "独立于",
  );
}

export function asserted(text: string) {
  return claimScope(text)
    .replace(
      /(?:计划|打算|拟于|预计|准备)(?:开展|执行|进行|验证|压测|测试|将|在|引入|加入|增加|采用|使用|实现|完成|开发|支持|上线|部署|于|下|明)[^。；！？;\n]*?(?=[。；！？;\n]|[，,](?:但|目前已|已完成|我已)|$)/g,
      "",
    )
    .split(/([，。；;！？\n]|,(?!\d)|但(?:是)?|然而)/)
    .map((part) => {
      const actor = part.search(otherActor);
      if (actor >= 0) {
        const self = part
          .slice(actor)
          .search(/(?:本人|而我|我则|我主要|我负责|我参与|我实现|我只|我仅)/);
        part =
          part.slice(0, actor) + (self < 0 ? "" : part.slice(actor + self));
      }
      const stop = part.search(unsupported);
      if (stop >= 0) part = part.slice(0, stop);
      const failure = part.search(failed);
      const i = part.search(pending);
      return part.slice(
        0,
        Math.min(...[failure, i].filter((n) => n >= 0), part.length),
      );
    })
    .join("");
}

// Observable behavior is a delivery, not evidence of adoption or a benchmark.
export function singleWriteSync(point: string) {
  const text = asserted(point);
  return (
    /(?:只写|仅写|单写|只需写入|仅需写入)/.test(text) &&
    /(?:订阅|监听|消费|捕获).{0,24}(?:binlog|变更日志|变更事件)|\bCDC\b/i.test(
      text,
    )
  );
}

export function observableDelivery(point: string) {
  const text = asserted(point);
  return (
    (singleWriteSync(text) &&
      /(?:同步|更新|刷新|失效|写入).{0,12}(?:缓存|Redis)/i.test(text)) ||
    /(?:点击|选中|提交|上传|断开|重连|重新打开|再次访问)[^。；]{1,28}(?:跳转|高亮|自动恢复|返回|展示|显示|复用|仅重传|可下载)[^。；，]{1,24}/.test(
      text,
    )
  );
}

export function comparisonEvidence(point: string) {
  const text = asserted(point);
  const pairedTest =
    /(?:测试|验证|压测|重放|模拟|实验|回放|基准|复测|实测|回归|对照)/.test(
      text,
    ) &&
    /(?:修复|调整|改动|优化|变更|上线|改造|修改|升级|切换|处理|实施|迁移)前[^。；]{0,36}\d+(?:\.\d+)?[^。；]{0,15}(?:修复|调整|改动|优化|变更|上线|改造|修改|升级|切换|处理|实施|迁移)?后[^。；]{0,20}(?:\d|全部通过|均通过|不再发生|未再出现|全部恢复)/.test(
      text,
    );
  const pair =
    pairedTest ||
    /\d+(?:[.,]\d+)*\s*(?:[KMGT]?B|ms|s|min|分钟|秒|毫秒|%|倍|万|个|道|条|次|张)?\s*(?:以上|以下|左右)?\s*(?:→|->|下降至|降至|提升至|提高至|缩短至|增至|到|至)\s*约?\s*\d/i.test(
      text,
    );
  const corpus =
    /(?:同一|相同|同一批|同一组|同一套|固定)(?:测试|评测|验证)?(?:题集|数据集|样本|问题集|测试集|评测集)/.test(
      text,
    );
  const images = /\d+\s*张(?:图|照片)/.test(text);
  const questions = /\d+\s*(?:道题|个问题)/.test(text);
  const size =
    images ||
    questions ||
    /\d+\s*(?:道|条|个|张|组|份)(?:题|问题|样本|图|数据|记录|用例|请求|文件)/.test(
      text,
    );
  const scope =
    /(?:前\s*\d+\s*条|top\s*[-@]?\s*\d+|命中率|召回率|准确率)/i.test(text);
  const load =
    /(?:冷启动|热启动|首屏|同一相册|同一设备|相同负载|同等负载|固定负载)/.test(
      text,
    );
  return {
    pair,
    pairedTest,
    size,
    images,
    questions,
    corpus,
    scope,
    load,
    comparable: pair && ((corpus && scope) || (load && size)),
  };
}

const bareTest =
  /(?:回归|集成|负载|单元|端到端)?(?:测试|用例|压测|验收)(?:全部|均|已)?通过|通过\s*(?:全部|\d+\s*[项条个组]?)?\s*(?:回归|单元|集成|端到端|负载)?(?:测试|用例|压测)(?!工具|环境|平台|脚本|框架|数据)/;
const outcome =
  /(?:耗时|延迟|吞吐(?:量)?|带宽|速度|时延|开销|功耗|显存占用|TTFT|ITL|QPS|TPS|P(?:50|90|95|99)(?:\.\d+)?)\s*(?:升|降|上升|下降|增长|提高)(?:至|约)?\s*\d+(?:\.\d+)?\s*(?:[%％]|倍|ms|s\b|GB\/s|MB\/s)|上线(?!前|计划|流程|准备)|交付(?!计划|流程)|落地|发布(?!计划|流程|订阅|通知|消息|事件)|故障注入验证|回放验证|支撑.{0,15}(?:选型|最终选择)|(?:新增|编写|补充).{0,8}回归用例|验证.{1,12}(?:通过|成功)|(?:提升|降低|减少|缩短|降至|达到|增至|延迟为|命中率|实测|吞吐量|QPS|TPS|P(?:50|90|95|99)).{0,8}\d|(?:从|由)\s*\d[^，。；]{0,24}(?:至|到)\s*\d|deployed|reduced/i;
export function hasOutcome(text: string) {
  const claim = asserted(text);
  return (
    comparisonEvidence(claim).pairedTest ||
    outcome.test(claim) ||
    bareTest.test(claim)
  );
}

// Distinguish a bare test status from an observable outcome.
export function substantiated(text: string) {
  const claim = asserted(text);
  return (
    comparisonEvidence(claim).pairedTest ||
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
