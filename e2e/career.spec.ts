import { requestStubReview } from "./reviewStub";
import { test, expect } from "@playwright/test";
import { pathToFileURL } from "node:url";

test("求职规划随毕业日期、阶段和可用时间生成并保留到离线报告", async ({
  page,
  context,
}, testInfo) => {
  await page.clock.setFixedTime(new Date(2026, 11, 15, 12));
  await page.goto("/");
  await page.getByRole("tab",{name:"Markdown",exact:true}).click();
  const editor = page.locator(".markdown-editor");
  const sample = await editor.inputValue();
  await editor.fill(sample.replace("2027.06","2028.06"));
  await page.getByRole("button", { name: "简历评测", exact: true }).click();
  const setup = page.locator(".oe-setup");
  await expect(setup.locator(".oe-tone button")).toHaveText(["幼师","经典","mean"]);
  await setup.getByRole("button",{name:"mean",exact:true}).click();
  await setup.getByLabel("求职阶段", { exact: true }).selectOption("暑期实习");
  await expect(setup.locator(".oe-planning, input[type=month]")).toHaveCount(0);
  await setup.getByLabel("Agent 开发设为主方向").click();
  await requestStubReview(page);
  const popup = page.waitForEvent("popup");
  await page.getByRole("button",{name:"查看报告"}).click();
  const report = await popup;
  await expect(report.locator(".coverMeta")).toContainText("mean");
  const plan = report.locator(".careerPlan");
  await expect(plan).toContainText("2026-12-15");
  await expect(plan).toContainText("2028-06 毕业（简历识别）");
  await expect(plan).toContainText("第二段实习");
  await expect(plan).toContainText("Agent 工程");
  await expect(plan).toContainText("后端开发");
  await expect(plan).toContainText("2027 年 3 月");
  await report
    .locator(".scores button")
    .filter({ hasText: "实习与工作" })
    .click();
  const baseline = Number(await report.locator(".gradeLine b").first().textContent());
  expect(baseline).toBeGreaterThan(0);
  // This fixture adds a single distinct, verified internship worth 16 points.
  const projected = baseline + 16;
  await report.locator(".timeLabels button").last().click();
  await expect(report.locator(".insight")).toContainText("第二段实习");
  const choices = report.locator(".routeChoices");
  const scores = report.locator(".gradeLine b");
  await expect(scores.first()).toHaveText(String(projected));
  await expect(report.locator(".insight .currentValue b")).toHaveText(String(projected));
  await expect(report.locator(".nextStep")).toContainText(baseline + " → " + projected + " 分");
  await choices.getByText("对口实习").click();
  await expect(report.locator(".nextStep")).toContainText("仅获得录用不加分");
  const delivery = Number(await scores.first().textContent());
  await choices.getByText("仅改简历").click();
  expect(Number(await scores.first().textContent())).toBeLessThan(delivery);
  await choices.getByText("深化项目").click();
  await expect(report.locator(".timeSummary")).toContainText("深化项目");
  await choices.getByText("综合提升").click();
  await report.locator(".careerCue").click();
  await expect(plan).toBeInViewport();
  const saving = report.waitForEvent("download");
  report.once("dialog", (dialog) => dialog.accept());
  await report.locator("#save").click();
  const file = await saving;
  const offline = await context.newPage();
  await offline.setViewportSize({ width: 390, height: 844 });
  const path = testInfo.outputPath("report.html");
  await file.saveAs(path);
  await offline.goto(pathToFileURL(path).href);
  await offline.locator(".timeLabels button").last().click();
  await offline.locator(".routeChoices").getByText("对口实习").click();
  await expect(offline.locator(".gradeLine b").first()).toHaveText(
    String(delivery),
  );
  expect(
    await offline.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(1);
  await expect(offline.locator(".careerPlan")).toHaveText(
    await plan.innerText(),
    { useInnerText: true },
  );
  expect(
    await offline
      .locator(".careerPlan")
      .evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
});
