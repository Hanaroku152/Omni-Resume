import { expect, it } from "vitest";
import { measureRuns, dateBox } from "./anchors";
import { layoutMeasurements } from "./visualGeometry";
import { inspectPixels } from "./visualInk";
import { classifyVisual } from "./visualClassifier";
import { groups } from "./visualRules";
import type { Region } from "./manuscript";

function make(
  id: string,
  kind: string,
  y: number,
  texts: string[],
  x = 0.1,
  w = 0.64,
) {
  const r: Region = {
    id,
    kind,
    text: texts.join(""),
    x,
    y,
    w,
    h: 0.02,
    page: 0,
  };
  measureRuns(
    r,
    texts.map((text, i) => ({
      text,
      box: { x, y: y + 0.03 * i, w, h: 0.02, page: 0 },
    })),
  );
  return r;
}
const inspect = (regions: Region[]) =>
  layoutMeasurements([{ regions, width: 800, height: 1000, image: "" }]);

it("35 个独立细项与六项权重一致", () => {
  expect(new Set(groups.flatMap((g) => g[1].map((r) => r[0]))).size).toBe(35);
  expect(groups.map((g) => g[1].reduce<number>((n, r) => n + r[2], 0))).toEqual(
    [20, 15, 20, 25, 10, 10],
  );
});
it("日期取样只覆盖日期，并检测同级日期右边界", () => {
  const rows = [0.84, 0.84, 0.92].map((right, i) =>
    make(
      String(i),
      "entry",
      0.1 + i * 0.1,
      ["课程项目 2026.03"],
      0.1,
      right - 0.1,
    ),
  );
  expect(dateBox(rows[0])!.x).toBeGreaterThan(0.3);
  expect(
    inspect(rows)
      .filter((r) => r.loss)
      .map((r) => r.id),
  ).toEqual(["date"]);
});
it.each([
  ["降低50", "%的耗时", true],
  ["开发Java", "Script应用", true],
  ["接入", "JavaScript应用", false],
  ["编写并发测试", "验证", false],
])("检查跨行 %s / %s", (a, b, bad) => {
  const issue = inspect([make("x", "bullet", 0.1, [a, b])]).find(
    (r) => r.id === "breaks",
  );
  expect(!!issue?.loss).toBe(bad);
});
it("单独的页尾标题只记孤立标题", () => {
  const pages = [
    make("s", "section", 0.9, ["项目经历"]),
    make("e", "entry", 0.1, ["校园系统"]),
  ].map((r) => ({ regions: [r], width: 800, height: 1000, image: "" }));
  expect(
    layoutMeasurements(pages)
      .filter((r) => r.loss)
      .map((r) => r.id),
  ).toEqual(["orphan"]);
});
it("对比度区分浅灰、深色及不可采样的纯色块", () => {
  const ratio = (v: number) =>
    inspectPixels(
      new Uint8ClampedArray(
        Array.from({ length: 240 }, (_, i) =>
          i < 40 ? [v, v, v, 255] : [255, 255, 255, 255],
        ).flat(),
      ),
    )?.ratio;
  expect(ratio(218)).toBeLessThan(2.8);
  expect(ratio(20)).toBeGreaterThan(10);
  expect(ratio(255)).toBeUndefined();
});
it("识别具体对象，忽略否定和偏好", () => {
  expect(classifyVisual("alignment", "右侧日期错位")).toBe("date");
  expect(classifyVisual("alignment", "图标基线偏上")).toBe("icon");
  expect(classifyVisual("alignment", "未见日期错位")).toBeUndefined();
  expect(classifyVisual("hierarchy", "关键成果淹没在说明中")).toBe("result");
  expect(classifyVisual("contrast", "个人喜好，建议换色")).toBeUndefined();
});
