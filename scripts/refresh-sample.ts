// Run with vite-node scripts/refresh-sample.ts. Keep the published page, anchors
// and curated demo comments together. Only replay local assessment and rendering.
import { readFileSync, writeFileSync } from "node:fs";
import { describeLines } from "../src/eval/document";
import { beginEvaluation } from "../src/eval/workflow";
import { reviewHtml } from "../src/eval/output";

const path = "docs/omni-eval/sample.html";
const json = readFileSync(path, "utf8").match(/^const report=(.*);$/m)?.[1];
if (!json) throw new Error("没有找到示例报告数据");
const sample = JSON.parse(json);
const { sheets, entries, evaluation } = sample;
if (sheets.length !== 1 || sheets[0].regions[0].text !== "花绿青" || sample.run.mode !== "local")
  throw new Error("样例原稿已变化，请先复核排版测量值");
const facts = {
  ...describeLines(sheets[0].regions).content,
  entries,
  layout: [],
  placeholders: 0,
  stable: true,
  bodyPt: 8.7,
  lineRatio: 1.65,
  boldRatio: 17,
  typography: evaluation.checks.filter((c: { id: string }) => /^D[4-9]$/.test(c.id)),
};
const date = new Date(sample.score.career.asOf + "T04:00:00Z");
// The offline report keeps JD labels in the visible checklist only.
const needs = sample.score.directions[0].requirements.map(
  ({name,optional}:{name:string;optional:boolean}) => ({label:name,bonus:optional}),
);
const { r, score } = beginEvaluation({
  facts, sheets, target: { ...evaluation.target, needs }, planning: {},
}, date).assess();
if (score.total == null || score.incomplete) throw new Error("示例评分不完整");
const html = reviewHtml({ ...sample, score, evaluation: { ...evaluation, ...r } });
writeFileSync(path, html);
console.log(score.total, score.groups.map(g => [g.label, g.score]));
