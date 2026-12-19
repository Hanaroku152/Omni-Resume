import { test, expect, type Page } from "@playwright/test";
import { requestStubReview } from "./reviewStub";

test("同版编辑器与导出的 PDF 视觉分接近，窄屏报告可读", async ({
  page,
  context,
}) => {
  test.setTimeout(120000);
  await page.goto("/");
  await page.waitForSelector(".resume-paper");
  await page.evaluate(() => document.fonts.ready.then(() => true));
  const buffer = await page.pdf({
    preferCSSPageSize: true,
    printBackground: true,
  });
  async function grade(view: Page) {
    await requestStubReview(view);
    const opened = context.waitForEvent("page");
    await view
      .getByRole("dialog")
      .getByRole("button", { name: "查看报告" })
      .click();
    const report = await opened;
    const visual = report
      .locator(".scores button")
      .filter({ hasText: "视觉排版" });
    await visual.click();
    await expect(report.locator(".insight h3")).toContainText("视觉排版");
    const n = Number(await visual.locator("b").textContent());
    await report.setViewportSize({ width: 390, height: 844 });
    await expect(report.locator(".insight .quickTake")).toBeVisible();
    // ResizeObserver updates the report band after the viewport changes.
    await expect.poll(() =>
      report.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(391);
    await report.close();
    return n;
  }
  await page.getByRole("button", { name: "简历评测" }).click();
  const editor = await grade(page);
  const pdf = await context.newPage();
  await pdf.goto("/eval/");
  await pdf
    .locator('input[type="file"]')
    .setInputFiles({
      name: "fiction.pdf",
      mimeType: "application/pdf",
      buffer,
    });
  await pdf.locator(".pdf-consent input").check();
  const external = await grade(pdf);
  test
    .info()
    .annotations.push({
      type: "视觉排版",
      description: JSON.stringify({ editor, external }),
    });
  console.log({ editor, external });
  expect(Math.min(editor, external)).toBeGreaterThan(0);
  expect(Math.abs(editor - external)).toBeLessThanOrEqual(3);
});
