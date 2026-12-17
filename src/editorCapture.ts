import {measureDecorations} from "./eval/visualGeometry";
import type { Resume } from "./flow";
import type { Sheet } from "./eval/manuscript";
import { measure } from "./eval/anchors";
export async function captureManuscript(
  root: HTMLElement,
  doc: Resume,
): Promise<Sheet[]> {
  const papers = Array.from(
    root.querySelectorAll<HTMLElement>(".resume-paper"),
  );
  if (!papers.length) throw Error("未发现简历预览");
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.inert = true;
  host.style.cssText =
    "position:fixed;left:-50000px;top:0;pointer-events:none;width:max-content";
  const copies = papers.map((node) => {
    const copy = node.cloneNode(true) as HTMLElement;
    copy.style.transform = "none";
    copy.style.boxShadow = "none";
    copy
      .querySelectorAll(".selected,.armed,.flash-row")
      .forEach((el) => el.classList.remove("selected", "armed", "flash-row"));
    copy
      .querySelectorAll(
        ".picture-delete,.picture-resize,.moveable-control-box,.picture-page",
      )
      .forEach((el) => el.remove());
    copy
      .querySelectorAll<HTMLElement>(".paper-row,.floating-picture")
      .forEach((el) => {
        el.style.setProperty("outline", "none", "important");
        el.style.setProperty("box-shadow", "none", "important");
      });
    host.append(copy);
    return copy;
  });
  const kinds = new Map(doc.lines.map((l) => [l.id, l.kind]));
  (root.closest(".studio") ?? document.body).append(host);
  try {
    const { exportPaper } = await import("./domExport");
    await document.fonts.ready;
    const out: Sheet[] = [];
    for (const [page, copy] of copies.entries()) {
      await Promise.all(
        Array.from(copy.querySelectorAll("img")).map((img) =>
          img.decode().catch(() => {}),
        ),
      );
      const bounds = copy.getBoundingClientRect();
      const { left, top, width, height } = bounds;
      if (!width || !height) throw Error("页面尺寸不可用");
      const regions = Array.from(
        copy.querySelectorAll<HTMLElement>("[data-edit]"),
      )
        .map((el) => {
          const r = el.getBoundingClientRect(),
            id = el.dataset.edit!;
          const region = {
            id,
            page,
            kind: kinds.get(id) ?? "text",
            text: el.innerText.trim(),
            x: (r.left - left) / width,
            y: (r.top - top) / height,
            w: r.width / width,
            h: r.height / height,
          };
          measure(region, el, bounds);
          measureDecorations(region,el,bounds);
          return region;
        })
        .filter((r) => r.text);
      // html-to-image rounds fractional font sizes down while cloning.
      // Restore the measured values in the raster copy to preserve line breaks.
      const sizes = new Map<string, number>();
      for (const el of [copy, ...copy.querySelectorAll("*")]) {
        const px = getComputedStyle(el).fontSize;
        if (!sizes.has(px)) sizes.set(px, sizes.size);
        el.setAttribute("data-proof-font", String(sizes.get(px)));
      }
      // html-to-image freezes the measured width and height of every node as
      // inline px. A text box whose frozen width equals its own content width
      // (section titles, project links) then wraps its last glyph once the real
      // font size is restored, and the extra line paints over the next row.
      // Let those boxes size themselves again and keep their full height.
      const css = [
        ...Array.from(
          sizes,
          ([px, id]) =>
            '[data-proof-font="' + id + '"]{font-size:' + px + "!important}",
        ),
        ".paper-row,.flow-row,.row-entry>.entry-cell,.flow-row>.ink{height:auto!important}",
        ".row-entry>.entry-cell,.flow-row>.ink{width:auto!important}",
        ".row-entry:has(>.entry-cell:nth-child(2):last-child)>.entry-cell:last-child{flex:0 0 auto!important}",
      ].join("\n");
      const image = await exportPaper(copy, "png", css);
      if (!image.startsWith("data:image/png")) throw Error("页面图像为空");
      const privateBoxes = Array.from(
        copy.querySelectorAll(".floating-picture,img"),
      ).map((el) => {
        const b = el.getBoundingClientRect();
        return {
          page,
          x: (b.x - left) / width,
          y: (b.y - top) / height,
          w: b.width / width,
          h: b.height / height,
        };
      });
      out.push({ width, height, image, regions, privateBoxes });
    }
    return out;
  } finally {
    host.remove();
  }
}
