import { test, expect } from "@playwright/test";

test("Markdown source colors keep native text, IME and wrapped line positions", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Markdown", exact: true }).click();
  const md = page.locator(".markdown-editor");
  const layer = page.locator(".md-colors");
  // The current sample has no inline code. Include it explicitly in the syntax fixture.
  await md.fill((await md.inputValue())+"\n- 使用 `Redis` 缓存");
  const original = await md.inputValue();
  await expect(layer).toBeVisible();
  for (const kind of ["heading", "link", "code", "strong"])
    await expect(layer.locator(".md-" + kind).first()).toBeAttached();
  await md.press("Control+Home");
  await md.dispatchEvent("compositionstart");
  await expect(layer).toBeHidden();
  await expect(md).not.toHaveCSS("color", "rgba(0, 0, 0, 0)");
  await md.dispatchEvent("compositionend");
  await expect(layer).toBeVisible();
  const grip = page.getByRole("separator", { name: "调整编辑区宽度" });
  const handle = await grip.boundingBox();
  await page.mouse.move(handle!.x + 1, handle!.y + 50);
  await page.mouse.down();
  await page.mouse.move(handle!.x + 100, handle!.y + 50);
  await page.mouse.up();
  await expect(layer).toBeVisible();
  await expect
    .poll(() =>
      md.evaluate((el) =>
        Math.abs(
          el.scrollHeight -
            el.parentElement!.querySelector<HTMLElement>(".md-colors")!.offsetHeight,
        ),
      ),
    )
    .toBeLessThanOrEqual(1);
  await expect(md).toHaveValue(original);
  await md.press("Control+End");
  await md.press("Enter");
  await page.keyboard.insertText("中文编辑");
  await expect(md).toHaveValue(/中文编辑$/);
  await expect(layer).toContainText("中文编辑");
});

test("Markdown wheel scroll follows both panes and can be disabled", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1500, height: 780 });
  await page.goto("/");
  await page.getByRole("tab", { name: "Markdown", exact: true }).click();
  const md = page.locator(".markdown-editor"),
    paper = page.locator(".paper-workspace");
  const top = (el: typeof md) => el.evaluate((e) => e.scrollTop);
  await md.hover();
  await page.mouse.wheel(0, 950);
  await expect.poll(() => top(paper)).toBeGreaterThan(30);
  await paper.hover();
  await page.mouse.wheel(0, -900);
  await expect.poll(() => top(md)).toBe(0);
  await page.getByLabel("同步滚动").uncheck();
  await md.hover();
  await page.mouse.wheel(0, 950);
  await expect.poll(() => top(md)).toBeGreaterThan(900);
  expect(await top(paper)).toBe(0);
});
