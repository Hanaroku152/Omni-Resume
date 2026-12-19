import { restoreCompact } from "./proofRewrite";
import { issueGroups, omitPromise } from "./proofAdvice";
import type { Note } from "./manuscript";
import type { Entry } from "./engine";
import type { Tone } from "./tone";

export const unbold = (s: string) => s.replace(/\*\*([^*\n]+)\*\*/g, "$1");
export const incompleteDraft = (text: string) =>
  /\[\[补[：:]|【(?:对照版本或时间段|负载条件|起点|终点|实际时长|待填[^】]*|请补[^】]*)】|\{\{.*?\}\}|待填写|待补充|请填写/.test(
    text,
  );

const spelling: Record<string, string> = {
  Mysql: "MySQL",
  MySql: "MySQL",
  Github: "GitHub",
  Javascript: "JavaScript",
  Typescript: "TypeScript",
  通过通过: "通过",
  负责负责: "负责",
  实现了实现: "实现",
};
const styleIssue = (n: Note) =>
  /加粗|粗体/.test(n.body) &&
  /密集|过多|过重|只保留|减少|过度|太多/.test(n.body);
const isBlock = (n: Note) => n.rule === "L2";
const single = (n: Note) =>
  n.targets?.length &&
  n.lineId &&
  n.type !== "亮点" &&
  n.type !== "核对" &&
  n.dimension !== "前后一致性" &&
  n.targets?.every((t) => t.id === n.lineId && t.boxes.length);
const rank = (n: Note) =>
  n.severity === "优先" ? 0 : n.severity === "优化" ? 2 : 1;

// Keep numbers, units and verbs bound to their entire sentence, including emphasis.
export function moveSentences(source:string,draft:string) {
  if (/未|不|仅|尚|但|除|计划|预计|目标|只|限于|此前|之后|因此|从而|其中|分别|相较|对比|基于此|团队|导师|他人|协助|负责|主导|测试环境|前者|后者|该项|上述|如下|首先|随后|最终|以上|以下/.test(source)) return;
  const available=source.split(/[。；]/).map(t=>t.trim()).filter(Boolean);
  const parts=draft.split(/([。；])/);
  if (available.length<2 || available.some(t=>unbold(t).includes("**"))) return;
  for (let i=0;i<parts.length;i+=2) {
    const text=parts[i].trim();
    if(!text)continue;
    const j=available.findIndex(t=>unbold(t)===text);
    if(j<0)return;
    parts[i]=available.splice(j,1)[0];
  }
  return available.length ? undefined : parts.join("");
}

// Map an approved extract back to Markdown. Never flatten links, code or inline styles.
function restore(source: string, draft: string) {
  // Plain text must meet the same extraction checks as rich text.
  const words = (s:string) => unbold(s).replace(/[。；，]/g, "");
  if (words(source) === words(draft) && !source.includes("**")) return draft;
  const identifiers = (s:string) => s.match(/[A-Za-z][A-Za-z0-9+#.-]*/g) ?? [];
  const retained = new Set(identifiers(draft));
  if (identifiers(source).some(term => !retained.has(term))) return;
  if (/尚未|未能|没有|仅限|仅在|计划|预计|目标|只在|不支持|限制为|不能/.test(source)
      && words(source) !== words(draft)) return;
  const moved=moveSentences(source,draft) ?? restoreCompact(source,draft);
  if(moved)return moved;
  const parts = draft.split(/([。；])/);
  const sentences = source.split(/[。；]/);
  let index = 0;
  for (let i = 0; i < parts.length; i += 2) {
    if (!parts[i].trim()) continue;
    while (
      index < sentences.length &&
      unbold(sentences[index]).trim() !== parts[i].trim()
    )
      index++;
    if (index === sentences.length || unbold(sentences[index]).includes("**"))
      return;
    parts[i] = sentences[index++].trim();
  }
  return parts.join("");
}

function revise(
  source: string,
  items: Note[],
  bold: boolean,
  compact: boolean,
) {
  let result = source;
  for (const n of items) {
    const word = n.quote;
    if (
      word &&
      (n.rule === "case" || n.rule === "wording") &&
      Object.prototype.hasOwnProperty.call(spelling, word) &&
      result.split(word).length === 2
    )
      result = result.replace(word, spelling[word]);
  }
  if (compact) {
    result = result
      .replace(/在此过程中，|在这一过程中，|在该项目中，|在本项目中，/g, "")
      .replace(/通过对([^，。；*]{2,15})进行优化/g, "通过优化$1")
      .replace(/对于([^，。；*]{2,16})进行了优化/g, "优化了$1")
      .replace(/为了能够/g, "为了")
      .replace(/从而实现了/g, "实现了")
      .replace(/采用了([^，。；*]{1,16})的方式/g, "采用$1")
      .replace(
        /完成从([^，。；*]{1,22})到([^，。；*]{1,22})的升级落地/g,
        "从$1升级到$2",
      )
      .replace(/开展了?横向 Benchmark/g, "做横向评测")
      .replace(/完成了对([^，。；*]{1,18})的优化/g, "优化了$1")
      .replace(/([\u4e00-\u9fa5A-Za-z]{4,20}。)\1/g, "$1");
  }
  if (bold) {
    const spans = [...result.matchAll(/\*\*([^*]+)\*\*/g)];
    if (spans.length >= 3) {
      const metric = spans
        .filter(
          (m) =>
            /\d/.test(m[1]) &&
            /%|提升|降|准确|耗时|延迟|回归用例|通过/.test(m[1]),
        )
        .pop();
      result = result.replace(/\*\*([^*]+)\*\*/g, (all, _, i) =>
        i === metric?.index || i === 0 ? all : _,
      );
    }
  }
  return result;
}

export function prepareProof(
  notes: Note[],
  entries: Pick<Entry, "pointIds" | "points">[],
  originals: Map<string, string>,
  tone: Tone = "经典",
) {
  const points = new Map<string, string>();
  for (const e of entries)
    e.pointIds?.forEach((id, i) => points.set(id, e.points[i]));
  const grouped = new Map<string, Note[]>();
  const out: Note[] = [];
  for (const n of notes) {
    if (!single(n) || !points.has(n.lineId!)) {
      out.push(n);
      continue;
    }
    const id = n.lineId!;
    const list = grouped.get(id);
    if (list) list.push(n);
    else grouped.set(id, [n]);
  }
  const cards = [...grouped].flatMap(([id, group]) =>
    issueGroups(group, points.get(id)!).map(items => ({id, items})),
  );
  for (const {id, items} of cards) {
    items.sort((a, b) => rank(a) - rank(b));
    const first = items[0];
    const n = { ...first };
    const source = originals.get(id);
    const compact = items.some(isBlock);
    const bold = items.some(styleIssue);
    const baseline = items.find((x) => x.rule === "C2");
    const timing = items.find((x) => x.rule === "timing");
    const promise = items.find((x) => x.rule === "cachePromise");
    const edit = items.find((x) => x.edit)?.edit;
    n.alternatives = timing?.alternatives;
    if (items.length > 1) {
      n.dimensions = [
        ...new Set(
          items.flatMap((x) => x.dimensions || [x.dimension || "表达质量"]),
        ),
      ];
      n.targets = [
        ...new Map(
          items
            .flatMap((x) => x.targets || [])
            .map((t) => [JSON.stringify(t), t]),
        ).values(),
      ];
      n.details = items
        .slice(1)
        .filter((x) => x.body !== n.body)
        .map((x) => ({ dimension: x.dimension, body: x.body }));
      n.quote = n.targets.length === 1 ? first.quote : undefined;
    }
    if (compact) {
      n.margin = items.some((x) => isBlock(x) && x.body.includes("另起一条"))
        ? "拆分"
        : "精简";
      if (first.rule === "L2") {
        const rows = first.title.match(/\d+ 行/)?.[0];
        n.title =
          tone === "mean"
            ? "写了这么长，重点在哪？"
            : tone === "幼师"
              ? "这段可以再写短一点"
              : rows
                ? "这段占了 " + rows + "，可以再精简"
                : "这段可以再精简";
      }
    }
    if (styleIssue(first))
      n.title =
        tone === "mean"
          ? "处处加粗，哪句才是重点？"
          : tone === "幼师"
            ? "少加粗几处，成果会更醒目"
            : "加粗太多，反而没有重点";
    if (baseline?.quote) {
      const clause = points
        .get(id)
        ?.split(/[。；，]|,(?!\d)/)
        .find((s) => s.includes(baseline.quote!))
        ?.trim();
      n.fill =
        "与【对照版本或时间段】相比，" + (clause || baseline.quote) + "。";
      if (first.rule === "C2")
        n.body = "补上对照版本或时间段，保留现有的变化幅度。";
    }
    if (
      items.some(
        (x) => x.rule === "W2" && x.targets?.some((t) => t.kind === "block"),
      )
    )
      n.margin = "去重";
    n.edit = undefined;
    const protectedLine = notes.some(
      (x) =>
        (x.type === "核对" || x.dimension === "前后一致性") &&
        x.targets?.some((t) => t.id === id),
    );
    if (
      source &&
      unbold(source) === points.get(id) &&
      !/[\x60~\\]|!\(|__|<\/?[a-z][^>]*>|\]\(|\[\[|\]\[/i.test(source) &&
      !protectedLine
    ) {
      const proposed =
        edit?.draft && edit.original === unbold(source)
          ? restore(source, edit.draft)
          : undefined;
      const base = promise?.quote
        ? omitPromise(source, promise.quote)
        : proposed || source;
      const candidate = revise(base, items, bold, compact);
      const numbers = (s: string) =>
        JSON.stringify(s.match(/\d+(?:[.,]\d+)*%?/g));
      const safe =
        candidate.trim() &&
        candidate !== source &&
        !incompleteDraft(candidate) &&
        (numbers(candidate) === numbers(source) || moveSentences(source,unbold(candidate))===candidate) &&
        !unbold(candidate).includes("**") &&
        !notes.some(
          (x) =>
            x.type === "亮点" &&
            x.lineId === id &&
            x.quote &&
            !unbold(candidate).includes(x.quote),
        );
      if (safe && !n.fill && !timing && (!promise || base !== source))
        n.edit = {
          original: source,
          draft: candidate,
          order: edit?.order ?? 0,
          action: "",
        };
      else if (edit) n.edit = { ...edit, original: source, draft: undefined };
    } else if (edit) n.edit = { ...edit, draft: undefined };
    if (compact) {
      const shorter =
        n.edit?.draft &&
        unbold(n.edit.draft).length < unbold(n.edit.original).length;
      if (shorter) n.margin = "精简";
      const message = shorter
        ? "删去重复铺垫，保留具体做法和结果。"
        : n.margin === "拆分"
          ? "先写要解决的问题和你的做法，另起一条说明验证过程与结果。"
          : "先删去重复背景，把篇幅留给关键动作和结果。";
      if (first.rule === "L2") n.body = message;
      for (const detail of n.details || [])
        if (items.some((x) => isBlock(x) && x.body === detail.body))
          detail.body = message;
    }
    if (n.edit && (promise || timing || n.fill || first.body === n.edit.action))
      n.edit.action = "";
    out.push(n);
  }
  return out;
}
