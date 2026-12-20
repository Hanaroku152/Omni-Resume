import { reviewAnchor } from "./scoring/judgment";
import { pointRole } from "./structure";
import type { Evaluation, Facts, Decision } from "./engine";

const axes = [
  ["清晰与易读", 25, "句意清楚", "把指代换成实际对象，按动作发生的顺序写。"],
  ["信息价值", 25, "做法具体", "用实际处理的对象和关键动作替换笼统的描述。"],
  ["贡献表达", 20, "分工清楚", "分开写你承担的环节和团队完成的工作。"],
  [
    "成果与可信表达",
    15,
    "措辞准确",
    "写清指标衡量的对象，保留实际观察到的结果。",
  ],
  ["精炼与重点", 15, "重点突出", "删去重复的铺垫，保留关键动作和结论。"],
] as const;
const credit = [0, 0.15, 0.4, 0.63, 0.9, 1];
type Evidence = {
  level: number;
  reason?: string;
  quote?: string;
  advice?: string;
  repairable?: boolean;
};
const normalized = (s: string) => s.replace(/[\s，。；,;]+/g, "");

// Without a grounded review only flag observable issues. Missing a numeric
// outcome, a role verb or a STAR component is never a defect by itself.
function fallback(points: string[], legacy?: Decision) {
  const values: Evidence[] = axes.map(() => ({ level: 4 }));
  const flag = (
    axis: number,
    level: number,
    reason: string,
    quote: string,
    advice?: string,
    repairable = false,
  ) => {
    if (level < values[axis].level)
      values[axis] = { level, reason, quote, advice, repairable };
  };
  const text = points.join("。");
  const generic =
    /(?:本人|独立|主导|承担|主要|推动|推进|协同|优化|提升|梳理|完成|改进|赋能|实现|负责|方案|设计|落地|问题|关键|工作|业务|整体|效果|效率|显著|全面|项目|系统|相关|提质增效|的|了|我|并|与|和|进行|到|至|从|[\d%％，。；、. ])/g;
  const tools = points.find(
    (t) =>
      /(?:[A-Za-z][\w.#-]*\s*[、,，+]\s*){2,}[A-Za-z][\w.#-]*/.test(t) &&
      /熟悉|使用|掌握|精通|基于/.test(t) &&
      !/用于|分别|实现|解决|处理|改为|避免|采用|针对/.test(t),
  );
  const filler = points.find((t) =>
    /赋能|抓手|价值闭环|全方位|深度协同|提质增效|大幅改善|效果良好|显著提升|关键问题.{0,9}(?:推进|优化)|方案设计与优化落地/.test(
      t,
    ),
  );
  const vague =
    text.replace(generic, "").trim().length < 4 ||
    /^(?:项目介绍|团队介绍|日常事务|日常工作)[^。]{0,8}$/.test(text);
  if (tools) flag(1, 1, "只列了工具名称，看不出各自解决了什么问题。", tools);
  else if (filler || vague)
    flag(
      1,
      vague || /关键问题|赋能|闭环/.test(filler || "") ? 1 : 2,
      "表述偏抽象，难以看出实际处理的对象和做法。",
      filler || points[0],
    );
  const inflated = points.find(
    (t) =>
      /行业领先|颠覆性|革命性|全权负责|从零到一主导|主导.{0,10}架构|主导整个/.test(
        t,
      ) && !/取舍|评审|权衡|选型|决定|实测/.test(text),
  );
  if (inflated)
    flag(2, 2, "主导权或规模措辞较强，个人决策范围不够清楚。", inflated);
  const metric = points.find(
    (t) =>
      /(?:整体|总体|综合)(?:效率|效果|效能|性能|能力).{0,10}\d/.test(t) &&
      !/耗时|延迟|吞吐|成功率|准确率|每秒|人均|每分钟/.test(text),
  );
  const count = points.find((t) =>
    /\d+\s*(?:行代码|次会议|份报告|个页面)/.test(t),
  );
  if (metric) flag(3, 2, "数字有变化，但指标具体衡量什么还不明确。", metric);
  else if (
    count &&
    !/验收|采用|上线|通过|从.{1,16}至|下降|减少|复用|回归/.test(text)
  )
    flag(3, 3, "这个数字只说明工作量，可以直接写产出的用途。", count);
  const long = points.map(readingLoad).sort((a, b) => b.cost - a.cost)[0];
  if (long.cost >= 0.25)
    flag(
      4,
      long.cost >= 0.5 ? 2 : 3,
      long.reason,
      long.text,
      long.reason,
      true,
    );
  if (legacy && legacy.state !== "pass") {
    const i = /冗长|铺垫|重复|拆分|主次|过长/.test(legacy.note)
      ? 4
      : /空泛|抽象|笼统|术语/.test(legacy.note)
        ? 1
        : 0;
    flag(
      i,
      legacy.state === "fail" ? 2 : 3,
      legacy.note,
      legacy.quote!,
      legacy.note,
      i === 4,
    );
  }
  return values;
}

function grounded(row: Decision, entry: number, points: string[]) {
  if (
    !["pass", "partial", "fail"].includes(row.state) ||
    !row.quote ||
    row.quote.length < 4 ||
    row.quote.includes("[隐藏]") ||
    reviewAnchor(row, entry, points) < 0 ||
    /(?:M[1-6]|writing|STAR)\s*(?:评分|分值|等级|[:：])|[一二三四五1-5]档|(?:得|扣|加)\d+分/.test(
      row.note,
    )
  )
    return false;
  return true;
}

function readEntry(points: string[], opinion?: Decision) {
  const levels = opinion?.writing;
  if (
    !opinion ||
    !levels ||
    levels.length !== axes.length ||
    !levels.every((n) => Number.isInteger(n) && n >= 1 && n <= 5) ||
    Math.min(...levels) >= 4 !== (opinion.state === "pass")
  )
    return fallback(points, opinion);
  // Only the anchored concern can produce an edit or a projected gain.
  const padding =
    levels[4] === Math.min(...levels) &&
    levels[4] < 4 &&
    /铺垫|前半|前文|开头|前段/.test(opinion.note) &&
    /埋没|后文|后半|重点|直接写|删去|删掉/.test(opinion.note);
  const focus = padding ? 4 : levels.indexOf(Math.min(...levels));
  // One removable preamble is one edit. Do not multiply it across the
  // remaining axes when the review confirms the core action is already there.
  const independent = padding
    ? levels.map((n, i) => (i === 4 ? n : Math.max(4, n)))
    : levels;
  return independent.map(
    (level, i): Evidence =>
      i === focus && level < 4
        ? {
            level,
            quote: opinion.quote,
            reason: opinion.note,
            advice: opinion.note,
            repairable:
              (i === 0 ||
                i === 4 ||
                /删去|删掉|前置|合并重复|拆成|拆分|移到/.test(opinion.note)) &&
              !/补充|补上|补写|补齐|若有|如果|需核实|核对|确认后/.test(
                opinion.note,
              ),
          }
        : { level },
  );
}

export function writing(r: Evaluation, f: Facts) {
  const seen = new Map<string, number>();
  const entries = f.entries.flatMap((e, entry) => {
    const points = e.points.filter((p) => p.trim() && pointRole(p) === "正文");
    if (!points.length) return [];
    const opinion = r.checks.find(
      (c) => c.id === "M4" && c.entry === entry && grounded(c, entry, e.points),
    );
    const values = readEntry(points, opinion);
    // Attribute a repeat once, without treating a repeated tool name as a task.
    const duplicates = points.filter((p) => {
      const key = normalized(p);
      if (seen.has(key) && (seen.get(key) === entry || key.length >= 20))
        return true;
      seen.set(key, entry);
      return false;
    });
    const duplicate = duplicates[0];
    if (duplicate && values[4].level > 2)
      values[4] = {
        level: 2,
        quote: duplicate,
        reason: "同一段描述出现了两次，保留与任务最相关的一处。",
        advice: "合并重复的描述，保留与任务最相关的一处。",
        repairable: true,
      };
    // Limit the influence of long entries. Repeated text never earns extra weight.
    const length = [...new Set(points.map(normalized))].join("").length;
    const weight = 1 + Math.min(2, length / 180);
    return [{ entry, values, opinion, weight }];
  });
  if (!entries.length) return [];
  const totalWeight = entries.reduce((sum,e)=>sum+e.weight,0);
  const lines = axes.map(([name, max, good, advice], i) => {
    const items = entries.map(({ entry, values, weight }) => ({ entry, weight, ...values[i] }));

    const avg = items.reduce((s, v) => s + credit[v.level]*v.weight, 0) / totalWeight;
    const issue = items
      .filter((v) => v.reason)
      .sort((a, b) => a.level - b.level || b.weight - a.weight)[0];
    return {
      name,
      max,
      earned: Math.round(max * avg * 10) / 10,
      reason: issue?.reason || (avg >= 0.9 ? good : ""),
      quote: issue?.quote,
      entry: issue?.entry,
      advice: issue?.advice || (issue ? advice : undefined),
      // A supported edit may bring this one item up to clear, never
      // promise perfection or project missing facts into the document.
      repairPoints: issue?.repairable
        ? max * Math.max(0, credit[4] - credit[issue.level]) * issue.weight / totalWeight
        : 0,
      concern: items.some((v) => v.level < 4),
      summary: undefined as string | undefined,
      example: undefined as { entry: number; quote: string } | undefined,
    };
  });
  const main = lines
    .filter((l) => l.quote)
    .sort(
      (a, b) =>
        b.repairPoints - a.repairPoints ||
        b.max - b.earned - (a.max - a.earned),
    )[0];
  const positive = entries.find(
    ({ opinion }) => opinion?.state === "pass" && opinion.writing,
  );
  const source = main?.entry ?? positive?.entry;
  const title = source != null ? f.entries[source].title.trim() : "";
  const lead = title && title.length <= 32 ? "「" + title + "」" : "";
  const original = main?.quote ?? positive?.opinion?.quote;
  const fragments = original?.split(/[。！？；]/).map(s=>s.trim()).filter(Boolean) ?? [];
  const quote = original && original.length > 120
    ? fragments.find(s=>outcomePattern.test(s)) ?? fragments[0]
    : original;
  if (
    source != null &&
    quote &&
    quote.length <= 120 &&
    !original?.includes("[隐藏]") &&
    !quote.includes("[隐藏]")
  )
    lines[0].example = { entry: source, quote };
  lines[0].summary = main
    ? lead + main.reason
    : positive
      ? lead + positive.opinion!.note
      : "没有发现明显影响理解的表述。";
  return lines;
}

// Content only. Reflowing text cannot change the writing grade.
const outcomePattern = /(?:降低|降至|提高|提升|缩短|成功率|准确率|延迟|耗时|吞吐|转化率|CTR|P95)[^，。；]{0,14}\d/i;
export function readingLoad(text: string) {
  const width = text.replace(/[\x00-\x7f]{2}/g, "x").length;
  const clauses = text.split(/[，；,。]/).filter((s) => s.trim().length >= 4);
  const terms = new Set(text.match(/[A-Za-z][A-Za-z0-9.+#-]{2,}/g)).size;
  const outcome = text.search(outcomePattern);
  const buried = width > 85 && outcome > text.length * 0.7;
  const complex = width > 88 && clauses.length >= 5;
  const jargon = width > 85 && terms >= 6 && clauses.length >= 3;
  const cost = Math.min(
    0.8,
    (width > 160 ? 0.25 : width > 120 ? 0.16 : width > 95 ? 0.08 : 0) +
      (complex ? 0.25 : 0) +
      (jargon ? 0.15 : 0) +
      (buried ? 0.2 : 0),
  );
  return {
    text,
    cost,
    reason: buried
      ? "读者要读完实现细节才看到结果。把结果和验证条件一起放到这条经历的开头，再解释关键做法。"
      : complex
        ? "一条里有多步操作，建议按任务拆开，保留关键取舍。"
        : jargon
          ? "技术名称集中，优先保留能解释方案的术语。"
          : "单条描述较长，建议删去重复背景。",
  };
}
