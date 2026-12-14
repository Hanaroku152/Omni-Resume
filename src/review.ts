import { inspectType } from "./eval/typography";
import guidance from "./eval/guidance.js?raw";
import journal from "./eval/journal.css?raw";
import brand from "./design/brand.css?raw";
import paperStyle from "./eval/paperView.css?raw";
import { captureManuscript, type Sheet, type Note } from "./eval/manuscript";
import type { scoreReport } from "./eval/competition";
import paperView from "./eval/paperView.js?raw";
import widgets from "./eval/report.js?raw";
import type { Evaluation, Facts, Entry, compare } from "./eval/engine";
import type { Comment } from "./eval/judge";
import shell from "./review.html?raw";
import type { Resume } from "./flow";
import { inline } from "./render";
import { checkContent, checkRendered } from "./productTools";

export type ReviewData = {
  run?: {
    mode: "deep" | "local" | "comment";
    previous?: number | null;
  };
  sheets?: Sheet[];
  notes?: Note[];
  score?: ReturnType<typeof scoreReport>;
  displayName?: string;
  name: string;
  pages: number;
  sections: string[];
  sectionLengths: number[];
  entries: Entry[];
  evaluation?: Evaluation & {
    localLayout?: boolean;
    readings?: import("./eval/synthesis").Synthesis["dimensions"];
    narrative?: import("./eval/synthesis").Narrative;
    diff: ReturnType<typeof compare>;
    comments: Comment[];
    source: string;
    deep?: boolean;
  };
  findings: {
    location: string;
    message: string;
    placeholderLines?: number;
    lineId?: string;
    page?: number;
  }[];
};

export function renderedRows(ink: HTMLElement) {
  const range = document.createRange();
  if (!range.getClientRects) return 0;
  range.selectNodeContents(ink);
  const centers: number[] = [];
  for (const rect of Array.from(range.getClientRects())) {
    if (!rect.width || !rect.height) continue;
    const y = rect.top + rect.height / 2;
    if (!centers.some(v => Math.abs(v-y) < rect.height * .55)) centers.push(y);
  }
  return centers.length;
}

function plain(source: string) {
  const template = document.createElement("template");
  template.innerHTML = inline(source);
  return template.content.textContent?.trim() ?? "";
}

export function collectReview(
  doc: Resume,
  root: HTMLElement,
  size: { width: number; height: number },
) {
  const pages = root.querySelectorAll(".resume-paper").length;
  const sections: string[] = [];
  const sectionLengths: number[] = [];
  const entries: ReviewData["entries"] = [];
  let current: ReviewData["entries"][number] | undefined;
  let group = "";
  const education: string[] = [],
    awards: string[] = [],
    distinctions: string[] = [];
  const skillLines: string[] = [];
  const locations = new Map<string, string>();
  const findings: ReviewData["findings"] = [];
  let placeholderLines = 0;
  for (const line of doc.lines) {
    if (line.kind === "section") {
      group = plain(line.text);
      sections.push(group);
      sectionLengths.push(0);
      current = undefined;
    } else if (line.kind === "entry") {
      const heading = plain(line.text);
      current = {
        id: line.id,
        group,
        title: heading.split(/[|｜]/)[0].trim(),
        heading,
        points: [],
        pointIds: [],
      };
      if (
        /项目|实习|工作|开源|实践|经历|experience|projects|科研|论文|发表|学术研究|publications|research/i.test(
          group,
        )
      )
        entries.push(current);
    } else if (
      current &&
      ["bullet", "ordered", "text"].includes(line.kind) &&
      line.text.trim()
    ) {
      current.points.push(plain(line.text));
      current.pointIds?.push(line.id);
    }
    if (sectionLengths.length && line.kind !== "section") {
      sectionLengths[sectionLengths.length - 1] += Array.from(
        plain(line.text).replace(/\s/g, ""),
      ).length;
    }
    if (
      /科研|论文|发表|学术研究|publications|research/i.test(group) &&
      !current &&
      ["bullet", "ordered", "text"].includes(line.kind) &&
      line.text.trim()
    ) {
      entries.push({
        id: line.id,
        title: plain(line.text).slice(0, 34),
        group,
        points: [plain(line.text)],
        pointIds: [line.id],
      });
    }
    if (line.kind !== "section") {
      if (/教育|学历|education/i.test(group)) education.push(plain(line.text));
      if (/教育|竞赛|奖项|荣誉|获奖|awards|education/i.test(group))
        awards.push(plain(line.text));
      if (
        /专利|发明|技术社区|技术分享|技术博客|社区影响|技术大会|技术文章/.test(
          line.text + group,
        )
      )
        distinctions.push(plain(line.text));
    }
    if (/技能|优势|skills/i.test(group)) skillLines.push(plain(line.text));
    const location = current?.title || group || "页首";
    locations.set(line.id, location);
  }
  for (const e of entries)
    if (
      !e.points.length &&
      /论文|科研|发表|学术研究|publications|research/i.test(e.group)
    ) {
      e.points.push(e.title);
      e.pointIds = [e.id];
    }
  for (const item of [
    ...checkContent(doc, pages, size),
    ...checkRendered(root),
  ]) {
    placeholderLines += item.placeholderLines ?? 0;
    const location = item.lineId && locations.get(item.lineId);
    findings.push({
      location:
        location ||
        (item.page == null ? "全文" : "第 " + (item.page + 1) + " 页"),
      message: item.message,
      placeholderLines: item.placeholderLines,
      lineId: item.lineId,
      page: item.page,
    });
  }
  const layout = findings
    .filter(f=>!f.placeholderLines)
    .map((f) => f.message)
    .filter((m) => !m.includes("填写"));
  if (!pages || document.fonts.status !== "loaded")
    findings.push({
      location: "排版",
      message: "预览尚未稳定，字体和分页加载后请重新检查。",
    });
  const bullets = Array.from(
    root.querySelectorAll<HTMLElement>(".resume-paper .row-bullet"),
  );
  // Count rendered text lines, grouping inline bold/link fragments on the same baseline.
  const rowCounts = new Map<string,number>();
  if (pages && document.fonts.status === "loaded") {
    for(const row of root.querySelectorAll<HTMLElement>(".resume-paper :is(.row-bullet,.row-ordered,.row-text)")){
      const ink=row.querySelector<HTMLElement>(".ink") || row;
      const id=row.dataset.edit || ink.dataset.edit || row.closest<HTMLElement>("[data-edit]")?.dataset.edit;
      if (!id) continue;
      const count = renderedRows(ink);
      if(count) rowCounts.set(id,(rowCounts.get(id)||0)+count);
    }
    for(const e of entries) if(e.pointIds) e.pointRows=e.pointIds.map(id=>rowCounts.get(id)||0);
  }
  const styles = bullets.map((el) =>
    getComputedStyle(el.querySelector(".ink") || el),
  );
  function median(values: number[]) {
    const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
    return sorted.length
      ? Number(sorted[Math.floor(sorted.length / 2)].toFixed(2))
      : null;
  }
  const chars = bullets.reduce((n, l) => n + (l.textContent?.length || 0), 0);
  const bold = bullets
    .flatMap((l) => Array.from(l.querySelectorAll("strong,b")))
    .reduce((n, l) => n + (l.textContent?.length || 0), 0);
  const text = doc.lines.map((l) => plain(l.text)).join("\n");
  const facts: Facts = {
    entries,
    typography: inspectType(root),
    education: education.join("\n"),
    distinctions,
    awards: awards.join("\n"),
    skills: skillLines.join(" "),
    layout,
    stable: !!pages && document.fonts.status === "loaded",
    contact: /[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\+?\d[ -]?){10,14}/i.test(
      text.split("\n").slice(0, 5).join("\n"),
    ),
    dateErrors: [
      ...text.matchAll(
        /\b((?:19|20)\d{2})(?:[.\/-](\d{1,2}))?\s*[-–—至~]\s*((?:19|20)\d{2})(?:[.\/-](\d{1,2}))?/g,
      ),
    ].filter(([, a, b, c, d]) => a > c || (a === c && Number(b) > Number(d)))
      .length,
    placeholders: placeholderLines,
    bodyPt: median(styles.map((s) => parseFloat(s.fontSize) * 0.75)),
    lineRatio: median(
      styles.map((s) => parseFloat(s.lineHeight) / parseFloat(s.fontSize)),
    ),
    boldRatio: chars ? Math.round((100 * bold) / chars) : null,
  };
  const data: ReviewData = {
    name: doc.name,
    displayName: plain(doc.lines.find(line => line.kind === "name")?.text ?? ""),
    pages,
    sections,
    sectionLengths,
    entries,
    findings,
  };
  return {
    data,
    facts,
    originals: new Map(doc.lines.map((l) => [l.id, l.text])),
    capture: captureManuscript(root, doc).catch(() => null),
  };
}

export function reviewHtml(data: ReviewData) {
  const payload = JSON.stringify(data).replaceAll("<", "\\u003c");
  return shell
    .replace("</style>", () => brand + paperStyle + journal + "\n</style>")
    .replace(
      "/*EVALUATION_WIDGETS*/",
      () => guidance + "\n" + widgets + "\n" + paperView,
    )
    .replace("/*REPORT_DATA*/null", () => payload);
}

export type LocateReview = (id: string, note: Note, target: number) =>
  "ok" | "changed" | "deleted" | "document" | "busy" | "expired";

export function openReview(
  data: ReviewData,
  onLocate?: LocateReview,
  changedLines?:()=>Set<string>|undefined,
) {
  const url = URL.createObjectURL(
    new Blob([reviewHtml(data)], { type: "text/html;charset=utf-8" }),
  );
  const tab = window.open("about:blank", "_blank");
  if (!tab) {
    URL.revokeObjectURL(url);
    return false;
  }
  if (!onLocate || typeof BroadcastChannel === "undefined") tab.opener = null;
  else {
    const channel = new BroadcastChannel(url);
    const notes = data.notes ?? [];
    channel.onmessage = ({ data: msg }) => {
      if (!Number.isInteger(msg?.index) || !Number.isInteger(msg?.target))
        return;
      const note = notes[msg.index],
        ref = note?.targets?.[msg.target];
      const result = ref?.id && ref.boxes.length ? onLocate(ref.id, note, msg.target) : "deleted";
      channel.postMessage({ result, index: msg.index, target: msg.target });
    };
    let last="";
    const timer = setInterval(() => {
      if (tab.closed) {
        channel.close();
        clearInterval(timer);
      } else if(changedLines){
        const ids=changedLines();
        if(!ids)return;
        const changed=notes.flatMap((n,i)=>n.targets?.some(t=>t.id&&ids.has(t.id))||n.lineId&&ids.has(n.lineId)?[i]:[]);
        const key=changed.join(",");
        if(key!==last){channel.postMessage({changed});last=key}
      }
    }, 1200);
  }
  tab.location.replace(url);
  window.setTimeout(() => URL.revokeObjectURL(url), 3600000);
  return true;
}
