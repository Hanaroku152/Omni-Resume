// Run with node scripts/refresh-sample.ts (Node 22.18+). Never read a user's
// workspace, an earlier report, a PDF or model credentials to create this fixture.
import { readFileSync, writeFileSync } from "node:fs";
import { createServer } from "vite";
import { chromium } from "@playwright/test";

const doc = JSON.parse(readFileSync("src/sample-layout.json", "utf8"));
if (doc.name !== "花绿青 · 示例简历" || doc.pictures.length || doc.freeform.pages.some(p => p.canvas.objects.length))
  throw Error("请先检查示例简历及图片");
const markdown = readFileSync("src/sample.md", "utf8").trim().replaceAll("\r", "");
const repository = "Hanaroku152/EchoFrame";
const projectLink = `[github.com/${repository}](https://github.com/${repository})`;
const internships = markdown.split("## 实习经历")[1]?.split("\n## ")[0];
if (!internships || internships.split("滚木事业部").length !== 4 ||
    internships.split("\n").some(line => line.startsWith("- ") && /\d|[%％]/.test(line)))
  throw Error("请检查示例实习的部门占位和产出数据");
if (!markdown.split("## 项目经历")[1]?.includes(projectLink) ||
    /github\.com\/|https?:\/\/|(?<!\d)1[3-9]\d{9}(?!\d)|[\w.+-]+@(?!example\.com)/i.test(markdown.replace(projectLink, "")))
  throw Error("请先核对示例中的外链和联系方式");

const vite = await createServer({
  server: { host: "127.0.0.1", port: 0, open: false, hmr: false },
});
try {
  await vite.listen();
  const url = vite.resolvedUrls.local[0];
  const browser = await chromium.launch({
    channel: process.platform === "win32" ? "msedge" : undefined,
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1800, height: 1250 } });
    await page.route("**/*", route => {
      const req = new URL(route.request().url());
      if (req.origin !== new URL(url).origin || req.pathname.startsWith("/__"))
        return route.abort();
      return route.continue();
    });
    // Use stable line IDs from the public layout so the image and proof anchors
    // belong to exactly the same document. The browser profile is disposable.
    await page.addInitScript(doc => {
      localStorage.setItem("diyjobresume.document.v2", JSON.stringify(doc));
    }, doc);
    await page.goto(url);
    await page.locator(".resume-paper [data-edit='sample-1']").first().waitFor();
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await page.waitForLoadState("networkidle");
    const result = await page.evaluate(async ({ doc, markdown, repository }) => {
      const load = path => import("/src/" + path + ".ts");
      const { toMarkdown } = await load("flow");
      const { collectReview, reviewHtml } = await load("review");
      const { prepare } = await load("eval/judge");
      const { beginEvaluation, assembleReport } = await load("eval/workflow");
      const root = document.querySelector(".paper-workspace");
      if (!root || toMarkdown(doc.lines) !== markdown) throw Error("示例原稿与编辑器不一致");
      const { width, height } = doc.freeform.pages[0];
      const input = collectReview(doc, root, { width, height });
      const sheets = await input.capture;
      if (!sheets || sheets.length !== 1 || !input.facts.stable ||
          doc.lines.some(l => l.text && !sheets[0].regions.some(r => r.id === l.id)))
        throw Error("请检查示例分页、字体和原稿定位");
      const target = {
        stage: "暑期实习", roles: ["Agent 开发", "后端开发"], tone: "经典", needs: [],
      };
      const assessment = beginEvaluation({
        facts: input.facts, sheets, target, planning: {},
      }, new Date("2026-12-19T04:00:00Z")).assess();
      const offline = { baseUrl: "", model: "", apiKey: "" };
      const { report } = assembleReport({
        input, assessment, sheets, mode: "local", privateMode: true,
        models: { text: offline, vision: offline }, comments: null, tasks: [],
        jd: "", goals: target.needs, packet: prepare(input.facts.entries, target),
      });
      if (report.score.total == null || report.score.incomplete || !report.notes.length)
        throw Error("示例评分或批注不完整");
      report.run.example = true;
      // Preserve only this public link over the rendered, one-page example.
      const paper = root.querySelector(".resume-paper");
      const anchor = paper.querySelector(`a[href="https://github.com/${repository}"]`);
      if (!anchor) throw Error("示例项目链接缺失");
      const pageBox = paper.getBoundingClientRect(), box = anchor.getBoundingClientRect();
      report.run.exampleProject = {
        repository, x: (box.left - pageBox.left) / pageBox.width,
        y: (box.top - pageBox.top) / pageBox.height,
        w: box.width / pageBox.width, h: box.height / pageBox.height,
      };
      return { html: reviewHtml(report), total: report.score.total,
        groups: report.score.groups.map(g => [g.label, g.score]),
        notes: report.notes.map(n => n.title) };
    }, { doc, markdown, repository });
    writeFileSync("docs/omni-eval/sample.html", result.html);
    console.log(result.total, result.groups, result.notes);
  } finally {
    await browser.close();
  }
} finally {
  await vite.close();
}
