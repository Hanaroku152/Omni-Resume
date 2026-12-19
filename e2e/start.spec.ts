import { readLibrary } from "./library";
import { test, expect } from "@playwright/test";

test("maintainer links and creating from a template preserve the original", async ({
  page,
}) => {
  await page.goto("/");
  const profile = "https://github.com/blackirlsama";
  await expect(page.getByRole("link", { name: "GitHub 主页" })).toHaveAttribute(
    "href",
    profile,
  );
  await page.getByRole("button", { name: "联系方式" }).click();
  await expect(
    page.getByRole("link", { name: "@blackirlsama" }),
  ).toHaveAttribute("href", profile);
  await page.keyboard.press("Escape");
  await expect(page.locator(".contact-popover")).toHaveCount(0);
  const original = await page.locator(".document-name").inputValue();
  await page.getByRole("button", { name: "新建我的简历" }).click();
  const modal = page.getByRole("dialog", { name: "新建我的简历" });
  await modal.getByLabel("简历名称").fill("后端实习");
  await modal.getByRole("button", { name: /青岚/ }).click();
  await modal.getByText("创建简历").click();
  await expect(page.locator(".document-name")).toHaveValue("后端实习");
  await expect(page.locator(".editor-footer")).toHaveCount(0);
  await expect(page.locator(".resume-paper").first()).toHaveClass(
    /template-teal/,
  );
  await expect(page.locator(".simple-name")).toHaveText("姓名");
  await expect(page.locator(".free-layer-svg")).toHaveCount(0);
  await page.getByRole("button", { name: "我的简历", exact: true }).click();
  await page.getByRole("menuitemradio", { name: original }).click();
  await expect(page.locator(".simple-name")).toHaveText("花绿青");
});
test("mobile template picker supports a clean whiteboard", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 650 });
  await page.goto("/");
  await page.getByRole("button", { name: "我的简历", exact: true }).click();
  await page.getByText("从模板新建").click();
  const dialog = page.getByRole("dialog", { name: "新建我的简历" });
  await dialog.getByRole("button", { name: "白板" }).click();
  await dialog.getByText("创建简历").click();
  await expect(page.locator(".resume-paper")).toHaveText("");
});

test("opens the A4 demo as a separate document", async ({ page }) => {
  await page.goto("/");
  const paper = page.locator(".resume-paper");
  await expect(paper).toHaveCount(1);
  await expect(paper).toHaveCSS("height", "1123px");
  await expect(paper).toContainText("项目经历");
  await expect(paper.locator('a[href="https://github.com/Hanaroku152/EchoFrame"]')).toBeVisible();
  await expect(paper.getByText("滚木事业部", { exact: false })).toHaveCount(3);
  await expect(paper).toContainText("开源贡献");
  await expect(paper).toContainText("任务编排");
  await expect(paper).toContainText("自动化评测");
  await expect(paper).toContainText("专业技能");
  const name = page.getByLabel("简历名称");
  await name.fill("原稿");
  await name.blur();
  await page.getByRole("button", { name: "模板", exact: true }).click();
  const openCopy = page.getByRole("button", { name: "打开示例副本" });
  await openCopy.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await expect(openCopy).toBeInViewport();
  await openCopy.click();
  // The demo title can change. Check that a separate draft is active.
  await expect.poll(async () => {
    const { activeId, items } = await readLibrary(page);
    const active = items.find(item => item.id === activeId);
    return Boolean(active?.name && active.name !== "原稿" &&
      items.some(item => item.id !== activeId && item.name === "原稿"));
  }).toBe(true);
  await expect(name).not.toHaveValue("原稿");
  await expect(paper).toContainText("任务编排");
});

test("intro is optional and can be reopened without changing the draft",async({page})=>{
  await page.goto("/");
  const guide=page.getByRole("region",{name:"新手引导"});
  await expect(guide).toHaveCount(0);
  await page.getByRole("button",{name:"快速上手"}).click();
  await expect(guide).toContainText("跟着预览编辑");
  await guide.getByRole("button",{name:"下一步"}).click();
  await expect(guide).toContainText("整理经历");
  await guide.getByRole("button",{name:"收起引导"}).click();
  await page.reload();
  await expect(guide).toHaveCount(0);
  await page.getByRole("button",{name:"快速上手"}).click();
  await expect(guide).toBeVisible();
});
