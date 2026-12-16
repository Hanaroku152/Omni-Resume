import type { Region, Sheet } from "./manuscript";
import { visualRows, dateBox } from "./anchors";

// Keep all image samples local. Skip photographs, textured backgrounds and tiny runs.
export const ink = new WeakMap<Region, ReturnType<typeof inspectPixels>>();
export function inspectPixels(data: Uint8ClampedArray) {
  const colors = new Map<number, number>();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 250) continue;
    const key =
      (data[i] >> 4) * 256 + (data[i + 1] >> 4) * 16 + (data[i + 2] >> 4);
    colors.set(key, (colors.get(key) ?? 0) + 1);
  }
  const sorted = [...colors].sort((a, b) => b[1] - a[1]);
  const pixels = data.length / 4;
  if (pixels < 120 || !sorted.length || sorted[0][1] < pixels * 0.45) return;
  const rgb = (n: number) => [n >> 8, (n >> 4) & 15, n & 15].map((x) => x / 15);
  const bg = rgb(sorted[0][0]);
  const distance = (c: number[]) => Math.hypot(...c.map((v, i) => v - bg[i]));
  const fg = sorted
    .slice(1)
    .filter(([, n]) => n >= Math.max(4, pixels * 0.008))
    .map(([c]) => rgb(c))
    .sort((a, b) => distance(b) - distance(a))[0];
  if (!fg || distance(fg) < 0.1) return;
  const luminance = (c: number[]) =>
    c.reduce(
      (v, x, i) =>
        v +
        [0.2126, 0.7152, 0.0722][i] *
          (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4),
      0,
    );
  const a = luminance(bg),
    b = luminance(fg);
  const gray = ([r, g, b]: number[]) => 0.299 * r + 0.587 * g + 0.114 * b;
  return {
    ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
    gray: Math.abs(gray(bg) - gray(fg)),
    fg,
  };
}

export async function sampleInk(sheets: Sheet[] | null) {
  if (typeof Image === "undefined") return sheets;
  for (const sheet of sheets ?? []) {
    if (!/^data:image\/(png|jpeg);base64,/.test(sheet.image)) continue;
    const canvas = document.createElement("canvas");
    try {
      const img = new Image();
      img.src = sheet.image;
      await img.decode();
      const w = (canvas.width = Math.min(1800, img.naturalWidth));
      const h = (canvas.height = Math.round(
        (img.naturalHeight * w) / img.naturalWidth,
      ));
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) continue;
      ctx.drawImage(img, 0, 0, w, h);
      for (const region of sheet.regions) {
        const row =
          region.kind === "entry"
            ? dateBox(region)
            : visualRows(region).find((r) => r.text.length >= 4);
        if (!row || (row.bottom - row.y) * h < 10 || row.bottom - row.y > 0.1)
          continue;
        ink.set(
          region,
          inspectPixels(
            ctx.getImageData(
              Math.floor(row.x * w),
              Math.floor(row.y * h),
              Math.max(1, Math.round((row.right - row.x) * w)),
              Math.max(1, Math.round((row.bottom - row.y) * h)),
            ).data,
          ),
        );
      }
    } catch {
      /* Failed raster sampling never invalidates text measurements. */
    } finally {
      canvas.width = canvas.height = 0;
    }
  }
  return sheets;
}
