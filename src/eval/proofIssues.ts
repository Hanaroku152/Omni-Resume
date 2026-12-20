import {conflictsWithText} from "./proofContext";
import type {Impact} from "./proofReview";
import { originalQuote } from "./anchors";
import {unsafeAdvice} from "./claims";
import {asserted} from "./claims";
import {
  asksForMoreProjects,
  unsupportedDivision,
  contradictsBaseline,
} from "./structure";
import type { Entry } from "./engine";
import type { Packet } from "./judge";
import type { Note } from "./manuscript";
import type { Anchor } from "./anchors";

const categories = [
  "语言表达",
  "叙事逻辑",
  "技术合理性",
  "成果说服力",
  "前后一致性",
  "内容价值",
];
export type Finding = {
  highlight?: boolean;
  impact?:Impact;
  reviewId?:string;
  dimension: string;
  title: string;
  body: string;
  refs: { entry: number; point: number; quote: string; block?:boolean }[];
};

// Keep factual conflicts even if the model puts a wording suggestion first.
export function prioritizeFindings(items:Finding[]) {
  const priority=(f:Finding)=>f.dimension==="前后一致性" || f.impact==="critical" ? 3 :
    f.impact==="core" ? 2 : f.impact==="minor" ? 0 : 1;
  let ordinary=0;
  return [...items].sort((a,b)=>priority(b)-priority(a)).filter(f=>priority(f)===3 || ordinary++<2);
}

// Synthesis can cite only unique excerpts from points it actually received.
export function verifiedFindings(raw: unknown, packet: Packet): Finding[] {
  if (!Array.isArray(raw)) return [];
  const out: Finding[] = [];
  for (const row of raw) {
    if (
      !row ||
      !categories.includes(row.dimension) ||
      typeof row.title !== "string" ||
      typeof row.body !== "string" ||
      !row.title.trim() ||
      row.title.length > 40 ||
      !row.body.trim() ||
      row.body.length > 220 ||
      !Array.isArray(row.refs) ||
      !row.refs.length
    )
      continue;
    const refs: Finding["refs"] = [];
    for (const r of row.refs) {
      if (
        !Number.isInteger(r?.entry) ||
        !Number.isInteger(r.point) ||
        typeof r.quote !== "string" ||
        r.quote.includes("[隐藏]") || r.quote.trim().length < 2
      )
        break;
      const source = packet.entries[r.entry]?.points[r.point];
      const exact = source && originalQuote(source,r.quote);
      if (!exact) {
        // A repeated excerpt is safe only as one whole, uniquely identified point.
        // Never use it for claims comparing two different locations.
        const q=r.quote.trim();
        if (source && row.refs.length===1 && row.dimension!=="前后一致性" &&
          q.length>=4 && source.indexOf(q)>=0 && source.indexOf(q)!==source.lastIndexOf(q) &&
          !source.includes("[隐藏]") && packet.entries[r.entry].points.filter(p=>p.includes(q)).length===1)
          refs.push({entry:r.entry,point:r.point,quote:q,block:true});
        break;
      }
      if (
        refs.some(
          (x) =>
            x.entry === r.entry && x.point === r.point && x.quote === exact,
        )
      )
        break;
      refs.push({ entry: r.entry, point: r.point, quote: exact });
    }
    if (
      row.dimension === "前后一致性" &&
      refs.length === 2 &&
      refs[0].entry === refs[1].entry &&
      refs[0].point === refs[1].point &&
      (refs[0].quote.includes(refs[1].quote) ||
        refs[1].quote.includes(refs[0].quote))
    )
      continue;
    if (
      refs.length !== row.refs.length ||
      (row.dimension === "前后一致性" && refs.length < 2)
    )
      continue;
    const message = row.title + " " + row.body;
    const projects = refs
      .map((r) => packet.entries[r.entry])
      .filter((e) => e.kind === "项目");
    if (
      refs.some(r=>conflictsWithText(message,packet.entries[r.entry].points,r.point)) ||
      unsafeAdvice(message,refs.map(r=>packet.entries[r.entry].points[r.point]).join("。")) ||
      asksForMoreProjects(message) ||
      (projects.length && unsupportedDivision(message, projects)) ||
      refs.some((r) =>
        contradictsBaseline(message, packet.entries[r.entry].points[r.point],r.quote),
      )
    )
      continue;
    out.push({
      ...(["critical","core","minor"].includes(row.impact)?{impact:row.impact}:{}),
      dimension: row.dimension,
      title: row.title.trim(),
      body: row.body.trim(),
      refs,
    });
  }
  return out;
}

type Source = Pick<
  Entry,
  "id" | "points" | "pointIds" | "heading" | "pointRows"
> &
  Partial<Pick<Entry, "title" | "group">>;
export function proofIssues(
  entries: Source[],
  findings: Finding[],
  attach: (n: Note, refs: Anchor[]) => void,
) {
  const periods: {
    start: number;
    end: number;
    id: string;
    exact: string;
    title: string;
  }[] = [];
  for (const e of entries) {
    const heading = e.heading || "";
    const range = heading.match(
      /(20\d\d)[.年/-](0?[1-9]|1[0-2])月?\s*(?:[-—–~至]|到)\s*(20\d\d)[.年/-](1[0-2]|0?[1-9])(?!\d)月?/,
    );
    if (
      range &&
      /实习|工作|intern|employment/i.test((e.group || "") + heading)
    ) {
      const start = +range[1] * 12 + +range[2],
        end = +range[3] * 12 + +range[4];
      const ref = { id: e.id, exact: range[0] };
      if (end < start)
        attach(
          {
            title: "结束月份早于开始月份",
            dimension: "前后一致性",
            type: "核对",
            rule: "dates",
            body: "请对照实际入职和离职时间，核实年月顺序。",
          },
          [ref],
        );
      else if (!/远程|兼职|非全职|part.time|remote/i.test(heading)) {
        for (const p of periods) {
          if (
            !p.title ||
            !e.title ||
            p.title === e.title ||
            Math.min(end, p.end) <= Math.max(start, p.start)
          )
            continue;
          attach(
            {
              title: "两段经历的时间有重叠",
              dimension: "前后一致性",
              type: "核对",
              rule: "dates",
              body:
                p.title +
                "与" +
                e.title +
                "的任职时间有交集。请核对起止月份，若确实同期进行，可注明实际工作形式。",
            },
            [{ id: p.id, exact: p.exact }, ref],
          );
        }
        periods.push({ ...ref, start, end, title: e.title || "" });
        // Ask for scope only when multiple leadership claims need context.
        const leads = e.points.flatMap((p,i)=>/主导|牵头|独立负责/.test(asserted(p)) && e.pointIds?.[i] ? [{id:e.pointIds[i],exact:p}] : []);
        if (end-start<=3 && leads.length>=2 && !e.points.some(p=>/分工|我负责.{1,32}(?:同事|团队)|协作方/.test(p)))
          attach({title:"说明短期实习中的个人职责",dimension:"成果说服力",type:"建议",rule:"scope",
            body:"这段实习里有多项由你主导的工作。选一项讲清你独立决定了什么、谁配合落地，以及如何验收。"},leads.slice(0,2));
      }
    }
    e.points.forEach((text, i) => {
      const id = e.pointIds?.[i];
      if (!id) return;
      const mark = (match: RegExpMatchArray, n: Note) => {
        const pos = match.index!;
        attach(n, [
          {
            id,
            exact: match[0],
            prefix: text.slice(0, pos),
            suffix: text.slice(pos + match[0].length),
          },
        ]);
      };
      for (const m of text.matchAll(
        /(?<![\w/.@-])(?:Mysql|MySql|Github|Javascript|Typescript)(?![\w/.@-])/g,
      )) {
        const proper = ["MySQL", "GitHub", "JavaScript", "TypeScript"].find(
          (s) => s.toLowerCase() === m[0].toLowerCase(),
        );
        if (proper)
          mark(m, {
            rule: "case",
            dimension: "语言表达",
            title: "统一 " + proper + " 的写法",
            body: "建议将「" + m[0] + "」改为「" + proper + "」。",
            type: "建议",
            severity: "优化",
          });
      }
      for (const m of text.matchAll(
        /负责参与|参与负责|负责负责|通过通过|实现了实现/g,
      )) {
        mark(m, {
          rule: "wording",
          dimension: "语言表达",
          title: "「" + m[0] + "」动词重复",
          body: m[0].includes("参与")
            ? "独立承担的部分用「负责」，共同完成的部分用「参与」。选择符合实际职责的一个动词。"
            : "删去重复的动词，保留原句的动作和结果。",
          type: "建议",
          severity: "优化",
        });
      }
      for (const m of text.matchAll(
        /(?:从|由)\s*(\d+(?:\.\d+)?)\s*(ms|秒|毫秒|分钟|MB|次|s)\s*(?:降至|降低至|降到|降低到|提升至|提高至|增至)\s*(\d+(?:\.\d+)?)\s*\2[，,、\s]*(?:降幅|增幅|提升|降低|下降|减少|增长)(?:了|为|达)?\s*(\d+(?:\.\d+)?)\s*[%％]/g,
      )) {
        const change = (Math.abs(+m[1] - +m[3]) / +m[1]) * 100;
        if (+m[1] > 0 && Math.abs(change - +m[4]) > 1)
          mark(m, {
            rule: "change",
            dimension: "前后一致性",
            type: "核对",
            title: "变化幅度与起止值对不上",
            body:
              "按这组起止值计算，变化幅度约为 " +
              Number(change.toFixed(1)) +
              "%。请核对原始数据和比较口径。",
          });
      }
    });
  }
  for (const f of findings) {
    const refs = f.refs.flatMap<Anchor>((r) => {
      const e = entries[r.entry],
        id = e?.pointIds?.[r.point],
        s = e?.points[r.point];
      if(id && r.block && s?.includes(r.quote))return [{id}];
      return id &&
        s?.includes(r.quote) &&
        s.indexOf(r.quote) === s.lastIndexOf(r.quote)
        ? [{ id, exact: r.quote }]
        : [];
    });
    if (refs.length === f.refs.length)
      attach(
        {
          dimension: f.dimension,
          rule: "proof",
          ...(new Set(f.refs.map(r=>r.entry)).size===1?{entry:f.refs[0].entry}:{}),
          ...(f.impact?{impact:f.impact}:{}),
          ...(f.reviewId?{reviewId:f.reviewId}:{}),
          type: f.highlight ? "亮点" : "AI",
          title: f.title,
          body: f.body,
          severity: f.highlight
            ? "参考"
            : f.dimension === "前后一致性" || f.impact==="critical"
              ? "优先"
              : f.impact==="minor" || (!f.impact && /语言表达|内容价值/.test(f.dimension))
                ? "优化"
                : "建议",
        },
        refs,
      );
  }
}

export function sourceOrder(notes: Note[]) {
  const start = (note: Note) =>
    note.targets
      ?.flatMap((t) => t.boxes)
      .sort((a, b) => a.page - b.page || a.y - b.y || a.x - b.x)[0];
  return notes.sort((a, b) => {
    const x = start(a),
      y = start(b);
    return x && y
      ? x.page - y.page || x.y - y.y || x.x - y.x
      : Number(!!y) - Number(!!x);
  });
}
