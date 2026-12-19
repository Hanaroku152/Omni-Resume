import { inline } from "./render";
export function renderedRows(ink: HTMLElement) {
  const range = document.createRange();
  if (!range.getClientRects) return 0;
  range.selectNodeContents(ink);
  const centers: number[] = [];
  for (const rect of Array.from(range.getClientRects())) {
    if (!rect.width || !rect.height) continue;
    const y = rect.top + rect.height / 2;
    if (!centers.some((v) => Math.abs(v - y) < rect.height * 0.55))
      centers.push(y);
  }
  return centers.length;
}

export function plain(source: string) {
  const template = document.createElement("template");
  template.innerHTML = inline(source);
  return template.content.textContent?.trim() ?? "";
}
