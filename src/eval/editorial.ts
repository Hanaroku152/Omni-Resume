import type { Note } from "./manuscript";
import type { Entry } from "./engine";
import { asserted } from "./claims";

const themes = [
  /(?:准确性|准确率)[^；。]{0,28}(?:判定|样本|判据|口径)/,
  /一致率.{0,36}(?:准确率|原模型|抽检)/,
  /成本.{0,25}(?:口径|基线|计算周期|测算|范围)/,
  /(?:成功率|通过率).{0,32}(?:判定|样本|口径|人工复核)/,
];
const normalized = (s: string) => s.replace(/[\s，。；：、]/g, "");

// Compare assertions only with their own source lines. A neighbouring experiment
// may use a different baseline, even when both lines describe the same metric.
function groundedNotes(notes: Note[], originals: Map<string, string>) {
  const rewritten = notes.map((n) => {
    if (
      !n.lineId ||
      n.type === "亮点" ||
      n.type === "核对" ||
      n.dimension === "前后一致性"
    )
      return n;
    const ids = n.targets?.length ? n.targets.map((t) => t.id) : [n.lineId];
    const texts = ids.map((id) => (id ? originals.get(id) || "" : ""));
    if (texts.some((s) => !s)) return n;
    const source = texts[0];
    const baseline =
      /(?:相比|相较于|对比基线为|对照组为|相对于|对照版本为)[^，。；]{2,}/;
    const concurrency = /(?:单流|\d+\s*(?:路)?并发|并发数[为：: ]*\d+)/;
    const hardware =
      /(?:单机|多机|双机|集群|[AHBV]\d{2,3}|RTX\s*\d{4}|\d+\s*核)/i;
    const missing = /(?:未(?:给出|说明|交代|提供|写明)|缺少|缺乏)/;
    let { title, body, edit } = n;
    if (texts.every((t) => hardware.test(t))) {
      body = body.replace(
        /(未交代|未说明|补一句|补充|缺少)(?:硬件|设备)(?:环境)?[、和]/g,
        "$1",
      );
    }
    if (
      texts.every((t) => concurrency.test(t)) &&
      missing.test(title) &&
      /并发/.test(title)
    ) {
      title = /输入长度|序列长度/.test(body)
        ? "补充输入长度或负载类型"
        : "说明并发测试的适用范围";
      body = body.replace(/(未交代|未说明|缺少)并发(?:条件|数)?[、和]/g, "$1");
    }
    if (
      texts.every((t) => baseline.test(t)) &&
      missing.test(title) &&
      /基线|对照/.test(title)
    ) {
      title =
        body
          .match(/[\u4e00-\u9fa5A-Za-z]{2,8}率的具体范围/)?.[0]
          ?.replace(/^.*(?:交代|说明|写明)/, "") || "说明对照实验的适用条件";
    }
    const assertion =
      /(?:基线|对照组|对比对象|对照版本)(?:应为|是|为|设为|改为)[「“]?([^，。；、？！？」”\n]{2,40})/;
    const unsupported = (s: string) => {
      const value = s.match(assertion)?.[1];
      return (
        !!value &&
        !/还是|是否|如果|若|或是/.test(s) &&
        !normalized(source).includes(normalized(value))
      );
    };
    if (
      unsupported(body) ||
      unsupported(edit?.draft || "") ||
      unsupported(edit?.action || "")
    ) {
      title = "核对实际对照方案";
      body =
        "对照测试记录确认比较对象。没有记录时，保留能确认的做法和结果，不补写推测的基线。";
      edit = undefined;
    }
    if (title === "调整经历表述") {
      if (/复用率|命中率|覆盖率/.test(body)) title = "写清比例的适用范围";
      else if (/并发|输入长度|负载/.test(body)) title = "补充实测负载条件";
      else if (/基线|对照/.test(body)) title = "说明对照方案";
    }
    return { ...n, title, body, edit };
  });
  return rewritten.filter((n) => {
    if (
      !n.lineId ||
      n.type === "核对" ||
      n.type === "亮点" ||
      n.severity === "优先" ||
      n.edit?.draft ||
      n.edit?.action ||
      n.details?.length ||
      n.alternatives ||
      (n.targets?.length ?? 0) > 1
    )
      return true;
    const peers = rewritten.filter(
      (p) =>
        p !== n &&
        p.lineId === n.lineId &&
        p.rule === "proof" &&
        p.type === "AI",
    );
    if (n.title === "核对实际对照方案")
      return !peers.some((p) => /基线|对比对象/.test(p.body + p.title));
    if (n.rule === "C3" && /测试负载/.test(n.body))
      return !peers.some((p) => /负载|输入长度|率的具体范围/.test(p.body));
    if (!n.rule && n.edit && /率的具体范围/.test(n.body))
      return !peers.some((p) => /率的具体范围/.test(p.body));
    if (
      (n.rule === "M5" || n.title === "补充实测负载条件") &&
      /并发|输入长度/.test(n.body)
    )
      return !peers.some(
        (p) =>
          /并发/.test(p.body) &&
          /输入长度/.test(p.body) &&
          p.targets?.some((t) => t.exact?.includes(n.quote || "\u0000")),
      );
    return true;
  });
}

// Keep distinct facts, blocking corrections and editable drafts independent.
export function distribute(notes: Note[], entries: Entry[]) {
  const originals = new Map<string, string>();
  entries.forEach((e) =>
    e.pointIds?.forEach((id, i) => originals.set(id, e.points[i] || "")),
  );
  notes = groundedNotes(notes, originals);
  const lines = new Map<string, { rows: number }>();
  entries.forEach((e) =>
    e.pointIds?.forEach((id, i) =>
      lines.set(id, {
        rows: e.pointRows?.[i] || 0,
      }),
    ),
  );
  const byLine = new Map<string, Note[]>();
  for (const n of notes)
    if (n.lineId) {
      const group = byLine.get(n.lineId) ?? [];
      group.push(n);
      byLine.set(n.lineId, group);
    }
  const safe = (n: Note) =>
    n.type !== "核对" &&
    n.type !== "亮点" &&
    n.severity !== "优先" &&
    !n.edit &&
    !n.alternatives &&
    !n.details?.length &&
    n.dimension !== "前后一致性" &&
    (n.targets?.length ?? 0) <= 1;
  const keep = notes.filter((n) => {
    const id = n.lineId;
    const line = id && lines.get(id);
    if (!id || !line || !safe(n)) return true;
    const content = n.title + " " + n.body;
    const trade =
      /(选型|选择.{0,18}(架构|方案|模型|路径)|为何选择|选择依据|为何采用|技术取舍|方案取舍)/.test(
        content,
      );
    const recovery =
      /(异常处理|异常时|故障恢复|失败恢复|异常.{0,10}恢复|如何降级|重复投递|失败时|工具超时)/.test(
        content,
      );
    if (
      (trade || recovery) &&
      !/矛盾|夸大|承诺|误导|保证|未验证却|不成立|错误率/.test(content) &&
      (n.type === "AI" || n.rule === "B4" || n.rule === "technicalProof")
    ) {
      return false;
    }
    const neighbors = byLine.get(id)!;
    if (n.type === "AI" && n.rule !== "proof") {
      const specifics = neighbors.filter(
        (other) => other.rule === "proof" && safe(other),
      );
      const hits = themes.filter((t) => t.test(content));
      const clauses = n.body
        .split(/[。；]/)
        .map((s) => s.trim())
        .filter(Boolean);
      const nums = content.match(/\d+(?:\.\d+)?%/g) || [];
      if (
        hits.length &&
        clauses.every((s) => themes.some((t) => t.test(s))) &&
        hits.every((t) =>
          specifics.some((o) => t.test(o.title + " " + o.body)),
        ) &&
        nums.every((x) => specifics.some((o) => o.body.includes(x))) &&
        specifics.some(
          (o) =>
            o.quote &&
            n.quote &&
            (n.quote.includes(o.quote) || o.quote.includes(n.quote)),
        )
      )
        return false;
    }
    if (
      n.type === "AI" &&
      neighbors.some(
        (o) =>
          o !== n &&
          safe(o) &&
          o.type === "AI" &&
          notes.indexOf(o) < notes.indexOf(n) &&
          o.quote === n.quote &&
          normalized(o.body) === normalized(n.body),
      )
    )
      return false;
    return true;
  });
  const concise = keep.map((n) => {
    if (!n.lineId || !safe(n) || n.type === "亮点") return n;
    if (
      n.quote &&
      /\d+\s*(?:个|条|组|份)?[^，。；]{0,10}(?:样本|用例|cases?|任务|测试数据)/i.test(
        n.quote,
      ) &&
      /缺少样本(?:与|和|及|、)/.test(n.title) &&
      !/样本(?:来源|分布|范围|代表性)/.test(n.title)
    ) {
      n = { ...n, title: n.title.replace(/缺少样本(?:与|和|及|、)/, "缺少") };
    }
    const line = lines.get(n.lineId!);
    if (!line) return n;
    if (n.rule === "L2" && line.rows > 3)
      return {
        ...n,
        body: "先保留你负责的改动和结果。把背景压成半句，选型过程留到面试再讲。",
      };
    if (line.rows >= 3 && /^(?:请)?补(?:充|上|一句)/.test(n.body))
      return { ...n, body: "用一句话替换次要背景。" + n.body };
    return n;
  });
  return { notes: concise };
}

// A positive mark refers to the exact result, never the entire paragraph.
export function resultMark(raw: string) {
  const text = asserted(raw);
  if (/未验证|未实测|预期|计划|目标为|可能存在|泄漏|泄露|仅供参考/.test(raw))
    return;
  const change = text.match(
    /(?:耗时|时延|延迟|吞吐量?|准确率|召回率|传输量|显存占用|带宽|P95|TTFT|LCP|uAUC)[^，。；]{0,14}(?:由|从)\s*\d+(?:\.\d+)?\s*(?:ms|min|s|秒|分钟|MB|GB|%|倍)?\s*(?:降(?:低)?|升|提升|缩短|提高|减少)?(?:到|至)\s*\d+(?:\.\d+)?(?:\s*(?:ms|min|s|秒|分钟|MB|GB|%|倍))?/i,
  )?.[0];
  if (
    change &&
    raw.includes(change) &&
    !/未能|无法|并未|未从|未由|没有|假设/.test(text)
  )
    return {
      quote: change,
      title: "保留这组前后对照",
      body: "原值和改进后的数值放在一起，读者能直接看出变化幅度。",
    };
  // Highlight the test conditions together with the observed result.
  const trial = text.match(/(?:在|单机|固定|模拟|压测|并发|独立测试集|留出集|回放|针对|覆盖|同一设备)[^。；]{0,35}?\d[\d,.]*\s*(?:万|千)?\s*(?:个?连接|并发|请求|用户|条|组|个用例|个任务|个样本|张|路|轮|次)[^。；]{0,45}?(?:P(?:50|95|99)|延迟|时延|耗时|吞吐|TTFT|LCP|准确率|成功率|召回率|通过率|误报率|AUC|F1|显存)[^\d。；]{0,12}\d+(?:\.\d+)?\s*(?:ms|s\b|毫秒|秒|%|％|GB|MB|QPS|次\/秒)/i)?.[0];
  if (trial && raw.includes(trial) && !/未达|未通过|目标|预计|估算|假设|期望|无法/.test(trial))
    return {
      quote:trial,
      title:"保留测试条件和结果",
      body:"把测量条件和结果放在一起，读者能判断这个数字适用于什么场景。",
    };
  const scope = text.match(
    /(?:日均|每秒|单机压测下|固定负载下|独立测试集上|在相同设备上)[^。；]{0,60}?\d[\d,.]*\s*(?:万|千)?余?\s*(?:条(?:\s*(?:Span|记录|日志|消息|数据))?|次|个(?:连接|请求|样本|用例|任务)|连接|请求|样本|用例|张|帧|并发)/,
  )?.[0];
  if (scope && raw.includes(scope))
    return {
      quote: scope,
      title: "保留负载规模",
      body: "这组数据交代了处理规模，精简实现细节时建议保留。",
    };
}
