import {additionalSection} from "./eval/identity";
import type { Line } from "./flow";
import { describeLines, type ResumeDocument } from "./eval/document";
import { measureRuns } from "./eval/anchors";
import { placeholderMatches } from "./placeholders";
// All runs are expressed in upright page points, independent of raster scale.
export type Run = {
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
  bold?: boolean;
};
export type PdfPage = {
  width: number;
  height: number;
  image: string;
  runs: Run[];
  confidence?: number;
};
type PdfLine = Line & {
  page: number;
  runs: Run[];
  rows: number;
  lineRatios: number[];
  column: number;
};
const bullet = /^[•●▪◦◆■·➢►\uf0b7]|^[-*–]\s+|^\d{1,2}[、.)]\s+/;
const section =
  /^(?:教育(?:经历|背景|信息)?|学历(?:背景)?|(?:相关|主要|个人|校园|校内|工作与|工作及|社会|专业|技术|核心|在校|校外)?(?:实习|工作|项目|开源|实践|科研|竞赛|研究|志愿|社团|学习)(?:与工作|与实习|与实践|与项目|与科研)?(?:经历|经验|背景|履历|成果|介绍|展示|贡献|项目)?|(?:专业|个人|技术|职业|核心)?技能(?:及优势|与优势|特长|清单|证书|专长|栈)?|获奖(?:情况|经历|荣誉)?|荣誉(?:与奖项|奖项|证书|[与及]社区贡献|[与及]获奖)?|社区贡献|获奖与荣誉|honors(?:andawards)?|奖项|个人简介|自我评价|关于我|联系方式|个人信息|求职意向|论文发表|发表论文|education|(?:work|professional|internship|research)?experience|(?:selected)?projects?|(?:technical)?skills|awards|publications|summary|contact|languages|certifications)$/i;
const dated = /(?:19|20)[\dxX]{2}[.年/-]\s*[\dxX]{1,2}/;
const join = (a: string, b: string) =>
  a + (/[a-z\d]$/i.test(a) && /^[a-z\d]/i.test(b) ? " " : "") + b;
const median = (a: number[]) =>
  a.length
    ? +a.sort((x, y) => x - y)[Math.floor(a.length / 2)].toFixed(2)
    : null;
function order(page: PdfPage) {
  const rows: Run[][] = [];
  for (const r of [...page.runs].sort(
    (a, b) => a.y + a.h / 2 - b.y - b.h / 2,
  )) {
    const last = rows.at(-1)?.[0];
    if (
      last &&
      Math.abs(last.y + last.h / 2 - r.y - r.h / 2) <
        Math.min(last.h, r.h) * 0.48
    )
      rows.at(-1)!.push(r);
    else rows.push([r]);
  }
  rows.forEach((row) => row.sort((a, b) => a.x - b.x));
  // A persistent vertical gutter must have substantial text on both sides.
  let cut = 0,
    best = 0;
  for (let i = 23; i <= 74; i++) {
    const x = (page.width * i) / 100,
      gap = page.width * 0.012;
    let left = 0,
      right = 0,
      cross = 0;
    for (const row of rows) {
      if (row.some((r) => r.x < x + gap && r.x + r.w > x - gap)) {
        cross++;
        continue;
      }
      if (row.some((r) => r.x < x)) left++;
      if (row.some((r) => r.x > x && !dated.test(r.text))) right++;
    }
    const weight = Math.min(left, right) - cross * 3;
    if (weight >= 4 && cross < rows.length * 0.14 && weight > best) {
      best = weight;
      cut = x;
    }
  }
  if (!cut) return rows.map((row) => ({ row, column: 0 }));
  const cols = [[], [], []] as Run[][][];
  for (const row of rows) {
    if (row.some((r) => r.x < cut && r.x + r.w > cut)) {
      cols[0].push(row);
      continue;
    }
    for (const i of [1, 2]) {
      const part = row.filter((r) => (i === 1 ? r.x < cut : r.x >= cut));
      if (part.length) cols[i].push(part);
    }
  }
  return cols.flatMap((col, column) => col.map((row) => ({ row, column })));
}
export function readLines(pages: PdfPage[]) {
  const lines: PdfLine[] = [];
  let group = "";
  let margin: number | undefined;
  // Keep the first occurrence for contacts. Repeated edge furniture on later
  // pages must not attach to the preceding employer.
  const edges=new Map<string,Set<number>>();
  const marginKey=(p:PdfPage,r:Run)=>r.y<p.height*.055 || r.y>p.height*.945 ? r.text.trim():"";
  pages.forEach((p,i)=>p.runs.forEach(r=>{
    const key=marginKey(p,r);
    if(key.length<4 || key.length>70 || dated.test(key)||bullet.test(key)||section.test(key)||additionalSection.test(key))return;
    const seen=edges.get(key)??new Set<number>();seen.add(i);edges.set(key,seen);
  }));
  pages.forEach((p, page) => {
    const size = median(p.runs.map((r) => r.h)) ?? 10;
    let employerX: number | undefined;
    const ordered=order({...p,runs:p.runs.filter(r=>{
      const seen=edges.get(marginKey(p,r));
      return !seen || seen.size<2 || seen.values().next().value===page;
    })});
    for (const [index,{ row, column }] of ordered.entries()) {
      const first = row[0],
        prev = lines.at(-1);
      let text = "";
      row.forEach((r, i) => {
        const last = row[i - 1];
        const gap = last ? r.x - last.x - last.w : 0;
        text +=
          (last && gap > r.h * 0.24 && !/\s$/.test(text) ? " " : "") + r.text;
      });
      text = text
        .replace(/[\ue000-\uf8ff\uFFFD]/g, "")
        .replace(/ {2,}/g, " ")
        .trim();
      if (!text) continue;
      const key = text.replace(/[\s:：|｜·•\ue000-\uf8ff]/g, "");
      if (/^(?:第\d+页(?:共\d+页)?|\d+\/\d+|page\d+(?:of\d+)?)$/i.test(key) && (first.y<p.height*.1 || first.y>p.height*.9)) continue;
      const isSection = section.test(key) || additionalSection.test(key);
      const isBullet = bullet.test(text);
      const last = prev?.runs.at(-1);
      const same = prev && prev.page === page && prev.column === column;
      if (prev && !same && prev.page === page) {
        group = "";
        margin = undefined;
      }
      // PDF lists can use vector dots with no corresponding text character.
      const indent = margin == null ? 0 : (first.x - margin) / size;
      // A short icon or superscript should not decide the baseline of a whole row.
      const unit = median(row.map((r) => r.h)) ?? size;
      const gapY = last ? first.y - last.y : Infinity;
      const appendRow = (line: PdfLine, subheading = false) => {
        if (
          !subheading &&
          last &&
          Math.abs(last.h - unit) < unit * 0.15 &&
          gapY > unit * 0.7
        )
          line.lineRatios.push(gapY / unit);
        line.text = subheading
          ? line.text + " ｜ " + text
          : join(line.text, text);
        line.runs.push(...row);
        line.rows++;
      };
      const continues =
        same &&
        prev.kind === "bullet" &&
        !isBullet &&
        !isSection &&
        !/[。！？；]$/.test(prev.text) &&
        !dated.test(text) &&
        first.x >= prev.runs[0].x - size * 0.4 &&
        gapY <= Math.max(size, unit) * 2.15 &&
        (/[和与及为将从至、，或在]$/.test(prev.text) ||
          /^\d+\s*(?:路|卡|核|个|次|台|并发)/.test(text));
      const lead = /^[^：:。；]{1,18}[：:](?!\/)/.test(text);
      const skills = /技能|skills/i.test(group);
      const bodyStart =
        lead ||
        skills ||
        (first.bold &&
          first.h <= size * 1.05 &&
          !dated.test(text) &&
          /[。；]/.test(text));
      const inferred =
        indent > 0.65 &&
        indent < 4.2 &&
        bodyStart &&
        !/求职意向|求职方向/.test(text);

      const next=ordered[index+1];
      const scanHeading=p.confidence!=null && same && prev.kind==="bullet" &&
        Math.abs(indent)<.65 && text.length>=2 && text.length<=28 && !/[：:。；，,]/.test(text) &&
        next?.column===column && bullet.test(next.row.map(r=>r.text).join("").trim()) &&
        /项目|经历|工作|实习|作品|projects?|experience/i.test(group);
      const heading =
        !isBullet &&
        text.length < 105 &&
        !/[。；.!?]$/.test(text) &&
        (scanHeading || dated.test(text) ||
          /[|｜]/.test(text) ||
          (p.confidence == null &&
            (first.h > size * 1.12 ||
              (first.bold && text.length < 30 && !/[：:。]/.test(text)))));
      let kind: Line["kind"] = "text";
      // A company banner can put the role and dates on a second aligned line.
      if(same && prev.kind==="entry" && !dated.test(prev.text) &&
        /^(?:19|20)\d{2}[年./-]\d{1,2}月?\s*[-—–至~～]+\s*(?:(?:19|20)\d{2}[年./-]\d{1,2}月?|至今|今|present)$/i.test(text)
        && gapY<=size*2.6){appendRow(prev,true);continue;}
      const roleLine = same && prev.kind === "entry" &&
        /实习|工作|internship|employment/i.test(group) &&
        !dated.test(prev.text) && dated.test(text) && !isBullet &&
        gapY < size * 2 && Math.abs(first.x - prev.runs[0].x) < size &&
        /[|｜]/.test(prev.text) && /[|｜]/.test(text) &&
        /开发|工程师|实习|设计|运营|产品|研究|分析|engineer|intern/i.test(text);
      if (roleLine) {
        employerX = first.x;
        appendRow(prev, true);
        continue;
      }
      // Two-line internship headers can put the repository and dates below the employer.
      const subheading =
        same &&
        prev.kind === "entry" &&
        /实习|工作|internship|employment/i.test(group) &&
        /公司|实习|工程师|研究院|intern|engineer/i.test(prev.text) &&
        !dated.test(prev.text) &&
        gapY < size * 2.6 &&
        !isBullet &&
        !isSection &&
        /^(?:(?:https?:\/\/)?github\.com\/)?[\w.-]+\s*\/\s*[\w.-]+(?:\s|$|[|｜])/i.test(
          text,
        ) &&
        (dated.test(text) || /stars/i.test(text));
      if (subheading || continues) {
        appendRow(prev, subheading);
        continue;
      }
      if (isSection) {
        kind = "section";
        margin = row.find((r) => /[\p{L}\p{N}]/u.test(r.text))?.x ?? first.x;
        group = key;
        text = key;
      } else if (!prev && text.length <= 30 && !/@|\d{6}/.test(text))
        kind = "name";
      else if (isBullet || inferred) kind = "bullet";
      else if (
        group &&
        !skills &&
        !lead &&
        (prev?.kind === "section" ||
          (heading && !/求职意向|求职方向/.test(text)))
      )
        kind = "entry";
      else if (
        same &&
        !lead &&
        last &&
        ["bullet", "text"].includes(prev.kind) &&
        gapY < unit * 1.95 &&
        first.x >= prev.runs[0].x - first.h * 0.4 &&
        !/[。！？；]$/.test(prev.text)
      ) {
        appendRow(prev);
        continue;
      }
      // Short bold workstream headings aligned with the body belong to this job.
      if (kind === "entry" && employerX != null && same &&
          first.x < employerX - size && first.bold && !dated.test(text) &&
          !/[|｜]/.test(text)) kind = "text";
      if (kind === "entry" || kind === "section" || !same) employerX = undefined;
      lines.push({
        page,
        column,
        ...(kind === "bullet" && indent > (isBullet ? 1.05 : 2.05)
          ? { depth: 1 }
          : {}),
        id: "pdf-" + lines.length,
        kind,
        text,
        runs: [...row],
        rows: 1,
        lineRatios: [],
      });
    }
  });
  return lines;
}

// Keep original PDF coordinates. Paragraphs may cover several printed lines.
export function pdfDocument(name: string, pages: PdfPage[], corrections:Record<string, PdfLine["kind"]>={},groups:Record<string,string>={},texts:Record<string,string>={}): ResumeDocument {
  const lines = readLines(pages);
  for(const line of lines) line.text = texts[line.id] ?? line.text;
  for(const line of lines) if(corrections[line.id])line.kind=corrections[line.id];
  if (!lines.length) throw Error("没有识别到简历文字，请换用清晰的 PDF。");
  const { sections, sectionLengths, entries, content } = describeLines(lines.map(line=>line.kind==="section"&&groups[line.id]?{...line,text:groups[line.id]}:line));
  const scanPages = pages.flatMap((p,i) => p.confidence != null ? [i+1] : []);
  const reliable = lines.filter(l=>pages[l.page].confidence == null);
  const rowCounts = new Map(reliable.map((l) => [l.id, l.rows]));
  for (const entry of entries)
    entry.pointRows = entry.pointIds?.map((id) => rowCounts.get(id) ?? 0);
  const sheets = pages.map(({ width, height, image }, page) => ({
    width,
    height,
    image,
    regions: lines
      .filter((l) => l.page === page)
      .map(({ id, kind, text, runs }) => {
        const x = Math.min(...runs.map((r) => r.x)) / width;
        const y = Math.min(...runs.map((r) => r.y)) / height;
        const w = Math.max(...runs.map((r) => r.x + r.w)) / width - x;
        const h = Math.max(...runs.map((r) => r.y + r.h)) / height - y;
        const region = { id, kind, text, page, x, y, w, h };
        measureRuns(
          region,
          runs.map((r) => ({
            text: r.text.replace(/[\ue000-\uf8ff\uFFFD]/g, ""),
            box: {
              page,
              x: r.x / width,
              y: r.y / height,
              w: r.w / width,
              h: r.h / height,
            },
          })),
        );
        return region;
      }),
  }));
  const scanned = !reliable.length;
  const layout = sheets.flatMap((sheet, i) =>
    !scanPages.includes(i+1) && sheet.regions.at(-1)?.kind === "section"
      ? ["第 " + (i + 1) + " 页末尾只有模块标题，请核对分页。"]
      : [],
  );
  const body = reliable
    .filter((l) => l.kind === "bullet" || l.kind === "text")
    .flatMap((l) => l.runs);
  const ratios = reliable.flatMap((l) => l.lineRatios);
  const chars = body.reduce((n, r) => n + r.text.length, 0);
  const bold = body.reduce((n, r) => n + (r.bold ? r.text.length : 0), 0);
  const placeholders = lines.filter(
    (l) => !placeholderMatches(l.text).next().done,
  );
  const findings = placeholders.map((l) => ({
    lineId: l.id,
    page: l.page,
    location: "第 " + (l.page + 1) + " 页",
    message: "请核对示例信息或占位符。",
    placeholderLines: 1,
  }));
  return {
    data: {
      sourceKind: "pdf",
      name,
      displayName: lines.find((l) => l.kind === "name")?.text,
      pages: pages.length,
      sections,
      sectionLengths,
      entries,
      findings,
    },
    facts: {
      ...content,
      entries,
      pdfSource: true,
      layout,
      stable: !scanned,
      scanPages,
      placeholders: placeholders.length,
      bodyPt: scanned
        ? null
        : median(
            body.filter((r) => /[\p{L}\p{N}]/u.test(r.text)).map((r) => r.h),
          ),
      lineRatio: scanned || ratios.length < 3 ? null : median(ratios),
      boldRatio:
        scanned || !chars || !bold ? null : Math.round((100 * bold) / chars),
    },
    originals: new Map(lines.map((l) => [l.id, l.text])),
    capture: Promise.resolve(sheets),
  };
}
