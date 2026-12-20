import { expect, test } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { readFileSync } from "node:fs";
import { requestStubReview, reviewAnswer } from "./reviewStub";

test("主副方向按各自职责展示同一原文，离线保留可迁移与直接实践的区别", async ({
  page,
  context,
}, info) => {
  await page.goto("/");
  await page.getByRole("button", { name: "简历评测", exact: true }).click();
  const dialog = page.getByRole("dialog");
  for (const role of ["后端","Agent 开发"]) {
    const button=dialog.getByRole("button",{name:role,exact:true});
    if (await button.getAttribute("aria-pressed")!=="true") await button.click();
  }
  const quote = "任务中断后可从断点恢复";
  let count = 0;
  await requestStubReview(page, async (route) => {
    const payload = route.request().postDataJSON().messages[1].content;
    if (Array.isArray(payload) || payload === "ping")
      return reviewAnswer(route);
    const data = JSON.parse(payload);
    if (!data.roleCriteria) return reviewAnswer(route);
    count++;
    const entry = data.entries.findIndex((e: { points: string[] }) =>
      e.points.some((p) => p.includes(quote)),
    );
    expect(entry).toBeGreaterThanOrEqual(0);
    const point = data.entries[entry].points.findIndex((s: string) =>
      s.includes(quote),
    );
    const answer = {
      absent: data.roleCriteria.flatMap(({role,core}:{role:string;core:string[]})=>core.filter(name=>name!=="可靠性").map(name=>({role,name}))),
      matches: [
        { role: "后端开发", entry, point, quote, skills: { 可靠性: 4 } },
        { role: "Agent 开发", entry, point, quote, skills: { 可靠性: 2 } },
      ],
      reviews: data.entries.map((e: { points: string[] }, index: number) => ({
        index,
        state: "pass",
        comments: [
          {
            note: "已有具体实践。",
            refs: [
              {
                quote: e.points
                  .find((p) => p.length > 6 && !p.includes("[隐藏]"))
                  ?.slice(0, 8),
              },
            ],
          },
        ],
      })),
    };
    await route.fulfill({
      json: { choices: [{ message: { content: JSON.stringify(answer) } }] },
    });
  });
  const popup = page.waitForEvent("popup");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "查看报告" })
    .click();
  const tab = await popup;
  expect(count).toBe(1);
  const check = async (p: typeof tab) => {
    await p.locator(".scores button").filter({ hasText: "方向匹配度" }).click();
    await expect(
      p.locator(".fitLine").filter({ hasText: "后端开发" }),
    ).toContainText("可靠性有核心实践");
    await expect(
      p.locator(".fitLine").filter({ hasText: "Agent 开发" }),
    ).toContainText("可靠性有可迁移的经验");
    await expect(p.locator("#scorehead")).not.toContainText("skills");
    const roles = p.locator("#assessment .roleReading details");
    await expect(roles.filter({hasText:"后端开发"})).toContainText("先讲 · 字节跳动");
    const alternate = roles.filter({hasText:"Agent 开发"});
    await expect(alternate).toContainText("可迁移的经验 · 字节跳动");
    await expect(alternate).toContainText("恢复策略");
  };
  await check(tab);
  const saving = tab.waitForEvent("download");
  tab.once("dialog", (d) => d.accept());
  await tab.locator("#save").click();
  const file = await saving,
    path = info.outputPath("report.html");
  await file.saveAs(path);
  // The compact role cards show the pitch. Verify the shared source in the export.
  const payload = readFileSync(path, "utf8").match(/^const report=(.*);$/m)![1];
  const { entries, evaluation } = JSON.parse(payload);
  for (const role of ["后端开发", "Agent 开发"]) {
    const match = evaluation.abilities.find((a: { name: string; sources: string[] }) =>
      a.name === "可靠性" && a.sources.includes(role));
    expect(match.quote).toContain(quote);
    expect(entries[match.entry].title).toBe("字节跳动");
    expect(entries[match.entry].points[match.point]).toContain(quote);
  }
  const offline = await context.newPage();
  await offline.goto(pathToFileURL(path).href);
  await check(offline);
});
