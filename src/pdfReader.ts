import { getDocument, GlobalWorkerOptions, Util } from "pdfjs-dist";
import workerURL from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { mergeRecognized, needsSupplement } from "./pdfCoverage";
import type { PdfPage, Run } from "./pdfLayout";
GlobalWorkerOptions.workerSrc = workerURL;
const assets = new URL("../reader/", new URL(import.meta.url)).href;

// Local timings contain no document or file identifiers.
function measureOCR(stage: string, start: number) {
  const name = "omni.ocr." + stage;
  if (performance.getEntriesByName(name).length >= 32)
    performance.clearMeasures(name);
  performance.measure(name, { start });
}
async function scanner() {
  let started = performance.now();
  const { createWorker, OEM } = await import("tesseract.js");
  measureOCR("module", started);
  started = performance.now();
  return createWorker(["chi_sim", "eng"], OEM.LSTM_ONLY, {
    workerPath: assets + "worker.min.js",
    corePath: assets + "tesseract-core-lstm.wasm.js",
    langPath: assets.slice(0, -1),
    cacheMethod: "none",
    workerBlobURL: false,
    logger: ({ status, progress }) => {
      if (
        progress === 1 &&
        [
          "loading tesseract core",
          "initializing tesseract",
          "loading language traineddata",
          "initializing api",
        ].includes(status)
      ) {
        measureOCR(status, started);
        started = performance.now();
      }
    },
  });
}

export async function parsePDF(
  file: File,
  status: (s: string) => void,
  signal: AbortSignal,
  force = false,
) {
  if (file.size > 22 * 1024 * 1024) throw Error("请选择 22 MB 以内的 PDF。");
  const data = new Uint8Array(await file.arrayBuffer());
  if (!new TextDecoder().decode(data.subarray(0, 1024)).includes("%PDF-"))
    throw Error("没有识别到 PDF 文件，请检查格式。");
  signal.throwIfAborted();
  const task = getDocument({
    data,
    cMapUrl: assets + "cmaps/",
    cMapPacked: true,
    standardFontDataUrl: assets + "standard_fonts/",
    wasmUrl: assets + "wasm/",
    maxImageSize: 32_000_000,
    enableXfa: false,
    stopAtErrors: true,
  });
  let ocr: Awaited<ReturnType<typeof scanner>> | undefined;
  const cancel = () => {
    void task.destroy();
    void ocr?.terminate();
    ocr = undefined;
  };
  signal.addEventListener("abort", cancel, { once: true });
  const pages: PdfPage[] = [];
  try {
    const doc = await task.promise;
    if (doc.numPages > 12)
      throw Error("请选取简历所在的页面，最多支持 12 页。");
    for (let n = 1; n <= doc.numPages; n++) {
      signal.throwIfAborted();
      status("正在读取第 " + n + " / " + doc.numPages + " 页");
      const page = await doc.getPage(n);
      const view = page.getViewport({ scale: 1 });
      const { width, height } = view;
      const scale = Math.min(2.75, 2400 / Math.max(width, height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(width * scale);
      canvas.height = Math.ceil(height * scale);
      await page.render({ canvas, viewport: page.getViewport({ scale }) })
        .promise;
      const content = await page.getTextContent();
      let runs: Run[] = [];
      let confidence: number | undefined;
      for (const item of content.items) {
        if (!("str" in item) || !item.str.trim()) continue;
        const [a, b, c, d, x, base] = Util.transform(
          view.transform,
          item.transform,
        );
        const h = Math.hypot(c, d),
          w = item.width * view.scale * page.userUnit;
        if (
          !h ||
          !w ||
          Math.abs(b) > Math.abs(a) ||
          x + w <= 0 ||
          base < 0 ||
          base > height + h ||
          x >= width
        )
          continue;
        const style = content.styles[item.fontName];
        const font = page.commonObjs.has(item.fontName)
          ? page.commonObjs.get(item.fontName)
          : null;
        const y = Math.max(0, base - h * (style?.ascent ?? 0.85));
        runs.push({
          text: item.str,
          x,
          y,
          // Retain the original extent so a clipped run remains measurable.
          w,
          h,
          bold: !!font?.bold || /bold|heavy/i.test(font?.name ?? ""),
        });
      }
      const text = runs.map((r) => r.text).join("");
      const full =
        force || text.trim().length < 16 || /[\uFFFD\u0000]{2}/.test(text);
      if (full || needsSupplement(canvas, runs, width, height)) {
        const native = full ? [] : runs;
        status("正在本机识别第 " + n + " 页的图片文字，首次加载需要一些时间");
        try {
          const cold = !ocr;
          ocr ??= await scanner();
          signal.throwIfAborted();
          const recognitionStart = performance.now();
          const { data: result } = await ocr.recognize(
            canvas,
            {},
            { blocks: true, text: true },
          );
          measureOCR(cold ? "firstPage" : "nextPage", recognitionStart);
          confidence = result.confidence;
          runs = [];
          for (const block of result.blocks ?? [])
            for (const para of block.paragraphs)
              for (const line of para.lines) {
                for (const word of line.words) {
                  const { x0, x1 } = word.bbox;
                  const { y0, y1 } = line.bbox;
                  if (word.text.trim())
                    runs.push({
                      text: word.text,
                      x: x0 / scale,
                      y: y0 / scale,
                      w: (x1 - x0) / scale,
                      h: (y1 - y0) / scale,
                    });
                }
              }
          if (!full) runs = mergeRecognized(native, runs);
          if (
            confidence < 35 ||
            runs
              .map((r) => r.text)
              .join("")
              .trim().length < 8
          )
            throw Error(
              "第 " + n + " 页无法可靠识别。请检查文件或重新导出文字版 PDF。",
            );
        } catch (error) {
          signal.throwIfAborted();
          if (full) throw error;
          // Supplementing a searchable page may fail offline. Preserve its
          // native text and flag the missing region for manual review.
          runs = native;
          confidence = 0;
        }
      }
      if (!runs.length)
        throw Error(
          "第 " + n + " 页没有可读文字，请去掉空白页或换用更清晰的文件。",
        );
      if (runs.map((r) => r.text).join("").length > 24000)
        throw Error("单页文字过多，请检查是否存在重叠文字层。");
      pages.push({
        image: canvas.toDataURL("image/jpeg", 0.93),
        width,
        height,
        runs,
        confidence,
      });
      canvas.width = canvas.height = 0;
      page.cleanup();
    }
    return pages;
  } catch (error) {
    if (error instanceof Error && error.name === "PasswordException")
      throw Error("文件已加密，请先在本机解锁 PDF。");
    if (error instanceof Error && /[\u4e00-\u9fff]/.test(error.message))
      throw error;
    throw Error("无法读取该 PDF，请检查文件是否损坏，或重新导出文字版 PDF。");
  } finally {
    signal.removeEventListener("abort", cancel);
    if (!signal.aborted) await task.destroy();
    await ocr?.terminate();
  }
}
