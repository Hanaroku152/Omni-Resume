import { expect, test } from "@playwright/test";

test("paragraph menu fits short windows and supports keyboard selection", async ({
  page,
}) => {
  await page.goto("/");
  await page.setViewportSize({ width: 1250, height: 520 });
  await page.locator(".edit-field").first().hover();
  const add = page.locator(".block-gutter button").first();
  await add.click();
  const menu = page.getByRole("menu", { name: "添加内容菜单" });
  await expect(menu.getByRole("menuitem")).toHaveCount(11);
  await expect(menu.getByRole("menuitem").last()).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("menuitem", { name: "一级标题" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(add).toBeFocused();
});
test("selection tools fit mobile and canceling a link returns to the paragraph", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 590 });
  await page.goto("/");
  await page.getByRole("button", { name: "编辑", exact: true }).click();
  const line = page.locator(".simple-bullet").first();
  await line.dblclick();
  const selection = () =>
    line.evaluate((el) => {
      const range = getSelection()?.getRangeAt(0);
      return range && el.contains(range.commonAncestorContainer)
        ? [range.toString(), range.startOffset, range.endOffset]
        : null;
    });
  const before = await selection();
  expect(before?.[0]).toBeTruthy();
  const bar = page.getByRole("toolbar", { name: "选中文字格式" });
  await bar.getByLabel("左右布局").click();
  await expect(bar).toBeInViewport({ ratio: 1 });
  await expect(bar.locator(".columns-menu")).toBeInViewport({ ratio: 1 });
  await bar.getByLabel("添加链接").click();
  await expect(page.getByLabel("链接地址")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator(".simple-editor")).toBeFocused();
  await expect.poll(selection).toEqual(before);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
