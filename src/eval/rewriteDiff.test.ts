// @vitest-environment jsdom
import { expect, it } from "vitest";
import { rewriteDiff } from "./rewriteDiff";

it("keeps separate edits aligned and preserves the remaining text", () => {
  const {before, after} = rewriteDiff("**开发**慢，响应慢。", "**开发**快，响应稳。");
  expect(before.filter(r => r.changed).map(r => r.text)).toEqual(["慢", "慢"]);
  expect(after.filter(r => r.changed).map(r => r.text)).toEqual(["快", "稳"]);
  expect(after[0]).toEqual({text: "开发", bold: true, changed: false});
});
it("marks emphasis-only changes and never splits a surrogate pair", () => {
  const {before, after} = rewriteDiff("**指标**😀", "指标🙂");
  expect(before.every(r => r.changed)).toBe(true);
  expect(after).toEqual([{text:"指标🙂", changed:true, bold:false}]);
});
it("handles deletion without marking unchanged text, including long pastes", () => {
  const {before,after} = rewriteDiff("异步更新，保证一致。","异步更新。");
  expect(before.find(r => r.changed)?.text).toBe("，保证一致");
  expect(after.some(r => r.changed)).toBe(false);
  expect(rewriteDiff("a".repeat(5000), "b".repeat(5000)).after).toHaveLength(1);
});

it("shows the rendered link and separator without exposing source markup", () => {
  const text = '[项目](https://example.org) <span data-resume-role="separator">|</span> 贡献';
  const {before} = rewriteDiff(text, "项目");
  expect(before.map(r => r.text).join("")).toBe("项目 | 贡献");
});
