import { requestStubReview } from "./reviewStub";
import { test, expect } from "@playwright/test";
import { pathToFileURL } from "node:url";

test("求职规划随毕业日期、阶段和可用时间生成并保留到离线报告", async ({
  page,
  context,
}, testInfo) => {
  await page.clock.setFixedTime(new Date(2026, 11, 15, 12));
  await page.goto("/");
  await page.getByRole("tab", { name: "Markdown", exact: true }).click();
  const editor = page.locator(".markdown-editor");
  const sample = await editor.inputValue();
  expect(sample).toContain("2024.0X-2028.0X");
  await page.getByRole("button", { name: "简历评测", exact: true }).click();
  const setup = page.locator(".oe-setup");
  await expect(setup.locator(".oe-tone button")).toHaveText([
    "幼师",
    "经典",
    "mean",
  ]);
  await setup.getByRole("button", { name: "mean", exact: true }).click();
  await setup.getByLabel("求职阶段", { exact: true }).selectOption("暑期实习");
  await expect(setup.locator(".oe-planning, input[type=month]")).toHaveCount(0);
  await setup.getByLabel("Agent 开发设为主方向").click();
  await requestStubReview(page);
  const popup = page.waitForEvent("popup");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "查看报告" })
    .click();
  const report = await popup;
  await expect(report.locator(".coverMeta")).toContainText("mean");
  const plan = report.locator(".careerPlan");
  await expect(plan.locator(".careerMeta")).not.toContainText("2026-12-15");
  await expect(plan.locator(".careerMeta")).toContainText("2027 年 3 月前后集中投递");
  await expect(plan).toContainText("2028 届");
  await expect(plan).toContainText("现有经历足以支撑投递");
  await expect(plan).toContainText("Agent 开发");
  await expect(plan).toContainText("后端开发");
  await expect(report.locator(".jobTimeline li")).toHaveCount(3);
  await report
    .locator(".scores button")
    .filter({ hasText: "实习与工作" })
    .click();
  const baseline = Number(
    await report.locator(".gradeLine b").first().textContent(),
  );
  expect(baseline).toBeGreaterThan(0);
  // No delivery before applications. The summer placement itself can add evidence.
  await report.locator(".timeLabels button").last().click();
  await expect(report.locator(".insight")).toContainText("实习与工作");
  await expect(report.locator(".timeDragging")).toHaveCount(0);
  const projected=Number(await report.locator(".insight .currentValue b").first().textContent());
  await expect(report.locator(".gradeLine b").first()).toHaveText(String(projected));
  expect(projected).toBeGreaterThanOrEqual(baseline);
  await expect(report.locator(".forecastRoutes")).toHaveCount(0);
  const saving = report.waitForEvent("download");
  report.once("dialog", (dialog) => dialog.accept());
  await report.locator("#save").click();
  const file = await saving;
  const offline = await context.newPage();
  await offline.setViewportSize({ width: 390, height: 844 });
  const path = testInfo.outputPath("report.html");
  await file.saveAs(path);
  await offline.goto(pathToFileURL(path).href);
  await expect(offline.locator(".forecastRoutes")).toHaveCount(0);
  await offline.locator(".timeLabels button").last().click();
  await expect(offline.locator(".jobTimeline")).toHaveText(
    await report.locator(".jobTimeline").innerText(),
    { useInnerText: true },
  );
  await expect(offline.locator(".gradeLine b").first()).toHaveText(
    String(projected),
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

test("求职规划首段实习只在数月完成任务后显示，回到当前不会变成零分", async ({page})=>{
  await page.clock.setFixedTime(new Date(2026,7,1,12));
  await page.goto("/");
  await page.getByRole("tab",{name:"Markdown",exact:true}).click();
  await page.locator(".markdown-editor").fill([
    "# 示例稿","电话：13800000000 | 邮箱：test@example.com","## 教育背景",
    "### 示例大学 | 软件工程 | 本科 2024.09 - 2028.06","## 项目经历",
    "### 晨风 | 独立开发",
    "- 独立负责核心模块，基于 Redis 和 MySQL 实现订单接口幂等写入与超时重试，使用压测回放验证，重复请求率从 5% 降至 1%。",
    "- 设计退款接口，为解决重复退款，用唯一索引绑定订单和流水号，回放后未出现重复扣款。"
  ].join("\n"));
  await page.getByRole("button",{name:"简历评测",exact:true}).click();
  const setup = page.locator(".oe-setup");
  await setup.getByLabel("求职阶段",{exact:true}).selectOption("日常实习");
  const backend = setup.getByRole("button",{name:"后端",exact:true});
  if (await backend.getAttribute("aria-pressed") !== "true") await backend.click();
  await setup.getByLabel("后端设为主方向").click();
  await requestStubReview(page);
  const popup = page.waitForEvent("popup");
  await page.getByRole("dialog").getByRole("button",{name:"查看报告"}).click();
  const report = await popup;
  const axis = report.locator(".gradeLine").filter({hasText:"实习与工作"});
  const phase = report.locator(".timeLabels button");
  await expect(axis.locator("b")).toHaveText("—");
  await axis.click();
  await expect(report.locator(".insight")).toContainText("按项目评估");
  await phase.nth(2).click();
  await expect(axis.locator("b")).toHaveText("—");
  await phase.last().click();
  await expect(axis.locator("b")).toHaveText(/^[1-9]\d+$/);
  await expect(report.locator(".insight")).not.toContainText("0 →");
  await expect(report.locator(".forecastRoutes")).toHaveCount(0);
  await phase.first().click();
  await expect(axis.locator("b")).toHaveText("—");
});
