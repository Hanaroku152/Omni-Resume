import { missingBenchmarkContext } from "./evidenceSignals";
import { asserted, unsupportedSplit, comparisonEvidence, substantiated } from "./claims";
import type { Note } from "./manuscript";

// Keep the percentile and its unit together. A sampling window does not
// establish where a clock starts or stops.
export function ambiguousLatency(point: string) {
  const claim = asserted(point);
  if (!/连接|并发|压测|吞吐|QPS|TPS/i.test(claim)) return;
  const matches = [
    ...claim.matchAll(
      /P(?:90|95|99)\s*(?:延迟|耗时)?\s*(?:为|约为|低于|不超过|[:：=＜<≤])?\s*\d+(?:\.\d+)?\s*(?:ms|毫秒|秒|s\b)/gi,
    ),
  ];
  if (
    matches.length !== 1 ||
    /端到端|端侧|客户端(?:收到|接收)|服务端(?:处理|耗时|延迟)|服务器处理|接口响应|首字节|首包|排队耗时|执行耗时|网络往返|从.{1,22}(?:到|至).{0,14}(?:接收|收到|返回|完成|结束)|计时起点|计时终点|RTT/i.test(
      claim,
    )
  )
    return;
  return matches[0][0];
}

const absolute =
  /(?:保证|确保)(?:缓存与数据库|数据库与缓存|缓存和数据库|数据库和缓存)(?:的)?最终一致(?:性)?(?=[。；;]|$)/;
export function cachePromise(point: string, context: string[]) {
  if (!/异步|订阅|binlog|变更日志/i.test(asserted(point))) return;
  // A qualified claim or a recovery mechanism elsewhere needs human judgment.
  if (
    context.some(
      (p) =>
        /补偿|重试|乱序|对账|死信|失败恢复|回放验证|故障注入/.test(p) &&
        /缓存|订阅|变更日志|binlog|redis|消费/i.test(p),
    )
  )
    return;
  const match = absolute.exec(point);
  if (
    !match ||
    !asserted(point).includes(match[0]) ||
    !/[，,]\s*$/.test(point.slice(0, match.index))
  )
    return;
  return match[0];
}

// Remove only a standalone, unqualified trailing promise, preserving Markdown.
export function omitPromise(source: string, quote: string) {
  if (source.split(quote).length !== 2) return source;
  for (const phrase of [quote, "**" + quote + "**"]) {
    const before = source.split(phrase);
    if (
      before.length === 2 &&
      /[，,]\s*$/.test(before[0]) &&
      /^[。]?$/.test(before[1])
    ) {
      return before[0].replace(/[，,]\s*$/, "") + before[1];
    }
  }
  return source;
}

// Keep the model's prose separate from the identity of the requested change.
export function issueCode(n: Pick<Note, "rule" | "title" | "body">) {
  switch (n.rule) {
    case "cachePromise": return "cache.guarantee";
    case "timing": return "metric.timing";
    case "C2": return "metric.baseline";
    case "C3": return "metric.conditions";
    case "L2": return "writing.length";
    case "emphasis": return "writing.bold";
    case "case": case "wording": return "writing.spelling";
  }
  const text = n.title + " " + n.body;
  if (/一致率|蒸馏一致性/.test(text) && /准确率|质量|效果/.test(text)) return "metric.agreement";
  if (/各环节收益|分别证明|各自贡献|共用.{0,5}结果|拆分.{0,6}收益/.test(text)) return "metric.attribution";
  if (/泛化|外推|同.{0,3}(批|组|套|题集).{0,16}(复测|调优|调参|调试)|训练.{0,6}测试.{0,5}重叠|独立(题|测试集|评测集)|留出集/.test(text))return "evidence.generalization";
  if (/(?:技术栈|组件|技术名词|工具).{0,10}(?:堆|罗列|列举|清单)|(?:只列|罗列|堆叠).{0,8}(?:技术|组件|工具)/.test(text))return "implementation.list";
  if (/(?:计划|目标).{0,12}(?:已完成|未实现|不能证明|已交付|实际结果)/.test(text))return "delivery.plan";
  if (/最终一致|缓存一致性/.test(text)) return "cache.guarantee";
  if (/计时|延迟口径|端到端|延迟.{0,8}起点/.test(text)) return "metric.timing";
  if (/样本量|样本规模/.test(text)) return "metric.sample";
  if (/采样时长|采样周期/.test(text)) return "metric.window";
  if (/测试环境|压测条件|负载条件/.test(text)) return "metric.conditions";
  if (/对照基线|对照对象|比较基准|对比基线|缺少基线|与什么相比|优化前的(?:数值|数据)/.test(text)) return "metric.baseline";
  if (/段落密度|超过三行|冗长/.test(text)) return "writing.length";
  if (/加粗|粗体/.test(text)) return "writing.bold";
  if (/个人贡献|个人职责|本人负责|职责边界/.test(text)) return "ownership.scope";
}

const normalize = (s: string) => s.replace(/[\s，。；、！？]/g, "");

function sameEvidence(a: Note, b: Note, source: string) {
  const x = a.quote?.trim(), y = b.quote?.trim();
  if (!x || !y) return !x && !y;
  if (x === y) return true;
  const [short, long] = x.length < y.length ? [x,y] : [y,x];
  // A whole sentence may also quote a second, unrelated metric.
  if (/\d/.test(short) && /\d/.test(long.replace(short, ""))) return false;
  return long.includes(short) && source.split(short).length === 2;
}

function contradicted(n: Note, source:string) {
  if (n.type==="AI" && unsupportedSplit(n.title+" "+n.body, source)) return true;
  if (n.type === "AI" && n.quote && source.includes(n.quote) && (n.targets?.length ?? 0) <= 1) {

    const missing = missingBenchmarkContext(source);
    const absence = n.body.trim().match(/^(?:该项|该成果|此处|这段)?(?:没有|缺少|未提供|未说明|缺乏)(?:明确的?|具体的?)?(运行环境|测试环境|测试负载|并发数|量化结果|量化数据|量化指标)[。！]?$/);
    if (absence && !/[。；;].+/.test(source.trim())) {
      if (/环境/.test(absence[1]) && !missing.includes("运行环境")) return true;
      if (absence[1]==="测试负载" && !missing.includes("测试负载")) return true;
      if (absence[1]==="并发数" && /\d+\s*(?:路)?并发/.test(asserted(source))) return true;
      if (/量化/.test(absence[1]) && substantiated(source) && /\d+(?:\.\d+)?\s*(?:%|％|ms|GB\/s|倍)/i.test(asserted(source))) return true;
    }
  }
  if (n.type !== "AI" || !n.quote || !comparisonEvidence(n.quote).pair) return false;
  if (/[。；;\n].+/.test(n.quote.trim()) || (n.targets?.length ?? 0) > 1) return false;
  // A pair proves quantification, not causation, workload or comparability.
  return /^(?:该项|该成果|此处|这段)?(?:没有|缺少|未提供|缺乏)(?:任何|具体的?)?(?:量化结果|量化数据|量化指标|前后数值)[。！]?$/.test(n.body.trim());
}

const priority = (n: Note) =>
  ["cachePromise", "C2", "C3", "emphasis", "timing"].includes(n.rule || "")
    ? 0 : n.rule === "proof" ? 1 : n.edit?.action === n.body ? 3 : 2;

// Called for one anchored line. Each independent diagnosis gets its own card.
// Combine mechanical corrections with a single edit, never with two competing drafts.
export function issueGroups(items: Note[], source: string) {
  const groups: Note[][] = [];
  const mechanical: Note[] = [];
  const cache = items.some(n => n.rule === "cachePromise");
  for (const item of [...items].sort((a,b) => priority(a) - priority(b))) {
    if (contradicted(item,source)) continue;
    if (cache && item.rule === "C4" && /减少[^，。]{0,8}双写/.test(item.quote || item.body)) continue;
    const code = issueCode(item);
    if (code?.startsWith("writing.")) {
      mechanical.push(item);
      continue;
    }
    const match = groups.find(([first]) => {
      const same = code ? code === issueCode(first) : normalize(first.body) === normalize(item.body);
      return same && (code==="evidence.generalization" || code==="implementation.list" || sameEvidence(first, item, source));
    });
    if (!match) {
      groups.push([item]);
      continue;
    }
    const first = match[0];
    match[0] = {
      ...first,
      dimensions: [...new Set([first, item].flatMap(n => n.dimensions ?? (n.dimension ? [n.dimension] : [])))],
      severity: [first, item].find(n => n.severity === "优先")?.severity ??
        ([first, item].some(n => n.severity === "建议") ? "建议" : first.severity),
      edit: first.edit ?? item.edit,
    };
  }
  if (mechanical.length) {
    if (groups.length === 1) groups[0].push(...mechanical);
    else groups.push(mechanical);
  }
  return groups;
}
