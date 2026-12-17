import { describe, expect, it } from "vitest";
import {
  initialResume,
  insertModule,
  modules,
  templates,
  applyTemplate,
} from "./flow";
import {
  activeDensity,
  applyDensity,
  checkContent,
  densities,
} from "./productTools";

describe("density presets", () => {
  it("preserves custom typography, horizontal margins and CSS; repeated application does not shrink", () => {
    const doc = initialResume();
    const original = structuredClone(doc);
    doc.settings.types.text.size = 9;
    doc.settings.left = 57;
    doc.settings.customCss = "p { color: red; }";
    for (const preset of densities) {
      const settings = applyDensity(doc.settings, preset.id);
      expect(settings.types.text.size).toBe(9);
      expect(settings.left).toBe(57);
      expect(settings.customCss).toBe(doc.settings.customCss);
      expect(applyDensity(settings, preset.id)).toEqual(settings);
      expect(activeDensity(settings)).toBe(preset.id);
    }
    expect(doc.lines).toEqual(original.lines);
  });
  it("recognizes manual spacing edits as custom", () => {
    const settings = applyDensity(initialResume().settings, "compact");
    settings.types.bullet.after = 6;
    expect(activeDensity(settings)).toBe("custom");
  });
});
describe("experience blocks and export checks", () => {
  it("adds complete experiences in every template without replacing the existing draft or duplicating internship headings", () => {
    for (const template of templates) {
      const doc = applyTemplate(initialResume(), template.id);
      for (const group of modules.filter((m) =>
        ["工作经历", "项目经历"].includes(m.name),
      )) {
        for (const block of group.variants) {
          const added = insertModule(doc, group.name, block.body);
          expect(
            added.lines.filter((l) => doc.lines.some((old) => old.id === l.id)),
          ).toEqual(doc.lines);
          expect(added.settings).toEqual(doc.settings);
          expect(added.template).toBe(doc.template);
          expect(added.lines.filter((l) => l.kind === "section").length).toBe(
            doc.lines.filter((l) => l.kind === "section").length,
          );
          const newLines = added.lines.filter(
            (line) => !doc.lines.some((old) => old.id === line.id),
          );
          expect(newLines.some((line) => line.kind === "entry")).toBe(true);
          expect(
            newLines.some(
              (line) => line.kind === "bullet" || line.kind === "ordered",
            ),
          ).toBe(true);
        }
      }
    }
  });
  it("flags example contacts independently and checks empty text and off-page images", () => {
    const doc = initialResume();
    // 示例简历的实习月份以 XX 脱敏，同样会被判为占位符；这里先还原为具体月份，只验证联系方式这一处
    doc.lines.forEach((l) => {
      l.text = l.text.replace(/2026\.XX - 2026\.XX/g, "2026.05 - 2026.08");
    });
    const contact = doc.lines.find(l=>l.text.includes("123 4567 8910"))!;
    expect(checkContent(doc,1)[0]).toMatchObject({lineId:contact.id,placeholderLines:1});
    contact.text = "电话：12345678910 | 邮箱：me@site.cn";
    expect(checkContent(doc,1)[0].lineId).toBe(contact.id);
    contact.text = "电话：13812345678 | 邮箱：hello@example.com";
    expect(checkContent(doc,1)[0].lineId).toBe(contact.id);
    contact.text = "电话：13812345678 | 邮箱：me@site.cn";
    expect(checkContent(doc, 1)).toEqual([]);
    const incomplete = insertModule(
      doc,
      "项目经历",
      "### [填写项目名称] | 2024",
    );
    expect(checkContent(incomplete, 1).some((issue) => issue.lineId)).toBe(
      true,
    );
    expect(checkContent({ ...doc, lines: [] }, 1)).toHaveLength(1);
    doc.pictures = [
      {
        id: "p",
        src: "data:image/png;base64,test",
        label: "证件照",
        x: 780,
        y: 0,
        w: 50,
        h: 50,
        page: 0,
      },
    ];
    expect(checkContent(doc, 1)[0].message).toContain("超出");
    doc.pictures[0].x = 10;
    doc.pictures[0].y = 1200;
    expect(checkContent(doc, 1)).toHaveLength(1);
    expect(checkContent(doc, 1, { width: 794, height: 1400 })).toEqual([]);
  });
});
