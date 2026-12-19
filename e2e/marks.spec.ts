import { test, expect } from "@playwright/test";
import { readLibrary } from "./library";
test("local library embeds and replaces a logo without losing the title", async ({
  page,
}) => {
  await page.goto("/");
  const field = page.locator(".field-entry").first();
  const before = await field.locator(".simple-entry").innerText();
  const open = async () => {
    await field.hover();
    await field.locator(".entry-logo-trigger").click();
  };
  await open();
  const search = page.getByLabel("搜索图标");
  await search.fill("pku");
  await page.getByRole("button", { name: "北京大学", exact: true }).click();
  const logo = page.locator(".resume-paper [data-inline-logo]").first();
  await expect(logo).toHaveAttribute("src", /^data:image\/png;base64,/);
  await expect(field.locator(".simple-entry")).toHaveText(before, {
    useInnerText: true,
  });
  await open();
  await search.fill("小大");
  await page.getByRole("button", { name: "灰度" }).click();
  await page.getByRole("button", { name: "MiniMax", exact: true }).click();
  await expect(logo).toHaveAttribute("alt", /MiniMax/);
  const replacement = await logo.getAttribute("src");
  expect(replacement).toMatch(/^data:image\/png;base64,/);
  // The preview can render after the transient saving indicator has cleared.
  await expect.poll(async () => {
    const { activeId, items } = await readLibrary(page);
    const draft = items.find(item => item.id === activeId);
    return draft?.doc.pictures.some(
      (p: { inlineLogo?: boolean; label: string; src: string }) =>
        p.inlineLogo && p.label.includes("MiniMax") && p.src === replacement,
    );
  }).toBe(true);
  await expect(page.locator(".save-state")).toContainText("已保存");
  await page.reload();
  await expect(logo).toHaveAttribute("alt", /MiniMax/);
  await expect(logo).toHaveAttribute("src", replacement!);
  await expect(field.locator(".simple-entry")).toHaveText(before, { useInnerText: true });
  await page.getByRole("button", { name: "导出 PDF", exact: true }).click();
  await expect(
    page.locator(".pdf-review [data-inline-logo]").first(),
  ).toHaveAttribute("alt", /MiniMax/);
  await page.keyboard.press("Escape");
  await open();
  await page.getByRole("button", { name: "移除行首图标" }).click();
  await expect(logo).toHaveCount(0);
  await expect(field.locator(".simple-entry")).toHaveText(before, {
    useInnerText: true,
  });
});
test("library fits a narrow viewport and accepts local files", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator(".simple-entry").first().click();
  await page.getByRole("button", { name: "图标库", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 780 });
  const dialog = page.locator(".icon-picker");
  await expect(dialog).toBeVisible();
  expect(
    await dialog.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
  await dialog
    .locator("input[type=file]")
    .setInputFiles("src/assets/wecom.png");
  await expect(page.locator("[data-inline-logo]").first()).toHaveAttribute(
    "alt",
    /上传图片/,
  );
});

test("icon search retains filters and supports keyboard selection", async ({
  page,
}) => {
  await page.goto("/");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "图标库", exact: true }).click();
  const dialog = page.locator(".icon-picker");
  const search = dialog.getByLabel("搜索图标");
  const category = dialog.getByRole("button", { name: "高校", exact: true });
  await category.click();
  await search.fill("no-such-campus-xyzz");
  await expect(dialog.getByText("查看全部图标")).toBeVisible();
  await dialog.getByRole("button", { name: "清空搜索" }).click();
  await expect(search).toBeFocused();
  await expect(category).toHaveAttribute("aria-pressed", "true");
  const icons = dialog.locator(".icon-grid button");
  await expect(icons.nth(1)).toBeVisible();
  await search.press("ArrowDown");
  await expect(icons.first()).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(icons.nth(1)).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(search).toBeFocused();
  await search.fill("pku");
  await expect(icons.first()).toHaveAccessibleName("北京大学");
  await expect(icons).toHaveCount(1);
  await search.dispatchEvent("keydown", { key: "Enter", isComposing: true });
  await expect(dialog).toBeVisible();
  await search.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(page.locator(".action-tip img")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".action-tip")).toHaveCount(0);
});
