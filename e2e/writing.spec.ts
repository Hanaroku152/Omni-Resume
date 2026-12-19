import { test, expect } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { requestStubReview, reviewAnswer } from "./reviewStub";

test("表达建议保留原句，离线回看不暴露内部等级", async ({
  page,
  context,
}, info) => {
  await page.goto("/");
  await page.getByRole("button", { name: "简历评测", exact: true }).click();
  const quote = "任务中断后可从断点恢复";
  const note = "把断点恢复移到句首，读者能先看到你解决了什么问题。";
  let hits = 0;
  await requestStubReview(page, async (route) => {
    const payload = route.request().postDataJSON().messages[1].content;
    if (Array.isArray(payload) || payload === "ping")
      return reviewAnswer(route);
    const data = JSON.parse(payload);
    if (!data.batchReview) return reviewAnswer(route);
    const reviews = data.entries.map(
      ({ points }: { points: string[] }, entry: number) => {
        const point = points.findIndex(
          (p) => p.length > 6 && !p.includes("[隐藏]"),
        );
        const ok = {
          point,
          state: "pass",
          quote: points[point]?.slice(0, 10),
          note: "原文清楚。",
        };
        const index = points.findIndex((s) => s.includes(quote));
        if (index >= 0) hits++;
        const M4 =
          index < 0
            ? { ...ok, writing: [4, 4, 4, 4, 4] }
            : {
                point: index,
                state: "partial",
                quote,
                note,
                writing: [4, 4, 4, 4, 2],
              };
        return {
          entry,
          M1: ok,
          M2: ok,
          M4,
          M6: ok,
          checked: points.map((_, i) => i),
          findings: [],
        };
      },
    );
    await route.fulfill({
      json: {
        choices: [{ message: { content: JSON.stringify({ reviews }) } }],
      },
    });
  });
  const popup = page.waitForEvent("popup");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "查看报告" })
    .click();
  const tab = await popup;
  expect(hits).toBe(1);
  const check = async (p: typeof tab) => {
    await p.locator(".scores button").filter({ hasText: "表达质量" }).click();
    const panel = p.locator(".scoreReason").filter({hasText:note});
    await expect(panel).toContainText(note);
    await expect(panel).toContainText(quote);
    await expect(panel).not.toContainText(/STAR|五项等级|writing|M4/);
  };
  await check(tab);
  const saving = tab.waitForEvent("download");
  tab.once("dialog", (d) => d.accept());
  await tab.locator("#save").click();
  const file = await saving,
    path = info.outputPath("report.html");
  await file.saveAs(path);
  const offline = await context.newPage();
  await offline.goto(pathToFileURL(path).href);
  await check(offline);
});
