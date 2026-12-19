import { test, expect } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";

test("示例报告在手机与桌面离线回放，二次下载不带内部评分表", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(pathToFileURL(resolve("docs/omni-eval/sample.html")).href);
  await expect(page.locator(".coverMeta .quality summary")).toContainText("脱敏示例");
  await expect(page.locator(".scoreScene .center small")).toContainText("本地试算");
  const repository = "https://github.com/Hanaroku152/EchoFrame";
  const projectLink = page.locator(".proofPage a");
  await expect(projectLink).toHaveAttribute("href", repository);
  await expect(projectLink).toHaveAttribute("rel", "noopener noreferrer");
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.locator(".scores button")).toHaveCount(6);
    await page.locator(".scores button").filter({ hasText: "项目质量" }).click();
    await expect(page.locator(".reviewTitle a")).toHaveAttribute("href", repository);
    await projectLink.click({ trial: true });
    await page
      .locator(".scores button")
      .filter({ hasText: "教育背景" })
      .click();
    await expect(page.locator(".educationFacts")).toContainText("本科");
    await expect(page.locator("body")).not.toContainText(
      /折算后|压缩比例|计入基础分|同类取最高分/,
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width + 1);
    await page
      .locator(".scores button")
      .filter({ hasText: "视觉排版" })
      .click();
    await expect(page.locator(".insight .quickTake")).toBeVisible();
  }
  page.once("dialog", dialog => dialog.accept());
  const download = page.waitForEvent("download",{timeout:10000});
  await page.locator("#save").click();
  const file = info.outputPath("offline.html");
  await (await download).saveAs(file);
  const payload = readFileSync(file, "utf8").match(/^const report=(.*);$/m)![1];
  const sample = JSON.parse(payload);
  expect(sample.run).toMatchObject({mode:"local", example:true});
  expect(sample.entries.map((e: {title: string}) => e.title).slice(0, 3)).toEqual(["腾讯","快手","字节跳动"]);
  expect(sample.sheets).toHaveLength(1);
  const stars = sample.score.extra.lines.filter((l: {symbol: string}) => l.symbol === "star");
  expect(stars).toHaveLength(1);
  expect(sample.entries[stars[0].entry].title).toBe("EchoFrame");
  expect(stars[0].reason).toContain("100+ Stars");
  expect(sample.score.total).toBeCloseTo(sample.score.core + sample.score.extra.earned, 1);
  expect(payload.replaceAll("github.com/Hanaroku152/EchoFrame", "")).not.toMatch(/github\.com\/|2026\.XX/i);
  for (const internship of sample.entries.slice(0, 3)) {
    expect(internship.heading).toContain("滚木事业部");
    expect(internship.points.join("")).not.toMatch(/[\d%％]/);
  }
  expect(payload).not.toMatch(
    /"(weight|weights|ceiling|merit|denominator|adjustment|protection|conversion|upgrade|splitReason|rank|platform)"\s*:/,
  );
  await page.goto(pathToFileURL(file).href);
  await expect(projectLink).toHaveAttribute("href", repository);
  await page
    .locator(".scores button")
    .filter({ hasText: "方向匹配度" })
    .click();
  await expect(page.locator(".fitTitle").first()).toBeVisible();
  expect(errors).toEqual([]);
});
