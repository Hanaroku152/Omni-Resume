import type { Entry } from "./engine";
import { actorClaims, asserted, comparisonEvidence, substantiated } from "./claims";
import { pointRole } from "./structure";

// A track describes what was built, how it works and how to check it.
// Context alone (e.g. running vLLM) never establishes an implementation.
type Track = {
  name: string;
  domain: RegExp;
  method: RegExp;
  check: RegExp;
  question: string;
  trial: string;
};
export const tracks: Track[] = [
  {
    name: "AI Infra",
    domain:
      /vLLM|KV\s*Cache|RDMA|GPU|CUDA|推理(?:服务|引擎|系统|调度)|显存|算子|混布调度|Prefill|Decode|Token\s*预算|并行训练|NCCL/i,
    method:
      /分页(?:式)?\s*(?:KV|缓存|显存)|(?:KV|缓存|显存).{0,5}分页|块表|分页管理|显存池|内存池|批量提交|批量轮询|合并访存|算子融合|双缓冲|通信重叠|张量并行|流水线并行|分片训练|通信分桶|动态批处理|连续批处理|按需拉取|调度策略|抢占|亲和路由|联合卸载|跨.{0,6}副本共享|分块Prefill|按.{1,12}分配.{0,10}预算|KV.{0,8}(?:卸载|分块|复用)|PD\s*分离/i,
    check:
      /H\d{2,3}|A100|同卡|同一硬件|固定负载|相同负载|并发数|上下文长度|序列长度|Token.{0,8}(?:场景|长度)|多卡|双机/i,
    question: "改动的是哪段调度、计算或通信逻辑？在什么负载下收益会消失？",
    trial:
      "固定硬件、并发和序列长度，对照改动前后的吞吐、尾延迟或显存峰值，说明性能代价。",
  },
  {
    name: "测试开发",
    domain:
      /回归|测试平台|自动化测试|断言|缺陷|故障注入|质量门禁|压测|录制回放|用例|GUI\s*Agent/i,
    method:
      /桩服务|故障模拟|请求回放|契约测试|测试替身|断言|环境隔离|数据隔离|测试数据构造|边界值|等价类|流量回放|故障注入|录制回放|最小复现|并行调度|失败重放|回归门禁|误报归因|分层压测|定位器|用例生成|状态校验/,
    check: /复现|回归|误报|漏报|逃逸|故障注入|测试集|回放|异常场景|验收/,
    question: "哪个缺陷能稳定复现？用什么断言区分真实失败与环境波动？",
    trial:
      "保留一条修复前失败、修复后通过的用例，写明触发条件、断言和回归结果。",
  },
  {
    name: "前端开发",
    domain:
      /浏览器|React|Vue|DOM|画布|编辑器|渲染|首屏|前端|LCP|INP|CLS|组件|构建产物/i,
    method:
      /窗口化|视口裁剪|代码拆分|请求合并|图片延迟加载|骨架屏|虚拟(?:化)?(?:列表|滚动)|可视区|增量渲染|分帧|按需加载|懒加载|代码分割|分包|事件委托|状态机|操作日志|撤销栈|双缓冲|脏区|离屏绘制|Web\s*Worker|依赖图|焦点管理|键盘导航|长任务拆分/i,
    check:
      /同一设备|相同设备|弱网|低端机|冷启动|长列表|性能录制|帧率|回归|浏览器版本|键盘|读屏|\d+\s*(?:行|个节点|条数据)/,
    question: "在什么设备、数据规模或交互步骤下能复现问题？",
    trial: "固定设备和输入，重放同一段交互，用性能录制或交互回归记录验证改动。",
  },
  {
    name: "Agent 开发",
    domain:
      /Agent|工具(?:调用|超时|执行|重试|选择)|函数调用|工作流|RAG|检索|重排|MCP|提示词|上下文|智能体/i,
    method:
      /调用预算|最大步数|重试预算|超时回退|工具白名单|状态机|检查点|断点恢复|幂等|参数校验|权限校验|重试上限|降级|人工接管|引用溯源|混合检索|向量召回|重排|RRF|BM25|上下文裁剪|记忆压缩|分层记忆|失败归因|判分规则|结构化输出|意图校验|工具路由/i,
    check:
      /独立(?:评测|测试)|留出|未参与调试|固定任务|任务集|故障注入|失败回放|回放验证|重复调用|回归|人工复核/,
    question: "工具超时或返回错误时，如何验证任务仍能正确结束？",
    trial:
      "固定一组未参与调试的任务，回放成功和失败路径，比较任务成功率、重复调用和成本。",
  },
  {
    name: "后端开发",
    domain:
      /分片上传|后端|接口|服务端|数据库|缓存|Redis|MySQL|消息|同步|并发|分布式|队列|事务|请求/i,
    method:
      /条件更新|冲突检测|悲观锁|唯一约束|比较并交换|版本(?:号)?校验|变更序号|幂等|去重|乐观锁|分段锁|唯一索引|联合索引|事务隔离|事务消息|写入顺序|分库分表|执行计划|限流|退避|补偿|回滚|背压|熔断|分片上传|断点续传|连接池|批量写入|Binlog|分布式锁|原子操作|游标分页/i,
    check:
      /回归|故障注入|压测|并发|重复请求|重放|断网|重启|执行计划|同等负载|乱序|超时后/,
    question: "并发、超时或重复提交时，如何检查数据和响应仍然正确？",
    trial:
      "固定输入，复现一次并发或异常请求，记录修复前后的数据状态和响应，检查是否有重复或遗漏。",
  },
  {
    name: "搜广推算法",
    domain:
      /推荐|精排|粗排|召回|点击率|搜索广告|广告排序|CTR|CVR|AUC|NDCG|GAUC/i,
    method:
      /难例挖掘|采样纠偏|位置偏差|多塔|向量召回|负采样|负样本|时间切分|特征交叉|特征穿越|多路召回|双塔|序列建模|多任务|多目标|蒸馏|重排|损失函数|偏差校正|分桶实验|随机分流|MMCN|LHUC|DIN\b|MMoE/i,
    check: /留出|时间切分|独立测试|消融|基线|对照组|随机分流|分桶|A\s*\/\s*B/i,
    question: "离线指标用哪批样本？若声称线上收益，实验组和对照组如何分流？",
    trial:
      "按时间切分样本，对比同一基线的离线指标。若做过线上实验，另列流量、周期和业务结果。",
  },
  {
    name: "大模型算法",
    domain: /预训练|后训练|大模型|LLM|LoRA|SFT|DPO|GRPO|微调|奖励模型|蒸馏/i,
    method:
      /低秩适配|LoRA|适配器微调|混合采样|样本配比|数据配比|数据去重|样本去重|偏好对|奖励(?:设计|函数|建模)|拒绝采样|梯度累积|学习率调度|混合精度|损失函数|难例采样|污染检测|去污染|分阶段训练|蒸馏损失|消融实验|梯度裁剪|分层采样/,
    check:
      /未见样本|留出|独立(?:评测|测试)|消融|基线|对照组|盲评|去污染|跨域|泛化/,
    question: "模型、数据和训练策略分别改变了什么？如何排除评测集泄漏？",
    trial:
      "隔离训练和评测数据，固定模型与预算，逐项消融并报告未见样本上的结果。",
  },
];
export function trackFor(role: string) {
  const name = /推荐算法|搜索广告|搜广推/.test(role)
    ? "搜广推算法"
    : /大模型应用|Agent/i.test(role)
      ? "Agent 开发"
      : /LLM\s*算法/i.test(role)
        ? "大模型算法"
        : role === "后端"
          ? "后端开发"
          : role === "前端"
            ? "前端开发"
            : /^(测开|测试|测开\/测试)$/.test(role)
              ? "测试开发"
              : role;
  return tracks.find((t) => t.name === name);
}
const action =
  /承担|负责|主导|参与|设计|改造|自主|实现|引入|构建|创建|开发|通过|采用|基于|利用|使用|改为|改用|重构|定位|修复|拆分|优化|增加|加入|新增|改写|编写|搭建|将|按|提取|复现|接入|迁移/;
// Concrete operations can also precede the verb ("推送与存储拆开").
const operation = "推送|发送|广播|采集|计算|读取|写入|存储|持久化|渲染|加载|训练|推理|调度|执行";
const separateOperations = new RegExp("(" + operation + ")(?:与|和|跟|、)(" + operation + ")(?:拆开|分离|解耦)");
const decision =
  /取舍|权衡|替代|对比|改为|改用|瓶颈|为避免|为解决|为防止|针对|相比|根因|导致|规避|原方案|为降低|为减少/;
const validation =
  /回归测试|故障注入|对照组|压测|实测|基准测试|消融|回放验证|回归用例|验收|A\s*\/\s*B/i;
const observed =
  /(?:回归|测试|验证|验收|用例|断言|修复后|模拟|重放|故障注入|断网|重启|并发请求).{0,40}(?:不再|未再|仅生成|只生成|未丢失|无重复|恢复正常|自动恢复|复现成功|保持一致|未复发|无遗漏|仅写入|仅返回|只写入|只返回|未出现|未重复|全部通过|均通过)/;
const metric =
  /(?:传输量|流量|包体积|ITL|吞吐|耗时|延迟|时延|带宽|成功率|准确率|错误率|失败率|误报率|命中率|命中参考段落的题数|召回率|覆盖率|帧率|成本|显存占用|长任务|LCP|CLS|INP|TTFT|TPOT|QPS|CTR|CVR|AUC|NDCG|Recall|Precision|MRR|MAP|GMV|P(?:50|95|99))[^，。；]{0,16}\d/i;
type Source = Pick<Entry, "points"> &
  Partial<Pick<Entry, "group" | "title" | "heading" | "technicalProof">>;
const responsibility =
  /^(?:我的职责|本人职责|个人职责|负责范围|团队分工|项目职责|主要职责|我的角色|角色|职责)[：:]/;
export const continuation =
  /^(?:(?:使用|采用|在)?(?:相同|同一|固定).{0,20}(?:负载|并发|设备|单卡|环境|题集|回归|验证|测试|场景)|在(?:测试|预发|沙箱|相同|固定|同一)|(?:修复|优化|改动|调整)前|(?:经|通过)?(?:复测|回放|重放|实测|压测)[，：:]|验证[：:]|测试结果[：:]|该(?:方案|模块|改动|优化|策略)|上述(?:方案|改动)|针对该|对此|验证结果[：:])/;
const newSubject =
  /(?:^|[。；，;])\s*(?=(?:另一个|另一项|另一段|另外一|其他|其它|另有|另负责|同时负责|另外负责|另一)(?:[^，。；]{0,12})(?:项目|模块|接口|任务|系统|实验|链路|服务|应用|组件|功能|页面|模型|团队|平台|数据集))/;
function taskUnits(points: string[]) {
  const units: { index: number; raw: string }[] = [];
  points.forEach((p, index) => {
    if (pointRole(p) !== "正文") return;
    const previous = units.at(-1);
    const parts = p.split(newSubject).flatMap(actorClaims).filter(Boolean);
    if (previous && previous.index === index - 1 && parts.length && continuation.test(p))
      previous.raw += "。" + parts.shift();
    for (const raw of parts) units.push({ index, raw });
  });
  return units;
}
// Employment and upstream responsibility are independent. Neither implies adoption.
export function sourceFacts(entry: Source) {
  const header = entry.heading || entry.title || "";
  const body = entry.points
    .filter((p) => pointRole(p) === "正文")
    .map(asserted)
    .join("。");
  const repository =
    /(?:^|[｜|\s])(?:https?:\/\/github\.com\/)?((?=[\w.-]*[a-z_])[\w.-]+\/[\w.-]+)(?=\s|[｜|]|$)/i.exec(
      header,
    )?.[1];
  const personal = /个人开源|个人项目|独立开源/.test(header);
  const pr = /\bPR\s*#?\d+|\/pull\/\d+|合并请求|Pull Request/i;
  const community =
    /开源|社区贡献|github\.com/i.test((entry.group || "") + header) ||
    (!!repository &&
      /stars?|维护者|核心贡献者|maintainer|committer|上游开发|write\s*权限/i.test(
        header + "。" + body,
      )) ||
    pr.test(body);
  const roleText = [
    asserted(header),
    ...entry.points
      .filter((p) => pointRole(p) === "正文" || responsibility.test(p))
      .map(asserted),
  ]
    .flatMap((s) => s.split(/[。；\n]/))
    .filter(
      (p) =>
        !/(?:未获|未担任|并非|非维护|申请|希望|计划|拟任|非核心|不是|尚未|未成为|not a |未取得|无权|没有|候选|导师|同事|他人|(?:维护者|核心贡献者|maintainer)(?:审核|批准|合并|建议|要求|反馈)|(?:团队|同学|他人|朋友|成员)(?:是|为|担任|拥有)|与维护者|与.{0,8}维护者(?:协作|合作|沟通)|(?:向|由|协助|联系|请教|邀请|感谢).{0,10}(?:维护者|贡献者|maintainer|committer)|(?:团队|项目)的?维护者(?:负责|主导|审核)|maintainer\s+review)/i.test(
          p,
        ),
    )
    .join("。");
  const maintainer =
    community &&
    /持续维护|长期维护|维护者|\b(?:maintainer|committer)\b|write\s*权限/i.test(
      roleText,
    );
  const contributor =
    community && /核心贡献者|负责上游开发|core contributor/i.test(roleText);
  const adopted =
    community &&
    body
      .split(/[。；]/)
      .some(
        (p) =>
          /被采纳|已合并|合入主干|已被接受|\bmerged\b/i.test(p) &&
          !/未被|未合|未.*合并|待审核|not (?:yet )?merged|待合并|未采纳|未获|没有合并|尚未|合并到本地/i.test(
            p,
          ),
      );
  const implementation = body
    .split(/[。；]/)
    .some(
      (p) =>
        /修复|实现|设计|重构|新增|优化|适配|兼容|改进|开发|编写|接入|改用|替代|引入|构建|复现|改造|拆分|改写|主导|重写|迁移|搭建|补充测试|补齐|完善文档/.test(
          p,
        ) &&
        !/仅修改文档|错别字|拼写|typo|(?:导师|团队|同事)(?:负责|主导|实现)|^(?:熟悉|了解|学习)/i.test(
          p,
        ),
    );
  const upstream = !personal && community && (maintainer || contributor);
  const hasPR = pr.test(body);
  const open =
    !personal &&
    community &&
    implementation &&
    ((adopted && hasPR) || upstream);
  const contribution =
    !personal &&
    (upstream ||
      /社区贡献|开源贡献|上游贡献/.test(header) ||
      (pr.test(body) &&
        (/开源|社区/.test(entry.group || "") ||
          entry.points.every((p) => pr.test(p)))));
  return {
    hasPR,
    repository,
    personal,
    community,
    maintainer,
    contributor,
    adopted,
    implementation,
    upstream,
    open,
    contribution,
    body,
  };
}
export function entryEvidence(entry: Source, role = "") {
  const { points } = entry;
  const preferred = trackFor(role);
  const header = entry.heading || entry.title || "";
  const background = [
    header,
    ...points
      .filter((p) => pointRole(p) === "背景" || responsibility.test(p))
      .map(asserted),
  ].join("。");
  const source = sourceFacts(entry);
  const cases = taskUnits(points).flatMap(({ raw, index }) => {
    const text = asserted(raw).trim();
    const s = text;
    // Resolve a scoped before/after pair from the same task, even when an
    // auxiliary reader timed out. A difficulty adjective is not evidence.
    const checked=entry.technicalProof?.some(p=>p.index===index && p.proof==="对照" &&
      s.includes(p.method.replace(/[。；]$/,"")) && s.includes(p.quote.replace(/[。；]$/,"")) &&
      /同一|相同|固定|对照|同等|同批|基线/.test(p.quote) && /\d.*(?:降至|升至|提高到|缩短至|→|->)\s*\d/.test(p.quote));
    const backed = checked || !/团队负责|导师负责|同事负责|他人|仅记录|仅旁听|未实测|未验证|计划|预计|尚未|未实现|无基线|不具可比性|目标是|未达成|期望|预期/.test(raw) &&
      /(?:设计|实现|修复|采用|引入|改造|重构|改为|补齐|拆分|改用|基于|重写|替换)[^，。；]{4,48}/.test(s) &&
      /(?:同一|固定|同等|相同|基线|对照|A\/B|同批|同样)[^。；]{1,36}\d+(?:\.\d+)?[^，。；]{0,9}(?:降至|提升至|降到|提高到|缩短至|升至|减至|增至|→|->)\s*\d/.test(s);
    const parts = separateOperations.exec(s);
    const separated = !!parts && parts[1] !== parts[2]
      && !/(?:计划|打算|准备|尚未|没有|未将|未把|考虑|建议|目标是|仅了解|未实现|未能)/.test(raw);
    if ((!backed && !separated && !action.test(s)) || /^(?:技术栈|熟悉|了解|掌握|学习)/.test(s)) return [];
    // Context can disambiguate a technique. It cannot supply the method, result or test.
    const matches = tracks.filter(
      (t) =>
        t.method.test(s) && (t.domain.test(text) || t.domain.test(background)),
    );
    const track = matches.find((t) => t === preferred) || matches[0];
    const mechanism = backed || separated ||
      /(?:构建|设计|实现|引入|采用|增加|增加了|改为|补齐|完善|复用|封装|建立|优化)[^。；]{0,50}(?:协议适配|适配层|事件翻译|动态路由|分层.{0,6}索引|向量化|多路召回|状态构造|状态清理|回退|重试|断点续传|异常路径|关键帧抽取|兼容旧|虚拟列表|懒加载|显存池|负采样|语料清洗|自动断言)/.test(s) ||
      /(?:实现|设计|采用|通过|基于|引入|改为|支持|提供)[^。；]{0,50}(?:条件更新|带条件的并发更新|多版本存储|版本回退|令牌桶|延迟队列|分片路由|联合达标|动态路由|分层.{0,4}索引|Checkpoint|状态清理|回退机制|失败分流)/i.test(s) ||
      !!track ||
      /(?:使用|通过|引入|基于|设计|实现|将|改为|利用|采用|构建|拆分|解耦|优化|搭建)[^。；]{0,42}(?:解耦|原子操作|批量写入|异步投递|降级|分桶|合并请求|预加载|分片|延迟加载|多任务|蒸馏|重试|隔离|剪枝|调度|并行|缓存复用|状态机|去重|失败回放|增量更新|故障注入|梯度累积|参数校验)/.test(
        s,
      ) ||
      /(?:改为|改用|采用)[^，。；]{2,30}，(?:未就绪|失败|超时|未命中|异常|中断|过期)时(?:返回|跳过|复用|重新|回退|降级)/.test(
        s,
      ) ||
      /(?:通过|基于|采用|利用|改用|改为|使用)[^，。；]{2,32}(?:避免|防止|解决|校验|隔离|拆分|合并|复用|过滤|替换|识别|限制|分配|同步|更新|生成|保证|拦截|修复)/.test(
        s,
      );
    const { pair, comparable, pairedTest } = comparisonEvidence(text);
    // A launch status, hardware model or PR number alone is not an experiment.
    const measured =
      pairedTest ||
      (metric.test(text) &&
        (pair ||
          substantiated(text) ||
          /提升|下降|降低|增长|缩短|降至|提高|[升降]\s*\d+(?:\.\d+)?%/.test(
            text,
          )));
    const bounded =
      comparable ||
      pairedTest ||
      matches.some((t) => t.check.test(text)) ||
      (!matches.length && validation.test(text));
    const invalid =
      /未实测|未经验证|没有验证|未验证|(?:未通过|失败|尚未|仍未|仅有|未经)(?:验证|压测|测试|对照)|未设对照|没有基线|未做对比|(?:目标(?:是|为|值)?|预计|期望|预估|有望|力争|计划|拟将)[^，。；]{0,24}\d/.test(
        raw,
      );
    const leakage =
      /(?:不排除|可能存在|发现|存在|未排除).{0,8}(?:泄漏|泄露|污染)|训练集与测试集重叠|混入训练集/.test(
        raw,
      );
    // Bounded production evidence supports a lower tier than a controlled comparison.
    const field =
      /[1-9]\d*\s*(?:万|千)?(?:余)?\s*(?:个|条|组|次|份|道|台)?\s*(?:[\u4e00-\u9fff]{0,5})\s*(?:请求|样本|用户|用例|并发|连接|任务|设备|case|图片|页面|查询|记录|跨度|span)/i.test(
        s,
      ) || /(?:线上|日均|生产环境|每月|灰度|真实流量|团队使用)/.test(s);
    const paired =
      /(?:耗时|延迟|吞吐|成本|准确率|成功率|时延|P(?:50|95|99)|LCP|TTFT|QPS)[^，。；]{0,12}(?:从|由)\s*约?\s*\d+(?:\.\d+)?\s*(?:ms|s|min|分钟|秒|毫秒|%|元|次)?\s*(?:以上|以下|左右)?\s*(?:降低|缩短|提升|提高|降|升|增|减少)?(?:到|至)\s*约?\s*\d+(?:\.\d+)?\s*(?:ms|s|min|分钟|秒|毫秒|%|元|次)/i.test(
        s,
      );
    const fieldResult =
      !invalid &&
      !leakage &&
      !/目标为|预计|有望|期望|预期|拟将|计划将|未达标|未达到|未实测|未经验证|没有验证|未验证/.test(
        s,
      ) &&
      (paired ||
        (field &&
          /(?:耗时|时长|延迟|吞吐|准确性|准确率|一致率|成功率|错误率|成本|通过率|CTR|CVR|召回率|带宽|帧率|LCP|TTFT|P95)[^，。；]{0,12}(?:降低|提高|缩短|提升|降至|达到?|下降|增加|减少|接近|[+-])\s*约?\s*\d+(?:\.\d+)?\s*(?:%|％|ms|s|秒|分钟|倍|元)/i.test(
            s,
          )));
    const scoped = measured && bounded && !leakage;
    // Operational acceptance verifies delivery, not a claimed performance gain.
    const accepted = /下游验证通过|独立复现成功|上游回归通过|(?:联调|安全复测|兼容性测试|集成测试|验收)(?:已)?通过|通过(?:团队验收|集成测试)|(?:上游|主分支)(?:已)?合并|已合入主分支|通过(?:安全复测|联调验收|兼容性测试)|已上线[，,]存量调用不受影响/.test(s)
      && !/待联调|未通过|计划|预计|有望|尚未通过|未验收|待验收|未合并|未合入|目标是/.test(raw);
    const reproduced = !invalid && !leakage && mechanism &&
      /复现|故障注入|回放|回归测试|异常用例|重放|消融实验|独立测试集/.test(s) &&
      /不再(?:出现|丢失|重复|触发|复发|泄漏|报错)|恢复(?:正常|一致)|结果一致|断言通过|回归通过|通过回归|未再复现|与预期一致|无重复|无遗漏/.test(s) &&
      !/待验证|计划|预计|尚未|未通过|未执行|目标|期望/.test(raw);
    const verified =
      mechanism &&
      !invalid &&
      !leakage &&
      (backed || scoped ||
        fieldResult ||
        accepted || reproduced || observed.test(text) ||
        (/(?:模拟|复现|重放|乱序|断网|并发|回放|故障注入)/.test(text) &&
          /(?:通过\s*[1-9]\d*\s*[组条个项]回归(?:用例|测试)|[1-9]\d*\s*[组条个项]回归(?:用例|测试)(?:全部|均)?通过)/.test(
            text,
          )));
    const trade = mechanism && (decision.test(s) || /(?:避免|防止|平衡|权衡|降低|减少).{1,24}(?:重复执行|重复调用|成本|开销|冲突|重算|延迟)/.test(s));
    const boundary = /持平|代价|退化|单流|仅在|上限|下降约|不适用/.test(text);
    const depth = verified
      ? Math.min(
          accepted && !reproduced && !scoped && !fieldResult ? 6 : fieldResult && !scoped ? (paired ? 9 : 7) : 15,
          8 +
            (trade ? 3 : 0) +
            (pair || comparable ? 4 : scoped ? 2 : 1) +
            (boundary ? 2 : 0),
        )
      : 0;
    return [
      {
        index,
        depth,
        verified,
        live: s.split(/[。；]/).some(part =>
          !/(?:未|待|拟|计划|准备|预计|尚未|暂不).{0,6}(?:上线|发布|交付|部署|投产|落地|使用)/.test(part) &&
          /上线(?!前|准备|计划|流程)|投产|日活|日均|团队使用|真实用户|生产环境|落地至|交付|部署/.test(part)),
        accepted,
        reproduced,
        trade,
        track,
        text,
        mechanism,
        measured: verified && (scoped || fieldResult),
        // A measured trade-off needs both an outcome and a bounded comparison.
        controlled:
          verified &&
          scoped &&
          trade &&
          /(?:相比|对照|替代|改用|基线|持平|代价|下降约|消融|改动前|从.{1,20}至)/.test(
            text,
          ) &&
          /(?:并发|单流|双机|固定|相同|同一|测试集|回归|压测|负载|样本|同等|流量|故障注入|对照组|消融|实验组|回放)/.test(
            text,
          ),
        observational: fieldResult && !scoped,
        leakage,
        matches,
      },
    ];
  });
  const ordered = cases.sort(
    (a, b) =>
      b.depth - a.depth ||
      Number(b.trade) - Number(a.trade) ||
      Number(b.mechanism) - Number(a.mechanism),
  );
  const best = ordered[0];
  const verified = ordered.filter((c) => c.verified);
  // Credit implementation constraints once per family. A long feature list
  // cannot substitute for an observed outcome or a controlled experiment.
  const mechanisms = ordered.filter(t=>t.mechanism);
  const constraints = [
    /幂等|去重|冲突|原子|并发控制|竞态|隔离|数据泄漏/,
    /回退|降级|重试|熔断|恢复|重启|续传|回滚|兼容|接管/,
    /显存|带宽|内存占用|资源预算|渲染开销|首屏|限流|成本|延迟预算|吞吐瓶颈/,
    /误差|偏差|误召回|召回率|精度|过拟合|长尾|样本不均衡|可复现|误报|漏报/,
  ].filter(re=>mechanisms.some(t=>re.test(t.text))).length;
  const engineering = mechanisms.length ? Math.min(.8,
    .4 + .1*Math.min(2,new Set(mechanisms.map(t=>t.text.replace(/[\s\d，。；、]/g,""))).size-1)
      + .1*Math.min(2,constraints) + (mechanisms.some(t=>t.trade) ? .1 : 0)) : 0;
  const depth = verifiedDepth(verified);
  return {
    ...source,
    open:
      source.open &&
      (source.adopted ||
        verified.length > 0 ||
        /长期负责核心模块|持续维护/.test(source.body)),
    best,
    depth,
    verified,
    tasks: ordered,
    engineering,
    constraints,
  };
}
export type EntryEvidence = ReturnType<typeof entryEvidence>;
export function practice(points: string[], role: string) {
  return entryEvidence({ points }, role).best;
}

/** Verified tasks are ordered by descending depth by entryEvidence. */
export function verifiedDepth(verified: {depth:number; text:string}[]) {
  const independent = new Set(verified.map(t => t.text.replace(/[\s，。；、]/g, "")));
  return verified.length ? Math.min(15, verified[0].depth + Math.min(2, independent.size-1)) : 0;
}
