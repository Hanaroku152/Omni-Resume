import { inspectType } from "./eval/typography";
import {captureManuscript} from "./editorCapture";
import type { Facts } from "./eval/engine";
import {describeLines,type ResumeDocument,type ReviewData} from "./eval/document";
export type {ReviewData} from "./eval/document";
export {openReview,reviewHtml,type LocateReview} from "./eval/output";
import type { Resume } from "./flow";
import { inline } from "./render";
import { checkContent, checkRendered } from "./productTools";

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

export function plain(source: string) {
  const template = document.createElement("template");
  template.innerHTML = inline(source);
  return template.content.textContent?.trim() ?? "";
}

export function collectReview(
  doc: Resume,
  root: HTMLElement,
  size: { width: number; height: number },
): ResumeDocument {
  const pages = root.querySelectorAll(".resume-paper").length;
  const {sections,sectionLengths,entries,locations,content}=describeLines(doc.lines.map(l=>({...l,text:plain(l.text)})));
  const findings: ReviewData["findings"] = [];
  let placeholderLines = 0;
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
  const facts: Facts = {
    entries,
    typography: inspectType(root),
    ...content,
    layout,
    stable: !!pages && document.fonts.status === "loaded",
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
