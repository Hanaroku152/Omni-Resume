import { test, expect, type Page } from "@playwright/test";
const title = (p: Page) => p.getByLabel("简历名称", { exact: true });
const names = (p: Page) =>
  p.evaluate(() =>
    JSON.parse(localStorage.getItem("diyjobresume.docs.v1")!).items.map(
      (d: { name: string }) => d.name,
    ),
  );
async function history(p: Page) {
  await p.locator(".file-wrap>button").click();
  await p.getByRole("button", { name: "历史版本" }).click();
}
test("restore snapshot as separate draft", async ({ page }) => {
  await page.goto("/");
  const original = await title(page).inputValue();
  await history(page);
  await page.getByText("保存快照").click();
  await expect(page.getByText("恢复为新副本")).toBeVisible();
  await page.getByLabel("关闭历史版本").click();
  await title(page).fill("新版草稿");
  await expect.poll(() => names(page)).toContain("新版草稿");
  await history(page);
  await page.getByText("恢复为新副本").click();
  await expect(title(page)).toHaveValue(original + " · 恢复副本");
  expect(await names(page)).toContain("新版草稿");
});
test("stale tab can keep both edits", async ({ page, context }) => {
  await page.goto("/");
  await title(page).waitFor();
  const other = await context.newPage();
  await other.goto("/");
  await title(other).waitFor();
  await title(page).fill("甲稿");
  await expect(other.getByText("载入新版")).toBeVisible();
  await title(other).fill("乙稿");
  await expect(other.locator(".save-state")).toContainText("保存冲突");
  await other.getByText("另存本页副本").click();
  await expect
    .poll(() => names(page))
    .toEqual(expect.arrayContaining(["甲稿", "乙稿 · 本页副本"]));
});
test("external disk change preserves dirty draft", async ({ page }) => {
  await page.goto("/");
  await title(page).waitFor();
  const doc = await page.evaluate(
    () =>
      JSON.parse(localStorage.getItem("diyjobresume.docs.v1")!).items[0].doc,
  );
  let version = "a";
  await page.route("**/__resume-folder**", (r) =>
    r.fulfill({
      json: r.request().url().includes("?")
        ? {
            version: version.repeat(64),
            text: JSON.stringify({ ...doc, name: "文件" + version }),
          }
        : { files: ["sample.json"] },
    }),
  );
  await page.reload();
  await expect(title(page)).toHaveValue("文件a");
  await title(page).fill("编辑稿");
  await expect.poll(() => names(page)).toContain("编辑稿");
  version = "b";
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.getByText("重新读取文件").click();
  await expect(title(page)).toHaveValue("文件b");
  expect(await names(page)).toContain("编辑稿 · 本机草稿");
});

test("search drafts and switch with keyboard", async ({ page }) => {
  await page.goto("/");
  const original = await title(page).inputValue();
  const toggle = page.getByRole("button", { name: "我的简历", exact: true });
  await toggle.click();
  await page.locator(".doc-actions button").first().click();
  await title(page).fill("后端岗位");
  await toggle.click();
  const search = page.getByRole("searchbox");
  await search.fill("没有这个名字");
  await expect(page.getByText("没有匹配的简历，试试其他名称")).toBeVisible();
  await search.fill(original);
  await expect(page.getByRole("menuitemradio")).toHaveCount(1);
  await search.press("ArrowDown");
  await expect(page.getByRole("menuitemradio")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(title(page)).toHaveValue(original);
  await toggle.click();
  await expect(search).toHaveValue("");
  await search.press("Escape");
  await expect(toggle).toBeFocused();
});
