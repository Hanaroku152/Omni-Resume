import { test, expect, type Page } from "@playwright/test";
const open = async (page: Page) => {
  await page.getByRole("button", { name: "导出 PDF", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "PDF 导出预览" });
  await expect(dialog).toBeVisible();
  return dialog;
};
test("review is read-only and removed before printing", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    window.print = () =>
      (document.body.dataset.printState = document.querySelector(".pdf-review")
        ? "duplicate"
        : "ready");
  });
  const review = await open(page);
  await expect(review.getByText(/含示例信息或填写提示/)).toBeVisible();
  await expect(review.locator(".pdf-page")).toHaveAttribute("inert", "");
  await expect(review.locator(".row-name")).toHaveText("花绿青");
  await review.getByText("适应宽度").click();
  await expect
    .poll(() =>
      review
        .locator(".pdf-stage")
        .evaluate((e) => e.scrollHeight > e.clientHeight),
    )
    .toBe(true);
  await review.getByText("仍然导出 PDF").click();
  await expect(page.locator("body")).toHaveAttribute(
    "data-print-state",
    "ready",
  );
  await expect(page.locator(".resume-paper")).toHaveCount(1);
});
test("preview navigates multiple pages and locates an incomplete paragraph", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Markdown", exact: true }).click();
  const text = [
    "# 测试稿",
    ...Array.from({ length: 100 }, (_, i) => "- 示例段落 " + (i + 1)),
    "## [填写项目名称]",
  ].join("\n");
  await page.locator(".markdown-editor").fill(text);
  await expect
    .poll(() => page.locator(".paper-workspace .resume-paper").count())
    .toBeGreaterThan(1);
  const review = await open(page);
  await review.getByLabel("下一页").click();
  await expect(review.locator(".resume-paper")).toHaveAttribute(
    "data-page",
    "1",
  );
  await page.keyboard.press("ArrowLeft");
  await expect(review.locator(".resume-paper")).toHaveAttribute(
    "data-page",
    "0",
  );
  await review
    .locator("li")
    .filter({ hasText: "填写" })
    .getByText("查看位置")
    .click();
  await expect(review.locator("[data-pdf-focus]")).toBeInViewport();
  await expect(review.locator("[data-pdf-focus]")).toContainText("填写项目名称");
  await review.getByText("去修改").click();
  await expect(page.locator("[data-pdf-focus]")).toHaveCount(0);
  await expect(
    page.locator(".paper-workspace .row-section").last(),
  ).toBeInViewport();
  await expect(page.locator(".markdown-editor")).toHaveValue(text);
});
test("mobile export closes back to the editor", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await page.getByRole("button", { name: "编辑", exact: true }).click();
  const review = await open(page);
  await expect(review.getByLabel("关闭导出预览")).toBeInViewport({ ratio: 1 });
  await expect(review.getByRole("button", {name:"仍然导出 PDF"})).toBeInViewport({ ratio: 1 });
  await expect(review.getByText("返回修改")).toBeInViewport({ ratio: 1 });
  await expect(review.locator(".pdf-page")).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(page.locator(".editor-panel")).toBeVisible();
});

test("只换邮箱仍提示示例电话，替换后不再警告",async({page})=>{
  await page.goto("/");
  await page.getByRole("tab",{name:"Markdown",exact:true}).click();
  const editor=page.locator(".markdown-editor");
  await editor.fill("# 测试稿\n电话：123 4567 8910 | 邮箱：me@site.cn");
  await expect((await open(page)).getByText(/含示例信息或填写提示/)).toBeVisible();
  await page.keyboard.press("Escape");
  await editor.fill("# 测试稿\n电话：13812345678 | 邮箱：me@site.cn");
  await expect((await open(page)).getByText("未发现明显排版问题")).toBeVisible();
});

test("完成简历后轻提示，继续输入即消失，导出前可直接评测",async({page})=>{
  await page.goto("/");
  await page.getByRole("tab",{name:"Markdown",exact:true}).click();
  const editor=page.locator(".markdown-editor");
  const content=["# 测试稿","电话：13812345678 | 邮箱：me@site.cn","## 教育背景","软件工程本科","## 项目经历","- "+"搭建独立检索服务并验证不同条件下的检索效果。".repeat(6)].join("\n");
  await editor.fill(content);
  const invite=page.locator(".review-invite");
  await expect(invite).toBeVisible({timeout:8000});
  await expect(invite).toContainText("写得差不多了？一起看看哪里还能改");
  await expect(editor).toBeFocused();
  await editor.fill(content+"已上线。");
  await expect(invite).toBeHidden();
  const dialog=await open(page);
  await dialog.locator(".export-eval").click();
  await expect(page.locator(".oe-dialog")).toBeVisible();
});
