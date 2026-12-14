import { test, expect, type Page } from "@playwright/test";

async function edit(page: Page, source: string) {
  await page.goto("/");
  await page.getByRole("tab", { name: "Markdown", exact: true }).click();
  await page.locator(".markdown-editor").fill(source);
  await page.getByRole("tab", { name: "简单编辑" }).click();
  await page.evaluate(() => document.fonts.ready);
}

test("community contributions keep links through icon, brush and rich paste", async ({
  page,
}) => {
  await edit(
    page,
    "## 开源项目\n### 社区贡献 | [GitHub](https://github.com)\n- **工程建设：**开发\n- DeerFlow：优化 [#9108](https://example.com)\n待替换",
  );
  const rows = page.locator("[data-simple]");
  await rows.nth(1).click();
  await page.getByRole("button", { name: "图标库" }).click();
  await page.getByLabel("搜索图标").fill("git");
  await page.getByRole("button", { name: "GitHub", exact: true }).click();
  await rows.nth(2).click();
  await page.getByRole("button", { name: "格式刷" }).click();
  await rows.nth(3).click();
  await rows.nth(4).click();
  await rows.nth(4).evaluate((e) => {
    const r = document.createRange();
    r.selectNodeContents(e);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(r);
    const d = new DataTransfer();
    d.setData(
      "text/html",
      '<ul><li><strong>Qwen：</strong>新功能</li><li><a href="https://example.com">PR</a></li></ul>',
    );
    e.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData: d,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  await page.getByRole("tab", { name: "Markdown", exact: true }).click();
  const md = await page.locator(".markdown-editor").inputValue();
  expect(md).toContain("### :github:社区贡献 | [GitHub](https://github.com)");
  expect(md).toContain("- **DeerFlow：**优化 [#9108](https://example.com)");
  expect(md).toContain("- **Qwen：**新功能\n- [PR](https://example.com)");
});

test("one-page preview can be cancelled, applied and undone", async ({
  page,
}) => {
  const source = Array(64).fill("- **工程建设：**开发").join("\n");
  await edit(page, source);
  const papers = page.locator(".paper-workspace .resume-paper");
  const fit = page.getByRole("button", { name: "优化至一页" });
  await expect(papers).toHaveCount(2);
  await fit.click();
  await expect(papers).toHaveCount(1);
  await expect(fit.locator(".merge-paper")).toHaveAttribute("data-fitting","true");
  await expect(page.locator(".page-success")).toHaveCount(0);
  await page.locator(".preview-banner").getByText("取消").click();
  await expect(papers).toHaveCount(2);
  await fit.click();
  await page.getByRole("button", { name: "确认应用" }).click();
  await expect(papers).toHaveCount(1);
  await expect(page.locator(".page-success")).toHaveText("✦ 刚好一页");
  await page.getByRole("button", { name: "撤销", exact: true }).click();
  await expect(papers).toHaveCount(2);
  await expect(page.locator(".page-success")).toHaveCount(0);
  await page.getByRole("tab", { name: "Markdown", exact: true }).click();
  await expect(page.locator(".markdown-editor")).toHaveValue(source);
});

test("short spill can be located and previewed without rewriting content", async({page})=>{
  const source=Array.from({length:51},(_,i)=>"- 第 "+(i+1)+" 项").join("\n");
  await edit(page,source);
  await page.getByRole("button",{name:"定位跨页内容"}).click();
  await expect(page.locator(".edit-field.active")).toHaveCount(1);
  await page.getByRole("button",{name:"预览单页排版"}).click();
  await expect(page.locator(".preview-banner")).toContainText("一页预览");
});
