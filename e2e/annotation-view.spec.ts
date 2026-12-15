import {test,expect} from "@playwright/test";
import {requestStubReview,mockChecks} from "./reviewStub";

test("原稿直接显示批注，支持切换和定位",async({page})=>{
  await mockChecks(page);
  await page.goto("/");
  await page.locator(".review-trigger").click();
  await requestStubReview(page);
  const [report]=await Promise.all([page.waitForEvent("popup"),page.locator(".oe-dialog .oe-main").click()]);
  const section=report.locator("#manuscript");
  await expect(section.locator(".inkLayer").first()).toBeVisible();
  await expect(section.locator(".switch,.heat")).toHaveCount(0);
  await section.locator(".proofGrid").focus();
  await report.keyboard.press("ArrowDown");
  await expect(section.locator(".marginCard.chosen b")).toContainText("02");
  await report.keyboard.press("ArrowUp");
  await expect(section.locator(".marginCard.chosen b")).toContainText("01");
  await section.locator(".editOrigin").click();
  await expect(section.locator(".editOrigin")).toContainText("已定位");
});
