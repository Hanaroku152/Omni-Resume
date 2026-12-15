import type { Note } from "./manuscript";
import type { Entry } from "./engine";
import { asserted } from "./claims";

export type Question = { entry: number; topic: string; question: string };

const themes = [
  /(?:准确性|准确率)[^；。]{0,28}(?:判定|样本|判据|口径)/,
  /一致率.{0,36}(?:准确率|原模型|抽检)/,
  /成本.{0,25}(?:口径|基线|计算周期|测算|范围)/,
  /(?:成功率|通过率).{0,32}(?:判定|样本|口径|人工复核)/,
];
const normalized = (s: string) => s.replace(/[\s，。；：、]/g, "");

// Keep distinct facts, blocking corrections and editable drafts independent.
export function distribute(notes: Note[], entries: Entry[]) {
  const lines = new Map<
    string,
    { entry: number; text: string; rows: number }
  >();
  entries.forEach((e, entry) =>
    e.pointIds?.forEach((id, i) =>
      lines.set(id, {
        entry,
        text: e.points[i] || "",
        rows: e.pointRows?.[i] || 0,
      }),
    ),
  );
  const questions: Question[] = [];
  const seen = new Set<string>();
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
    const { entry, text } = line;
    const content = n.title + " " + n.body;
    const trade =
      /(选型|选择.{0,18}(架构|方案|模型|路径)|为何选择|选择依据|为何采用|技术取舍|方案取舍)/.test(
        content,
      );
    const recovery =
      /(异常处理|异常时|故障恢复|失败恢复|异常.{0,10}恢复|如何降级|重复投递|失败时|工具超时)/.test(
        content,
      );
    const topic = text.match(/^([^：:。]{2,32})[：:]/)?.[1] || "";
    const key = id + "|" + (trade ? "trade" : "recovery");
    if (
      (trade || recovery) &&
      !/矛盾|夸大|承诺|误导|保证|未验证却|不成立|错误率/.test(content) &&
      (n.type === "AI" || n.rule === "B4" || n.rule === "technicalProof")
    ) {
      if (!seen.has(key)) {
        const delegated = /(团队|导师|同事|架构师)(?:负责|主导|设计|选定)/.test(
          text,
        );
        const question = trade
          ? delegated
            ? "团队确定方案后，你负责哪一步？接入时遇到了什么约束，怎样验收？"
            : "当时有哪些备选方案？哪项约束决定了你的选择，怎么验证取舍？"
          : /工具调用|工具超时|工作流|Workflow/i.test(text + content)
            ? "工具超时后从哪一步恢复？怎样确认不会重复执行或误报成功？"
            : /消息|队列|投递|Kafka|RocketMQ/i.test(text)
              ? "消息积压或重复投递时，哪些数据不能丢？怎样验证恢复结果？"
              : "如果关键依赖失败，系统会怎样处理？你怎样确认恢复结果？";
        questions.push({ entry, topic, question });
        seen.add(key);
      }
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
  return { notes: concise, questions };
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
