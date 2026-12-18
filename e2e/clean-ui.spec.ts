import { readLibrary } from "./library";
import { test, expect } from "@playwright/test";

test("only the draft list scrolls and all actions stay visible", async ({page}) => {
  await page.goto("/");
  const toggle = page.getByRole("button", {name:"我的简历", exact:true});
  for (let i=1; i<8; i++) {
    await toggle.click();
    await page.getByTitle("复制当前这份").click();
  }
  await toggle.click();
  const menu = page.locator(".doc-menu");
  const last = menu.getByRole("menuitemradio").last();
  await expect(menu.getByRole("menuitemradio")).toHaveCount(8);
  for (const [width,height] of [[1660,990],[1280,560],[390,700],[760,320]]) {
    await page.setViewportSize({width,height});
    await last.scrollIntoViewIfNeeded();
    // Compact landscape can clip 1px of a 63px row in Chromium (62/63 visible).
    await expect(last).toBeInViewport({ratio: height <= 390 ? 0.98 : 0.99});
    await expect(menu).toBeInViewport({ratio:0.99});
    expect(await menu.evaluate(el=>el.scrollHeight-el.clientHeight)).toBeLessThanOrEqual(1);
    await expect(menu.getByTitle("复制当前这份")).toBeInViewport({ratio:1});
    await expect(menu.getByRole("searchbox")).toBeInViewport({ratio:1});
  }
});

test("pointer focus is quiet across document and toolbar fields, Tab stays visible", async ({page}) => {
  await page.goto("/");
  const name = page.locator(".document-name");
  await name.click();
  await expect(name).toHaveCSS("outline-style", "none");
  await page.keyboard.press("Tab");
  await expect(page.locator(".doc-toggle")).toHaveCSS("outline-style","solid");
  for (const field of ["简历字体", "纸张模式"]) {
    const select = page.getByLabel(field, {exact:true});
    await select.click();
    await expect(select).toHaveCSS("outline-style","none");
    await page.keyboard.press("Escape");
    await expect(select).toHaveCSS("outline-style","none");
  }
});

test("preview toolbar centers both rows with even outer spacing", async ({page}) => {
  // Start narrow so the initial editor pane leaves room for an unwrapped format row.
  await page.setViewportSize({width: 1280, height: 920});
  await page.goto("/");
  for (const width of [1280, 1420, 1800]) {
    await page.setViewportSize({width, height: 920});
    const toolbar = page.locator(".preview-toolbar");
    await expect(toolbar).toBeVisible();
    await expect.poll(() => toolbar.evaluate(el => {
      const center = (selector: string) => {
        const rect = el.querySelector(selector)!.getBoundingClientRect();
        return rect.top + rect.height / 2;
      };
      const first = center(".toolbar-actions");
      const second = center(".quick-actions");
      const zoom = center(".zoom-value");
      const zoomOnFirst = getComputedStyle(el.querySelector(".zoom-control")!).display === "contents";
      return Math.max(
        Math.abs(first - center(".step-field")),
        Math.abs(zoom - (zoomOnFirst ? first : second)),
        Math.abs(first + second - 2 * el.getBoundingClientRect().top - el.clientHeight),
      );
    })).toBeLessThan(1);
  }
  await page.setViewportSize({width: 1024, height: 920});
  await expect.poll(() => page.locator(".preview-toolbar").evaluate(el =>
    el.querySelector(".quick-actions")!.getBoundingClientRect().top -
    el.querySelector(".source-toolbar")!.getBoundingClientRect().bottom,
  )).toBeGreaterThanOrEqual(0);
});

test("document title aligns while the editor resizes, toolbar ordering and typography settings", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".doc-toggle")).toBeVisible();
  await expect(page.locator(".editor-panel")).toBeVisible();
  const checkName = async () => {
    await expect.poll(() => page.evaluate(() => Math.abs(
      document.querySelector(".doc-toggle")!.getBoundingClientRect().right -
      document.querySelector(".editor-panel")!.getBoundingClientRect().right
    ))).toBeLessThan(1);
  };
  await checkName();
  const handle = page.getByRole("separator", {
    name: "调整编辑区宽度",
    exact: true,
  });
  const checkToolbarEdges = async () => {
    await expect.poll(() => page.evaluate(() => {
      const left = document.querySelector(".editor-heading .mode-tabs")!.getBoundingClientRect();
      const right = document.querySelector(".source-toolbar")!.getBoundingClientRect();
      return Math.max(Math.abs(left.top - right.top), Math.abs(left.bottom - right.bottom));
    })).toBeLessThan(1);
  };
  await checkToolbarEdges();
  expect(await page.locator(".source-toolbar").evaluate(el =>
    {
      const zoom = el.parentElement!.querySelector(".zoom-value")!.getBoundingClientRect();
      const row = el.getBoundingClientRect();
      return zoom.top >= row.top && zoom.bottom <= row.bottom &&
        zoom.left > el.querySelector(".paper-mode")!.getBoundingClientRect().right;
    },
  )).toBe(true);
  const initialWidth = await page
    .locator(".editor-panel")
    .evaluate((el) => el.getBoundingClientRect().width);
  await handle.focus();
  await handle.press("ArrowRight");
  await handle.press("ArrowRight");
  expect(
    await page
      .locator(".editor-panel")
      .evaluate((el) => el.getBoundingClientRect().width),
  ).toBeGreaterThan(initialWidth);
  await checkToolbarEdges();
  await checkName();
  const number = page.locator(".source-toolbar .step-field input").first();
  await number.click();
  await expect(number).toHaveCSS("outline-style", "none");
  await expect(page.locator(".step-field .number-label").first()).toHaveCSS("outline-style", "none");
  await expect(page.locator(".source-toolbar .step-field").first()).toHaveCSS("outline-style", "none");
  expect(await page.locator(".zoom-track").evaluate(el=>el.clientWidth)).toBeGreaterThan(150);
  const previous = Number(await number.inputValue());
  await page.locator(".source-toolbar .step-buttons button").first().click();
  await expect(number).toHaveValue(String(previous + 1));
  await expect(page.locator(".editor-hint")).toHaveCount(0);
  expect(
    await page
      .locator(".source-toolbar button[aria-label]")
      .evaluateAll((els) =>
        els.slice(0, 9).map((el) => el.getAttribute("aria-label")),
      ),
  ).toEqual([
    "间距与字号",
    "主题颜色",
    "正文颜色",
    "撤销",
    "重做",
    "上传证件照",
    "上传校徽",
    "自定义 CSS",
    "正文两端对齐",
  ]);
  await page.getByRole("button", { name: "间距与字号", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "间距与字号", exact: true });
  await dialog.getByRole("button",{name:"页面与文字"}).click();
  await expect(dialog.locator(".settings-caption")).toHaveText(["字体与样式", "行距与字距", "页边距"]);
  const groups = dialog.locator(".page-settings");
  await expect(groups).toHaveCount(3);
  for (const [index, count] of [3, 5, 4].entries()) {
    const fields = groups.nth(index).locator(":scope > *");
    await expect(fields).toHaveCount(count);
    const rows = await fields.evaluateAll(els => els.map(el => Math.round(el.getBoundingClientRect().top)));
    expect(new Set(rows).size).toBe(Math.ceil(count / 2));
  }
  await page.screenshot({ path: "../clean-typography.png" });
  await dialog.getByLabel("简历字体", { exact: true }).selectOption("serif");
  await expect(page.locator(".resume-paper").first()).toHaveCSS(
    "font-family",
    /Noto Serif SC/,
  );
  await page.getByRole("button", { name: "关闭窗口", exact: true }).click();
  await page.getByRole("button", { name: "撤销", exact: true }).click();
  await expect(page.locator(".resume-paper").first()).toHaveCSS(
    "font-family",
    /Noto Sans SC/,
  );
  await page.getByRole("button", { name: "重做", exact: true }).click();
  await expect(page.locator(".resume-paper").first()).toHaveCSS(
    "font-family",
    /Noto Serif SC/,
  );
  await page.screenshot({ path: "../clean-toolbar.png" });
});

test("whiteboard creates a clean document while preserving the current resume", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "模板", exact: true }).click();
  const original = await page.getByLabel("简历名称").inputValue();
  await page.getByRole("button", { name: "使用白板模板", exact: true }).click();
  await expect(page.getByLabel("简历名称")).toHaveValue("空白简历");
  await expect(page.locator(".resume-paper")).toHaveCount(1);
  await expect(page.locator(".floating-picture")).toHaveCount(0);
  await expect(page.locator(".resume-paper")).toHaveText("");
  await expect(page.locator(".mini-blank")).toHaveText("");
  const row = page.locator("[data-simple]").first();
  await row.fill("从白板写起");
  await expect(page.locator(".resume-paper")).toContainText("从白板写起");
  await page.getByRole("button", { name: "我的简历", exact: true }).click();
  await page.getByRole("menuitemradio", { name: original }).click();
  await expect(page.getByLabel("简历名称")).toHaveValue(original);
  await expect(page.locator(".resume-paper")).toContainText("花绿青");
});

test("free mode has no footer and all page and export actions remain on the right", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "自由模式", exact: true }).click();
  await expect(page.locator(".free-canvas-host")).toBeVisible();
  await expect(
    page.locator(".free-footer,.free-zoom,.free-empty-selection"),
  ).toHaveCount(0);
  await expect(page.getByLabel("自由纸张颜色", { exact: true })).toHaveCount(0);
  const right = page.locator(".free-right");
  await expect(
    right.getByRole("button", { name: /^可编辑备份/ }),
  ).toBeVisible();
  await expect(right.getByRole("button", { name: /^本页 PNG/ })).toBeVisible();
  await right.getByRole("button", { name: "新增自由页", exact: true }).click();
  await expect(right.getByLabel("当前自由页")).toHaveValue("1");
  await right.getByLabel("当前自由页").selectOption("0");
  await expect(page.locator(".free-page-label")).toContainText("第 1 页");
  await page.screenshot({ path: "../clean-free-sidebar.png" });
});

test("toolbar steppers, template previews and theme geometry", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "模板", exact: true }).click();
  const spacing = page
    .locator(".source-toolbar")
    .getByLabel("行距", { exact: true });
  const before = Number(await spacing.inputValue());
  await page.getByRole("button", { name: "增加行距" }).click();
  expect(Number(await spacing.inputValue())).toBeCloseTo(before + 0.05);
  await page.getByRole("button", { name: "减少行距" }).click();
  expect(Number(await spacing.inputValue())).toBeCloseTo(before);
  await expect(page.locator(".sample-body")).toHaveCount(6);
  await expect(page.locator(".mini-blank")).toBeEmpty();
  await page.evaluate(() => document.fonts.ready);
  const cropped = await page
    .locator(".sample-sheet")
    .evaluateAll(
      (sheets) =>
        sheets.filter((el) => el.scrollHeight > el.clientHeight + 1).length,
    );
  expect(cropped).toBe(0);
  for (const width of [1500, 1280, 1100, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const toolbar = page.locator(".source-toolbar");
    const measure = () =>
      toolbar.evaluate((el) => [
        el.clientWidth,
        el.scrollWidth,
        el.clientHeight,
      ]);
    const [available, content, height] = await measure();
    expect(content).toBeLessThanOrEqual(available + 1);
    await page.locator(".theme-toggle").click();
    expect(await measure()).toEqual([available, content, height]);
  }
});

test("segmented controls respect keyboard navigation and motion preferences", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await page.getByRole("button", { name: "模板", exact: true }).click();
  const tabs = page.getByRole("tablist", { name: "模板与内容" });
  const first = tabs.getByRole("tab", { name: "整套模板" });
  const last = tabs.getByRole("tab", { name: "拼接内容" });
  await first.press("ArrowRight");
  await expect(last).toBeFocused();
  await expect(last).toHaveAttribute("aria-selected", "true");
  await expect(tabs.locator(".segment-mark")).toHaveCSS(
    "animation-name",
    "segment-slide",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await last.press("Home");
  await expect(first).toBeFocused();
  await expect(tabs.locator(".segment-mark")).toHaveCSS(
    "animation-name",
    "none",
  );
  await page.locator(".file-wrap > button").click();
  await expect(page.locator(".file-menu")).toHaveCSS("animation-name", "none");
});

test("panel navigation keeps drafts local and highlights the current Markdown line", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Markdown", exact: true }).click();
  const source = page.getByLabel("Markdown 简历内容");
  await source.press("Control+Home");
  await source.press("ArrowDown");
  await expect(page.locator(".markdown-numbers [data-current]")).toHaveText(
    "2",
  );
  await expect(page.getByRole("button", { name: "排版助手", exact: true })).toHaveCount(0);
  await page.locator(".file-wrap > button").click();
  await expect(page.getByRole("group", { name: "文件操作" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".file-menu")).toHaveCount(0);
});

test("template hover is temporary and only a click persists the selection", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1500, height: 950 });
  await page.goto("/");
  await page.getByRole("button", { name: "模板", exact: true }).click();
  const sheet = page.locator(".resume-paper").first();
  const choice = page.locator(".style-choice").nth(1);
  const stored = () =>
    readLibrary(page).then(lib => JSON.stringify(lib));
  await expect(sheet).toHaveClass(/template-blue/);
  const before = await stored();
  await choice.hover();
  await expect(sheet).toHaveClass(/template-black/);
  await expect(choice).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveClass(/template-blue/);
  await page.mouse.move(1, 1);
  await choice.hover();
  await expect(sheet).toHaveClass(/template-black/);
  await page.mouse.move(1, 1);
  await expect(sheet).toHaveClass(/template-blue/);
  expect(await stored()).toBe(before);
  await choice.click();
  await expect(choice).toHaveAttribute("aria-pressed", "true");
  await expect
    .poll(async () => JSON.parse((await stored())!).items[0].doc.template)
    .toBe("black");
});

test("zoom feedback follows manual and automatic sizing on narrow screens", async ({
  page,
}) => {
  await page.goto("/");
  const fit = page.locator(".zoom-value");
  const slider = page.getByRole("slider", { name: "预览缩放" });
  await expect(fit).toHaveAttribute("data-auto-fit", "true");
  const initial = Number(await slider.inputValue());
  await page.getByRole("button", { name: "放大预览" }).click();
  await expect(fit).toHaveAttribute("data-auto-fit", "false");
  await expect(slider).toHaveValue(String(initial + 10));
  await fit.click();
  await expect(slider).toHaveValue(String(initial));
  for (const width of [980, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(fit).toHaveAttribute("data-auto-fit", "true");
    const positions = await page
      .locator(".source-toolbar select")
      .evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().top));
    expect(positions).toHaveLength(2);
    expect(positions[0]).toBeCloseTo(positions[1], 0);
    for (const selector of [
      ".zoom-control",
      ".source-toolbar",
      ".paper-workspace",
    ]) {
      await expect
        .poll(() =>
          page
            .locator(selector)
            .evaluate((el) => el.scrollWidth - el.clientWidth),
        )
        .toBeLessThanOrEqual(1);
    }
  }
});

test("document title stays visible across header breakpoints", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".app-header")).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(page.locator(".app-header .brand > span")).toHaveCSS("font-size", "21px");
  await expect(page.locator(".app-header .brand-mark")).toHaveCSS("height", "30px");
  await expect(page.locator(".app-header .pdf-download")).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(page.locator(".paper-workspace .resume-paper").first()).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await page.locator(".theme-toggle").click();
  const pdf = page.locator(".app-header button[data-exporting]");
  await expect(pdf).toHaveCSS("background-color", "rgb(255, 207, 98)");
  await expect(pdf.locator(".pdf-download")).toHaveCSS("color", "rgb(29, 48, 76)");
  await page.locator(".theme-toggle").click();
  const title = page.getByLabel("简历名称", { exact: true });
  await title.fill("后端工程师 · 校园招聘 · 项目经历补充版");
  for (const width of [320, 390, 600, 601, 700, 701, 900, 901, 1121, 1500]) {
    await page.setViewportSize({ width, height: 840 });
    await expect(title).toBeVisible();
    const fits = await page.locator(".app-header").evaluate((el) => {
      const [brand, doc, actions] = [
        ".brand",
        ".doc-switch",
        ".header-actions",
      ].map((s) => el.querySelector(s)!.getBoundingClientRect());
      return (
        el.scrollWidth <= el.clientWidth + 1 &&
        brand.right <= doc.left &&
        (doc.bottom <= actions.top || doc.right <= actions.left)
      );
    });
    expect(fits, String(width)).toBe(true);
  }
});

test("templates only take preview space while open", async ({ page }) => {
  await page.goto("/");
  const toggle = page.getByRole("button", { name: "模板", exact: true });
  const panel = page.locator(".library-panel");
  const width = () => page.locator(".preview-panel").evaluate(el => el.clientWidth);
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(panel).toHaveCount(0);
  const full = await width();
  await toggle.click();
  await expect(panel).toBeVisible();
  await expect.poll(width).toBeLessThan(full);
  await toggle.click();
  await expect(panel).toHaveCount(0);
  await expect.poll(width).toBe(full);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(toggle).toBeHidden();
  await page.getByRole("button", { name: "模板与内容" }).click();
  await expect(panel).toBeVisible();
  await page.getByRole("button", { name: "简历", exact: true }).click();
  await expect(page.locator(".preview-panel")).toBeVisible();
});
