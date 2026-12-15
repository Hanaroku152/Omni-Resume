import { test, expect } from "@playwright/test";
import { mockChecks, requestStubReview } from "./reviewStub";
test("勋章墙引导测评，展示和记住这份简历的勋章", async ({ page }, info) => {
  await mockChecks(page);
  await page.goto("/");
  const btn = page.getByRole("button", { name: "我的勋章", exact: true });
  const wall = page.locator("dialog.mw");
  await btn.click();
  await expect(wall.locator(".mw-card")).toHaveCount(21);
  const order = await wall.locator(".mw-card b").allTextContents();
  expect(order).toEqual([
    "名校背景",
    "顶尖学府",
    "学业优异",
    "学业翘楚",
    "国家奖学金",
    "竞赛获奖",
    "竞赛巅峰",
    "名企实习",
    "顶级名企",
    "开源贡献者",
    "核心维护者",
    "人气开源",
    "高星项目",
    "开源计划结项",
    "科研论文",
    "顶会顶刊",
    "独立开发者",
    "万人产品",
    "技术分享",
    "技术影响力",
    "授权专利",
  ]);
  await wall.screenshot({ path: info.outputPath("before.png") });
  await wall.getByRole("button", { name: "稀有 10" }).click();
  await expect(wall.locator(".mw-card")).toHaveCount(10);
  await wall.getByRole("button", { name: /国家奖学金/ }).click();
  await expect(wall.locator(".mw-detail")).toContainText("+1.5 分");
  await page.keyboard.press("Escape");
  await wall.getByRole("button", { name: /高星项目/ }).click();
  await expect(wall.locator(".mw-detail")).toContainText("1,000 Stars");
  await wall.locator(".mw-detail .mw-cta").click();
  await expect(wall).toHaveCount(0);
  await expect(page.locator(".oe-dialog")).toBeVisible();
  await requestStubReview(page);
  const [report] = await Promise.all([
    page.waitForEvent("popup"),
    page.locator(".oe-dialog .oe-main").click(),
  ]);
  await expect(report.locator(".awards")).toContainText("顶级名企");
  await report.getByRole("button",{name:/^实习与工作 /}).click();
  await expect(report.locator(".experienceReview .goldTag").first()).toHaveText("顶级名企");
  await report.close();
  await page.reload();
  await expect(btn.locator("i")).toBeVisible();
  await btn.click();
  await expect(wall.locator("[data-earned=true]")).toHaveCount(3);
  await expect(wall.locator(".mw-card b")).toHaveText(order);
  await expect(wall.locator(".mw-top")).toContainText("附加分 +3");
  await expect(wall.getByRole("button",{name:"顶级名企，已获得"})).toContainText("+2 分");
  await page.mouse.move(2, 2);
  await wall.screenshot({ path: info.outputPath("after.png") });
  await wall.getByRole("button", { name: /人气开源/ }).click();
  await expect(wall.locator("aside")).toContainText("1000 Stars");
  await page.keyboard.press("Escape");
  await expect(wall.locator(".mw-grid")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(btn.locator("i")).toHaveCount(0);
  for (const [width, height] of [
    [1440, 900],
    [1366, 768],
    [1280, 720],
    [1200, 640],
    [920, 780],
    [768, 780],
    [390, 780],
    [320, 780],
  ]) {
    await page.setViewportSize({ width, height });
    if (width <= 760) await page.locator(".review-menu-toggle").click();
    await expect(btn).toBeInViewport({ ratio: 1 });
    await btn.click();
    await expect(wall).toBeVisible();
    expect(await wall.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(
      true,
    );
    const layout = await wall.evaluate((el) => {
      const grid = el.querySelector(".mw-grid")!;
      return {
        columns: getComputedStyle(grid).gridTemplateColumns.split(" ").length,
        rows: new Set(
          [...grid.children].map((c) => c.getBoundingClientRect().top),
        ).size,
        overflow: Math.max(
          el.scrollHeight - el.clientHeight,
          grid.scrollHeight - grid.clientHeight,
        ),
      };
    });
    if (width >= 741)
      expect(layout, String(width)).toEqual({
        columns: 7,
        rows: 3,
        overflow: 0,
      });
    else expect(layout.columns).toBe(3);
    if (width === 1366)
      await wall.screenshot({ path: info.outputPath("laptop.png") });
    if (width === 390)
      await page.screenshot({ path: info.outputPath("phone.png") });
    await wall.locator(".mw-x").click();
  }
});
