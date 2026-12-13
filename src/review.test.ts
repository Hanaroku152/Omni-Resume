import { expect, it } from "vitest";
import { reviewHtml, type ReviewData } from "./review";

const example: ReviewData = {
  name: "示例一",
  pages: 1,
  sections: [],
  sectionLengths: [],
  entries: [],
  findings: [],
};

it("keeps documents isolated in standalone HTML reports", () => {
  const first = reviewHtml(example);
  const next = reviewHtml({ ...example, name: "示例二" });
  expect(first).toContain("示例一");
  expect(next).not.toContain("示例一");
  expect(next).toContain("示例二");
});

it("embeds arbitrary resume text as data, including script terminators", () => {
  const name = "</script><script>alert(1)</script>$&";
  const html = reviewHtml({ ...example, name });
  expect(html.match(/<\/script>/gi)).toHaveLength(1);
  const data = html.match(/const report=(.+);/)![1];
  expect(JSON.parse(data).name).toBe(name);
});
