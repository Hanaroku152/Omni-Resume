// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  clipboardSource,
  compactSettings,
  paintRow,
  pasteRows,
} from "./editingActions";
import { defaultSettings, initialResume, parseMarkdown } from "./flow";
import { companyIcons, editableText, lineHtml } from "./render";

describe("editing quick actions", () => {
  it("translates supported clipboard semantics into local resume lines", () => {
    const source = clipboardSource({
      getData: (kind) =>
        kind === "text/html"
          ? '<ul><li style="color:red"><b>重点：</b>内容</li><li><a href="https://example.com">PR</a><script>ignored</script></li></ul>'
          : "",
    });
    expect(source).toBe("- **重点：**内容\n- [PR](https://example.com)");
    const original = parseMarkdown("原稿")[0];
    const rows = pasteRows(source, original);
    expect(rows.map((l) => l.kind)).toEqual(["bullet", "bullet"]);
    expect(rows[0].id).toBe(original.id);
    expect(rows[1].id).not.toBe(original.id);
  });
  it("drops external styling and unsupported links", () => {
    expect(
      clipboardSource({
        getData: () => '<a href="file:///private">正文</a><img src="x">',
      }),
    ).toBe("正文");
  });
  it("keeps target icon and link while applying title style", () => {
    const lines = parseMarkdown(
      '### :bilibili:项目 | <span style="color:#203b63">[A](https://example.com)</span>\n### :github:贡献 | [B](https://example.org)',
    );
    const next = paintRow(
      { ...initialResume("blank"), lines },
      lines[0],
      lines[1],
    );
    expect(next.lines[1].text).toBe(
      ':github:贡献 | <span style="color:#203b63">[B](https://example.org)</span>',
    );
    expect(lines[1].text).toBe(":github:贡献 | [B](https://example.org)");
  });
  it("copies emphasis without replacing the lead or icon", () => {
    const lines = parseMarkdown(
      '- <span data-resume-role="lead">**项目：**开发</span>\n- :github:DeerFlow：修复 [PR](https://example.org)',
    );
    const next = paintRow(
      { ...initialResume("blank"), lines },
      lines[0],
      lines[1],
    );
    expect(next.lines[1].text).toBe(
      ":github:**DeerFlow：**修复 [PR](https://example.org)",
    );
  });
  it("round trips all built-in icons", () => {
    for (const key of Object.keys(companyIcons)) {
      const line = parseMarkdown("### :" + key + ":标题 | 时间")[0];
      const el = document.createElement("div");
      el.innerHTML = lineHtml(line);
      expect(
        el
          .querySelector("[data-company-icon]")
          ?.getAttribute("data-company-icon"),
      ).toBe(key);
      expect(editableText(el)).toBe(line.text);
    }
  });
  it("preserves font sizes and never increases tight margins", () => {
    const base = { ...defaultSettings(), left: 12, bodyLineHeight: 1.25 };
    const next = compactSettings(base, 1);
    expect(next.left).toBe(12);
    expect(next.bodyLineHeight).toBe(1.25);
    expect(next.lineHeight).toBeGreaterThanOrEqual(1.3);
    expect(next.types.name.size).toBe(base.types.name.size);
    expect(base.types.name.after).toBe(2);
  });
});
