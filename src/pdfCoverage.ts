import type { Run } from "./pdfLayout";

// A searchable header can sit on top of a scanned body. Inspect a small
// thumbnail for text-like bands outside the PDF text layer, never blank space.
export function missingTextBands(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  runs: Run[],
) {
  const covered = new Uint8Array(width * height);
  for (const r of runs) {
    const x = Math.max(0, Math.floor(r.x) - 2),
      right = Math.min(width, Math.ceil(r.x + r.w) + 2);
    for (
      let y = Math.max(0, Math.floor(r.y) - 2);
      y < Math.min(height, r.y + r.h + 2);
      y++
    )
      if (right > x) covered.fill(1, y * width + x, y * width + right);
  }
  let bands = 0,
    previous = -10;
  for (let y = 1; y < height - 1; y++) {
    let edges = 0,
      left = width,
      right = 0,
      ink = false;
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const dark =
        !covered[i] && pixels[i * 4 + 3] > 150 && pixels[i * 4 + 1] < 185;
      if (dark && !ink) {
        edges++;
        left = Math.min(x, left);
        right = x;
      }
      ink = dark;
    }
    if (edges >= 8 && right - left > width * 0.28) {
      if (y - previous > 2) bands++;
      previous = y;
    }
  }
  return bands >= 4;
}
export function needsSupplement(
  canvas: HTMLCanvasElement,
  runs: Run[],
  width: number,
  height: number,
) {
  const small = document.createElement("canvas");
  small.width = 420;
  small.height = Math.min(720, Math.ceil((420 * height) / width));
  const ctx = small.getContext("2d");
  if (!ctx) return false;
  ctx.drawImage(canvas, 0, 0, small.width, small.height);
  const sx = small.width / width,
    sy = small.height / height;
  return missingTextBands(
    ctx.getImageData(0, 0, small.width, small.height).data,
    small.width,
    small.height,
    runs.map((r) => ({
      ...r,
      x: r.x * sx,
      y: r.y * sy,
      w: r.w * sx,
      h: r.h * sy,
    })),
  );
}
export function mergeRecognized(native: Run[], recognized: Run[]) {
  return [
    ...native,
    ...recognized.filter((word) => {
      const x = word.x + word.w / 2,
        y = word.y + word.h / 2;
      return !native.some(
        (r) =>
          x >= r.x - 2 &&
          x <= r.x + r.w + 2 &&
          y >= r.y - 2 &&
          y <= r.y + r.h + 2,
      );
    }),
  ];
}
