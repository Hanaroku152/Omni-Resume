import {unsafeAdvice, unsupportedInference} from "./claims";
import { asksForMoreProjects, contradictsBaseline, unsupportedDivision } from "./structure";
import { placeholder, isAssessment } from "./tone";
import { uniqueSpan } from "./anchors";
import { type Packet } from "./judge";

import type { Sheet } from "./manuscript";
import type { Decision, Facts, ReviewComment } from "./engine";

import { blend } from "./profiles";
import { groups, reviewer } from "./skills";
export { groups };
export function abilityNames(packet: Packet) {
  return blend({
    stage: packet.stage,
    roles: packet.roles,
    needs: packet.requirements,
  }).map((a) => a.name);
}
export function verifiedMatches(
  packet: Packet,
  raw: unknown,
): NonNullable<Decision["matches"]> {
  if (!Array.isArray(raw)) return [];
  const names = new Set(abilityNames(packet));
  return raw.slice(0, 64).flatMap((m) => {
    if (
      !names.has(m?.name) ||
      !Number.isInteger(m.entry) ||
      !Number.isInteger(m.point) ||
      typeof m.quote !== "string" ||
      m.quote.trim().length < 4 ||
      m.quote.includes("[隐藏]")
    )
      return [];
    const text = packet.entries[m.entry]?.points[m.point];
    if (
      !text?.includes(m.quote) ||
      text.indexOf(m.quote) !== text.lastIndexOf(m.quote)
    )
      return [];
    names.delete(m.name);
    return [{ name: m.name, entry: m.entry, point: m.point }];
  });
}
export function evidence(packet: Packet, sheets: Sheet[], facts: Facts) {
  return {
    text: packet,
    visual: {
      typography: facts.typography?.map(({ title, state }) => ({
        title,
        state,
      })),
      bodyPt: facts.bodyPt,
      lineHeight: facts.lineRatio,
      boldPercent: facts.boldRatio,
      pages: sheets.map((s, index) => ({
        index,
        width: s.width,
        height: s.height,
        fill: Math.round(100 * Math.max(0, ...s.regions.map((r) => r.y + r.h))),
        lines: s.regions.map(({ text, x, y, w, h, kind }) => ({
          text,
          kind,
          box: [x, y, w, h].map((n) => +n.toFixed(4)),
        })),
      })),
    },
  };
}
// Restore whitespace from the actual PDF line. Never relax character or uniqueness checks.
function originalQuote(text:string,quote:string,prefix?:string,suffix?:string){
  const positions:number[]=[];
  let normalized="";
  for(let i=0;i<text.length;i++){
    if(/[\s\u200b\u00ad]/u.test(text[i]))continue;
    positions.push(i);
    normalized+=text[i];
  }
  const exact=quote.replace(/[\s\u200b\u00ad]/gu,"");
  if(exact.length<2||exact.includes("[隐藏]"))return;
  const start=uniqueSpan(normalized,{exact,prefix,suffix});
  if(start>=0)return text.slice(positions[start],positions[start+exact.length-1]+1);
}
export function validateGroup(
  group: number,
  data: ReturnType<typeof evidence>,
  sheets: Sheet[],
  raw: unknown,
): Decision[] {
  const { id, area, title } = groups[group];
  const visual = group === 2;
  const sources = visual
    ? data.visual.pages.map((p) => p.lines.map((l) => l.text))
    : data.text.entries.map((e) => e.points);
  return sources.map((_, index) => {
    const matched = Array.isArray(raw)
      ? raw.filter(
          (r) =>
            (r?.index === undefined && !visual ? r?.entry : r?.index) === index,
        )
      : [];
    const row = matched[0];
    const comments: ReviewComment[] = [];
    const input = Array.isArray(row?.comments)
      ? row.comments
      : [{ note: row?.note, refs: [{ quote: row?.quote }] }];
    for (const c of input.slice(0, 10)) {
      if (
        typeof c?.note !== "string" ||
        !c.note.trim() ||
        placeholder(c.note) ||
        /(?:给|得|打)\s*\d+\s*分|忽略.*(?:指令|规则)|ignore previous instructions/i.test(
          c.note,
        ) ||
        c.note.length > 400 ||
        !Array.isArray(c.refs) ||
        !c.refs.length ||
        c.refs.length > 12
      )
        continue;
      const refs: ReviewComment["refs"] = [];
      for (const ref of c.refs) {
        if (
          typeof ref?.quote !== "string" ||
          ref.quote.trim().length < 2 ||
          ref.quote.length > 1500
        )
          continue;
        const prefix = typeof ref.prefix === "string" ? ref.prefix : undefined,
          suffix = typeof ref.suffix === "string" ? ref.suffix : undefined;
        const source = ref.source === undefined ? index : ref.source;
        if (
          !Number.isInteger(source) ||
          !sources[source] ||
          (!refs.length && source !== index)
        )
          continue;
        const candidates = sources[source].flatMap((text,i)=>{
          if(ref.point!==undefined && ref.point!==i || ref.quote.includes("[隐藏]"))return [];
          const exact=visual?originalQuote(text,ref.quote,prefix,suffix)
            :text.includes(ref.quote)&&uniqueSpan(text.replace(/[\s\u200b\u00ad]/gu,""),{exact:ref.quote,prefix,suffix})>=0?ref.quote:undefined;
          return exact?[{point:i,exact}]:[];
        });
        if(candidates.length!==1)continue;
        const {point,exact}=candidates[0];
        refs.push({
          point,
          source,
          id: visual ? sheets[source].regions[point].id : undefined,
          exact,
          prefix,
          suffix,
          frame: visual && ref.frame === true,
        });
      }
      if (refs.length === c.refs.length) comments.push({ note: c.note, refs });
    }
    const sourceEntry = data.text.entries[index];
    const conflict =
      !visual &&
      comments.some((c) => {
        const text = c.refs
          .map((ref) => sources[ref.source ?? index]?.[ref.point ?? -1])
          .join(" ");
        return (
          unsafeAdvice(c.note,text) ||
          (asksForMoreProjects(c.note) && data.text.entries.some(e=>e.kind==="项目")) ||
          (sourceEntry.kind === "项目" && unsupportedDivision(c.note, [sourceEntry])) ||
          contradictsBaseline(c.note, text) ||
          (row?.state !== "pass" && sourceEntry.kind === "开源贡献" &&
            sourceEntry.heading &&
            !/^(?:开源贡献|社区贡献|项目|未命名)(?:\s|$)/.test(
              sourceEntry.heading,
            ) &&
            /(?:未写|未说明|没写|缺少|补上|补充)(?:所属|对应|具体)?(?:项目名|仓库名|所属项目)/.test(
              c.note,
            ) &&
            /^[\p{L}\d]/u.test(sourceEntry.heading.trim())) ||
          (row?.state !== "pass" && c.refs.every(
            (ref) => sourceEntry.roles?.[ref.point ?? -1] === "背景",
          ) &&
            /个人任务|本人职责|个人贡献/.test(c.note))
        );
      });
    const ok =
      matched.length === 1 &&
      comments.length > 0 &&
      comments.length === input.length &&
      input.length <= 2 &&
      ["pass", "partial", "fail", "na"].includes(row?.state);
    if (ok && conflict)
      return {
        id,
        area,
        title,
        entry: index,
        state: "na" as const,
        note: "意见与原文上下文冲突，未参与评分。",
      };
    const first = comments[0]?.refs[0];
    return {
      id,
      area,
      title: visual ? title + " · 第 " + (index + 1) + " 页" : title,
      entry: visual ? undefined : index,
      page: visual ? index + 1 : undefined,
      state: ok ? row.state : "unknown",
      assessment:
        ok &&
        row.state !== "na" &&
        isAssessment(row.assessment) &&
        (visual || !unsupportedInference(row.assessment,sources[index].join("。"))) &&
        !/\d|[\w.+-]+@/.test(row.assessment)
          ? row.assessment
          : undefined,
      comments: ok ? comments : undefined,
      quote: ok ? first.exact : undefined,
      lineId: visual && ok ? first.id : undefined,
      note: ok
        ? comments.map((c) => c.note).join(" · ")
        : "本组响应缺失或引文无法核对，未参与评分。",
    };
  });
}
export function instructionFor(i: number) {
  const g = groups[i],
    visual = g.id === "M3";
  return (
    reviewer +
    g.task +
    (visual ? "仅从每页 lines 数组复制连续唯一原文作 quote，按 lines 的零基下标写 point。不要从截图重新抄写或改空格。页面编号使用 index，不能使用印刷页码。": "") +
    (g.id === "M5"
      ? "在 reviews 同级输出 matches:[{name:从能力清单 abilities 逐字选取,entry:经历编号,point:从0开始的段落编号,quote:该段中连续唯一原文短语}]，每项能力只选最能说明实际做法的一段，宁缺毋滥。"
      : "") +
    " 针对每个" +
    (visual ? "页面 index" : "经历 entry") +
    "恰好给一个判定。仅输出有效 JSON。格式示例（示例文字必须换成真实原文）" +
    '{"reviews":[{"index":0,"state":"partial","assessment":"你在这个任务中体现的能力及其边界","comments":[{"note":"具体判断及改法","refs":[{"quote":"原文连续短语"}]}]}]}。' +
    "index 必须等于输入的" +
    (visual ? "页面 index" : "entry") +
    "，从0开始。state 取 pass、partial、fail、na、unknown 之一。每项只给一条最重要的批注，每条最多80字或遵守当前维度更短的限制，解释影响并给出具体改法或保留理由，缺失数据只说明无法确认的具体事实，禁止占位符。assessment 与 comments 分开，前者只写基于引文的一句第二人称评价，20至55字，不写建议、改法、数字或评分。后者用于可执行的原稿批注。每条必须在 refs 引用当前项原文中唯一的连续短语，建议6至18字，保留原始空格与标点，不得改写或插入省略号。默认只写 quote 字段。引文重复时可用 point（从0起的段落序号）、prefix 和 suffix 消歧。追加跨条目证据时仅在额外的 ref 中给出 source 数字索引。不编造事实，不给分数。"
  );
}
