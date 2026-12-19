import { expect, it } from "vitest";
import { pdfDocument } from "../pdfLayout";
import { prepare } from "./judge";
import { evidence, validateGroup } from "./deep";
import { visualScore } from "./visualScore";

async function sample() {
  const doc = pdfDocument(
    "sample.pdf",
    ["课程预约接口", "社团检索接口"].map((name) => ({
      width: 600,
      height: 800,
      image: "",
      runs: ["项目经历", "校园系统", "实现" + name].map((text, i) => ({
        text,
        x: 30,
        y: 60 + i * 40,
        w: 90,
        h: 12,
      })),
    })),
  );
  const sheets = (await doc.capture)!;
  const facts = { ...doc.facts, pageFills: [0.6, 0.6] };
  const data = evidence(
    prepare(facts.entries, {
      roles: ["后端开发"],
      stage: "应届校招",
      needs: [],
    }),
    sheets,
    facts,
  );
  const rows = data.visual.pages.map(({ lines }, index) => ({
    index,
    state: index ? "fail" : "pass",
    visual: { contrast: index ? "fail" : "pass", alignment: "pass" },
    comments: [
      {
        axis: "contrast",
        note: index ? "浅灰正文辨识度严重不足" : "正文清晰",
        refs: [
          {
            point: lines.length - 1,
            quote: index ? "社团检索接口" : "课程预约接口",
          },
        ],
      },
    ],
  }));
  const check = () => validateGroup(2, data, sheets, rows);
  return { facts, rows, check };
}

it("两页按实际证据计分，第二页的问题不会被第一页覆盖", async () => {
  const { facts, check } = await sample();
  const checks = check();
  const result = visualScore(checks, facts);
  expect(result.reviewed).toBe(2);
  expect(result.reasons).toMatchObject([{ page: 2, counted: true }]);
  expect(result.lines[0].parts.find((p) => p.id === "contrast")?.earned).toBe(
    2,
  );
  expect(visualScore(checks.reverse(), facts).score).toBe(result.score);
});

it("错页引文和缺失证据不作通过或扣分处理", async () => {
  const { facts, rows, check } = await sample();
  rows[1].comments[0].refs[0].quote = "课程预约接口";
  expect(check()[1].state).toBe("unknown");
  expect(visualScore(check(), facts).reviewed).toBe(1);
  expect(
    visualScore([], facts).lines[0].parts.find((p) => p.id === "contrast")
      ?.earned,
  ).toBeNull();
});

it("同一处批注跨维度只扣一次，审美偏好不扣分", async () => {
  const { rows, check } = await sample();
  const issue = rows[1].comments[0];
  issue.note = "建议换色，浅灰不好看";
  expect(check()[1].visual?.contrast).toBeUndefined();
  issue.note = "浅灰正文辨识度严重不足";
  rows[1].visual.alignment = "fail";
  rows[1].comments.push({ ...issue, axis: "alignment", note: "正文缩进错位" });
  expect(
    Object.values(check()[1].visual!).filter((s) => s === "fail"),
  ).toHaveLength(1);
});

it("本地与截图指向同一处时按页合并，不累计扣分", async () => {
  const { facts, check } = await sample();
  facts.visualFacts = [
    { id: "contrast", page: 1, loss: 0, note: "正常" },
    { id: "contrast", page: 2, loss: 0.8, note: "浅灰" },
  ];
  const rows = check();
  const local = visualScore([], facts);
  const both = visualScore([...rows, ...rows], facts);
  expect(both.lines[0].parts.find((p) => p.id === "contrast")?.earned).toBe(
    2.4,
  );
  expect(both.lines[0].parts.find((p) => p.id === "contrast")?.earned).toBe(
    local.lines[0].parts.find((p) => p.id === "contrast")?.earned,
  );
  expect(both.reasons.every((x) => !x.counted)).toBe(true);
});
it("字体和字号一致性共用一项，不影响独立的字距扣分", async () => {
  const { facts } = await sample();
  const row = { state: "partial" as const, title: "", note: "", area: "" };
  const result = visualScore(
    ["D4", "D5", "D6"].map((id) => ({ ...row, id })),
    facts,
  );
  expect(result.lines[0].weight).toBe(3);
  expect(result.lines[0].earned).toBe(2.4);
});
it("真实纸外文字触发上限，缺图不触发裁切上限", async () => {
  const { facts } = await sample();
  facts.visualFacts = [
    { id: "clip", page: 1, loss: 1, note: "文字越过纸张边界。" },
  ];
  expect(visualScore([], facts).limit).toBe(80);
  facts.visualFacts = [{ id: "assets", page: 1, loss: 0.8, note: "缺图" }];
  expect(visualScore([], facts).limit).toBe(100);
});

it("连续长段与单条长度只分摊一次扣分", async () => {
  const { facts } = await sample();
  facts.entries = [
    { ...facts.entries[0], points: ["a", "b", "c"], pointRows: [4, 4, 4] },
  ];
  facts.visualFacts = [{ id: "cluster", loss: 0, page: 1, note: "正常" }];
  const before = visualScore([], facts).lines[2];
  facts.visualFacts = [{ id: "cluster", loss: 0.4, page: 1, note: "连续" }];
  const after = visualScore([], facts).lines[2];
  expect(after.earned).toBeCloseTo(before.earned!, 1);
  expect(after.parts[3].earned).toBeLessThan(3);
});
it("页均扣分不掩盖严重问题，缺页不参与平均", async () => {
  const { facts } = await sample();
  facts.pageFills = [0.9, 0.9, 0.9, 0.9];
  facts.visualFacts = [
    { id: "contrast", page: 1, loss: 0.8, note: "浅灰" },
    { id: "contrast", page: 2, loss: 0, note: "正常" },
    { id: "contrast", page: 3, loss: 0, note: "正常" },
  ];
  const part = visualScore([], facts).lines[0].parts.find(
    (p) => p.id === "contrast",
  )!;
  expect(part.level).toBe("严重");
  expect(part.earned).toBe(2.9);
});
