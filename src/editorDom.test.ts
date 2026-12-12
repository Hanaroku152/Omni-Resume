// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { defaultPictures } from "./defaultPictures";
import { textRangeOf } from "./editorDom";
import { editableText, lineHtml, rowStyle } from "./render";
import { parseMarkdown, toMarkdown, initialResume, readResume } from "./flow";

describe("editing selection and whitespace regressions", () => {
  it("round-trips built-in inline roles through the visible editor and backup", () => {
    const source = '- <span data-resume-role="lead">**Highlights:**</span> Details\n' +
      '### Example <span data-resume-role="separator">|</span> <span data-resume-role="secondary">Role</span> | Date';
    const doc = initialResume();
    doc.lines = parseMarkdown(source);
    doc.settings.layeredTypography = true;
    const copy = readResume(JSON.parse(JSON.stringify(doc)));
    expect(copy.settings.layeredTypography).toBe(true);
    for (const line of copy.lines) {
      const row = document.createElement("div");
      row.innerHTML = lineHtml(line);
      expect(row.querySelector("[data-resume-role]")).not.toBeNull();
      expect(editableText(row)).toBe(line.text);
    }
  });
  it("keeps the body line height independent of contacts and preserves section spacing after edits", () => {
    const doc = initialResume();
    doc.settings.bodyLineHeight = 1.7;
    doc.lines = parseMarkdown("Contact\n## Section\n- Point");
    doc.lines[1].before = 2;
    const copy = readResume(JSON.parse(JSON.stringify(doc)));
    const [contact, section, bullet] = parseMarkdown("Contact\n## Edited section\n- Point", copy.lines);
    expect(rowStyle(contact, copy.settings, false, false, true).lineHeight).toBe(doc.settings.lineHeight);
    expect(rowStyle(bullet, copy.settings).lineHeight).toBe(1.7);
    expect(rowStyle(section, copy.settings).paddingTop).toBe(2);
  });
  it("maps a range across short nested nodes without reusing the first node offset", () => {
    const el = document.createElement("div");
    el.innerHTML = "前缀 空格 <strong>重点</strong>字";
    const range = textRangeOf(el, 3, 9)!;
    expect(range.toString()).toBe("空格 重点字");
    expect(() => textRangeOf(el, 0, 900)).not.toThrow();
  });
  it("preserves indentation, trailing spaces and whitespace-only lines in Markdown", () => {
    const source = "#   花绿青  \n   \n###   项目 | 时间";
    expect(toMarkdown(parseMarkdown(source))).toBe(source);
    const el = document.createElement("div");
    el.innerHTML = "<span>\u00a0 A\u00a0</span>";
    expect(editableText(el)).toBe("  A ");
  });
  it("keeps a deleted row icon anchored across reload instead of moving it to the header", () => {
    const doc = initialResume();
    doc.lines = parseMarkdown("### DoVideoAI");
    doc.pictures = defaultPictures(doc.lines);
    const icon = doc.pictures.find((p) => p.anchor)!;
    doc.lines = doc.lines.filter((l) => l.id !== icon.anchor);
    expect(
      readResume(JSON.parse(JSON.stringify(doc))).pictures.find(
        (p) => p.id === icon.id,
      )?.anchor,
    ).toBe(icon.anchor);
  });
  it("keeps the restore baseline and small anchored icons in editable backups", () => {
    const doc = initialResume();
    doc.lines = parseMarkdown("### 东京 - 开发\n### 东京 - 测试\n### DoVideoAI");
    doc.pictures = defaultPictures(doc.lines);
    doc.freeformBaseline = {
      settings: structuredClone(doc.settings),
      template: doc.template,
      pictures: structuredClone(doc.pictures),
    };
    const copy = readResume(JSON.parse(JSON.stringify(doc)));
    expect(copy.pictures).toEqual(doc.pictures);
    expect(copy.freeformBaseline).toEqual(doc.freeformBaseline);
    expect(copy.pictures.filter((p) => p.anchor)).toHaveLength(3);
  });
});
