import { resolveAnchor } from "./eval/anchors";
import { it, expect } from "vitest";
import { readLines, pdfDocument, type PdfPage, type Run } from "./pdfLayout";

function run(text: string, y: number, x = 35, w = 145): Run {
  return { text, y, x, w, h: 10 };
}
const page = (...runs: Run[]): PdfPage => ({
  runs,
  width: 600,
  height: 840,
  image: "temporary-preview",
});

it("按栏读入正文，保留同一行的起止日期", () => {
  const doc = readLines([
    page(
      run("专业技能", 24),
      run("Java", 48),
      run("Redis", 72),
      run("MySQL", 95),
      run("Python", 116),
      run("工作经历", 24, 265),
      run("示例团队 | 后端开发", 48, 265),
      run("2025.01-2025.03", 48, 466, 96),
      run("• 负责增量同步。", 72, 265),
      run("• 优化接口。", 95, 265),
      run("• 部署服务。", 116, 265),
    ),
  ]);

  expect(doc[5].text).toBe("工作经历");
  expect(doc[6].text).toBe("示例团队 | 后端开发 2025.01-2025.03");
  expect(doc.filter((l) => l.kind === "bullet")).toHaveLength(3);
  expect(JSON.stringify(doc)).not.toContain("temporary-preview");
});
it("去掉字体图标占位符，保留联系方式，求职意向不是新经历", () => {
  const doc = readLines([
    page(
      run("示例", 15),
      run("\uf095 123 4567 8910 | \uf0e0 hello@example.com", 33),
      run("教育背景", 55),
      run("示例大学", 75),
      run("某专业 | 求职意向：开发", 95),
    ),
  ]);
  expect(doc[1].text).toBe("123 4567 8910 | hello@example.com");
  expect(doc.at(-1)?.kind).toBe("text");
});
it("折行合并且不重复生成列表标记", () => {
  const doc = readLines([
    page(
      run("项目经历", 10),
      run("示例项目", 28),
      run("• 修复", 45, 35, 31),
      run("请求", 45, 66, 20),
      run("超时重试。", 60, 40, 50),
    ),
  ]);
  expect(doc.at(-1)).toMatchObject({
    kind: "bullet",
    text: "• 修复请求超时重试。",
  });
  expect(() => pdfDocument("empty.pdf", [page()])).toThrow("没有识别");
});

it("无文本圆点时按模块左边界恢复两级缩进，续行与上句合并", () => {
  const doc = readLines([
    page(
      run("示例", 12, 250),
      run("邮箱 hello@example.com", 28, 180),
      run("实习经历", 50),
      run("示例公司", 70),
      run("接口优化：处理超时。", 90, 46),
      run("错误重试：在客户端", 110, 60),
      run("补充重试逻辑。", 125, 60),
      run("验证：完成回归。", 145, 46),
    ),
  ]);

  const bullets = doc.filter((l) => l.kind === "bullet");
  expect(bullets.map((l) => l.depth ?? 0)).toEqual([0, 1, 0]);
  expect(bullets[1].text).toBe("错误重试：在客户端补充重试逻辑。");
});

it("跨行证据保留原稿页码和坐标，原始图像只随原稿快照传递", async () => {
  const input = pdfDocument("two.pdf", [
    page(run("示例", 20)),
    page(
      run("项目经历", 10),
      run("示例项目", 28),
      run("• 修复请求", 45, 35, 65),
      run("超时重试。", 60, 40, 50),
    ),
  ]);
  const sheets = await input.capture;
  expect(sheets?.[1].image).toBe("temporary-preview");
  expect(JSON.stringify(input.data)).not.toContain("temporary-preview");
  const mark = resolveAnchor(sheets![1].regions, {
    id: input.data.entries[0].pointIds?.[0],
    exact: "请求超时",
  });
  expect(mark.boxes.map((b) => b.page)).toEqual([1, 1]);
  expect(mark.boxes[0].x).toBeGreaterThan(35 / 600);
  expect(mark.boxes[1].y).toBeCloseTo(60 / 840);
});

it("校对更新评测文字和定位区域，原稿保留可恢复", async () => {
  const pages = [page(run("张三", 10),run("工作经历", 34),run("示例团队 | 后端开发", 58),run("• 处理 1O 条消息", 82))];
  const id = readLines(pages).find(l => l.text.includes("1O"))!.id;
  const text = "处理 10 条消息";
  const doc = pdfDocument("test.pdf", pages, {}, {}, {[id]:text});
  expect(doc.originals.get(id)).toBe(text);
  expect((await doc.capture)?.[0].regions.find(r=>r.id===id)?.text).toBe(text);
  expect(pdfDocument("test.pdf", pages).originals.get(id)).toContain("1O");
});
