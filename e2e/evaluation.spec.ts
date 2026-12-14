import { test, expect } from "@playwright/test";
test("one mixed report, local-only, with comparison and source navigation", async ({
  page,
}) => {
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "简历评测" });
  await trigger.click();
  const dialog = page.locator(".oe-dialog");
  await expect(
    dialog.getByRole("button", { name: "经典", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await dialog.getByText("幼师", { exact: true }).click();
  await expect(dialog.locator(".oe-tone p")).toHaveCount(0);
  await expect(dialog.getByText("幼师", { exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await dialog.getByText("经典", { exact: true }).click();
  for (const role of ["后端开发", "Agent 开发"])
    if (
      (await dialog
        .getByText(role, { exact: true })
        .getAttribute("aria-pressed")) !== "true"
    )
      await dialog.getByText(role, { exact: true }).click();
  await expect(dialog.getByLabel("目标岗位 JD")).toBeVisible();
  await expect(dialog.getByLabel("补充能力要求")).toHaveCount(0);
  await dialog.locator("textarea").fill("Java 或 Go，具备 Redis 经验优先");
  await expect(dialog.locator(".oe-need")).toHaveCount(2);
  const open = async () => {
    await dialog.getByLabel("评测设置").click();
    await dialog.getByLabel("评测方式").selectOption("local");
    await dialog.getByText("完成", { exact: true }).click();
    const [tab] = await Promise.all([
      page.waitForEvent("popup"),
      dialog.locator(".oe-main").click(),
    ]);
    await expect(tab.locator(".coverMeta")).toContainText(
      "后端开发 × Agent 开发",
    );
    return tab;
  };
  const first = await open();
  await expect(first.locator("main>section")).toHaveCount(4);
  const badge = first.locator(".coverMeta .quality");
  await expect(badge.locator("summary")).toHaveText("含示例信息");
  await expect(badge.locator("div").first()).not.toBeVisible();
  await badge.locator("summary").click();
  await expect(badge.locator("div").first()).toBeVisible();
  await badge.locator("summary").press("Escape");
  await expect(badge.locator("div").first()).not.toBeVisible();
  await expect(first.locator(".brief h2")).toHaveText(/^你是一个.{3,8}的「实践派」候选人$/);
  await expect(first.locator(".brief .portraitLabel")).toHaveCount(1);
  await expect(first.locator(".brief p").first()).toContainText("8.6 MB 降至 1.9 MB");
  await expect(first.locator(".coverAdvice")).toHaveCount(0);
  await expect(first.locator("#appendix,footer,.runSummary")).toHaveCount(0);
  await expect(first.locator("#interview, nav a[href='#interview']")).toHaveCount(0);
  const band = first.locator(".chapterBand");
  const track = band.locator(".bandTrack");
  await expect(band).toBeInViewport();
  expect((await first.locator("#scorehead").boundingBox())!.y).toBeGreaterThanOrEqual(1199);
  await expect(band.locator("button")).toHaveCount(0);
  await band.hover();
  await band.click();
  await expect(track).toHaveCSS("animation-play-state", "running");
  await first.emulateMedia({ reducedMotion: "reduce" });
  await expect(track).toHaveCSS("animation-name", "none");
  await first.emulateMedia({ reducedMotion: "no-preference" });
  const scene = first.locator(".scoreScene");
  await expect(scene.locator(".paperRole")).toHaveText("后端开发");
  await expect(scene.locator(".paperName")).not.toBeEmpty();
  await expect(scene.locator(".center small")).toHaveText("本地试算 / 112");
  await expect(scene.locator(".scoreParts")).toContainText("附加分 +");
  await expect(scene.locator("circle[pathLength]")).toHaveAttribute("pathLength","112");
  await expect(scene).toBeInViewport({ ratio: 0.95 });
  expect(
    await scene.evaluate(
      (el) =>
        el.getBoundingClientRect().left >=
        document.querySelector(".brief")!.getBoundingClientRect().right,
    ),
  ).toBe(true);
  await expect(
    first.locator("#overview .brief button"),
  ).toHaveCount(0);
  await expect(first.locator("#overview")).not.toContainText(/本次优先修改|值得保留/);
  await expect(first.locator("#overview")).not.toContainText("定位问题");
  await first.locator('nav a[href="#scorehead"]').click();
  await expect(first.locator(".scores")).toBeInViewport();
  await first.locator(".scores button").first().hover();
  await expect(first.locator(".radarData circle").first()).toHaveAttribute(
    "r",
    "7",
  );

  await expect
    .poll(() =>
      first
        .locator(".proofPage img")
        .first()
        .evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBeGreaterThan(700);
  const insight = first.locator(".insight");
  await expect(first.locator(".brief p .keyPhrase").first()).toBeVisible();
  const axes = await first.locator(".scores button span").allTextContents();
  await expect(first.locator(".radar .referenceRing")).toHaveCount(1);
  await expect(first.locator(".radarData polygon")).toHaveAttribute("stroke-width", "1.25");
  await expect(first.locator("#scorehead")).not.toContainText("data-resume-role");
  const slider = first.getByRole("slider",{name:"提升阶段"});
  const outline = first.locator(".goalOutline");
  await expect(slider).toHaveValue("0");
  await expect(first.locator(".timePanel small")).toHaveCount(0);
  await expect(outline).toBeHidden();
  const current = await first.locator(".scores b").allTextContents();
  const initial = await first.locator(".splitScore").textContent();
  const coverScore = await scene.locator(".center b").textContent();
  await slider.press("ArrowRight");
  await expect(first.locator(".timeSummary")).toContainText("当天");
  await first.locator(".timeLabels button").last().click();
  await expect(slider).toHaveValue("3");
  await expect(outline).toBeVisible();
  await expect(insight.locator(".nextStep")).toHaveCount(1);
  await expect(first.locator(".timeSummary")).toContainText("数月");
  await expect.poll(()=>first.locator(".scores b").allTextContents()).not.toEqual(current);
  await expect(first.locator(".splitScore")).not.toHaveText(initial!);
  await expect(scene.locator(".center b")).toHaveText(coverScore!);
  await slider.press("Home");
  await expect.poll(()=>first.locator(".scores b").allTextContents()).toEqual(current);
  await expect(outline).toBeHidden();
  await expect(first.locator(".radar radialGradient")).toHaveCount(1);
  await expect(first.locator(".scores .beyond").first()).toBeVisible();
  await expect(band.locator(".bandLoop").first().locator("span")).toHaveText(
    (await first.locator(".coverMeta small").first().innerText()).split(/ [·×] /),
  );
  expect(axes).not.toContain("科研论文");
  expect(axes).toContain("方向匹配度");
  expect(axes).not.toContain("专业深度");
  expect(axes).not.toContain("加分能力");
  expect(axes).not.toContain("附加分");
  await expect(first.locator(".bonusSummary h3")).toHaveText(/^附加能力.*综合加分 \+\d/);
  await expect(first.locator(".bonusSummary .readingPoint").first()).toBeVisible();
  expect(axes).not.toContain("竞赛荣誉");
  expect(axes).not.toContain("开源贡献");
  expect(await first.locator(".radar .gradeLine span").allTextContents()).toEqual(axes);
  await expect(first.locator(".radarData circle")).toHaveCount(axes.length);
  for (let i = 0; i < axes.length; i++) {
    await first.locator(".scores button").nth(i).click();
    await expect(insight.locator("h3")).toBeVisible();
    await expect(insight).not.toContainText(/递减加分|折算为|计入履历|该项权重|按最高可识别阶段计算/);
    await expect(insight.locator(".scoreReason")).not.toContainText(
      /补充|改写参考|可以先|调大字号|［/,
    );
    await expect(insight.locator(".quickTake")).toHaveCount(1);
    await expect(insight.locator(".quickTake")).toBeVisible();
    if (axes[i] === "视觉排版") await expect(insight.locator(".quickTake")).toContainText("字号和行距");
    if (["项目质量","实习与工作"].includes(axes[i])) {
      await expect(insight.locator(".experienceReview p")).toHaveCount(axes[i]==="项目质量"?2:1);
      await expect(insight.locator("table")).toHaveCount(0);
    }
    if (axes[i] === "表达质量") {
      await expect(insight.locator(".nextStep")).toBeEmpty();
      await expect(insight.locator(".writingGrid dt")).toHaveCount(6);
      await expect(insight.locator(".writingQuote,.writingDraft")).toHaveCount(0);
      }
    if (axes[i] === "视觉排版") {
      await expect(insight).not.toContainText(/偏小|可精简/);
      await expect(insight).toContainText("3 行以内");
      await expect(insight.locator(".visualVerdict")).toHaveCount(6);
      await expect(insight.locator(".visualVerdict small")).toHaveCount(6);
      await expect(insight.locator(".currentValue")).toContainText("/ 100");
      await expect(insight.locator(".scoreBasis")).toHaveCount(0);
      await expect(insight.locator(".visualVerdict").last()).toBeVisible();
      await expect(insight.locator("details,summary")).toHaveCount(0);
    }
    if (axes[i] === "教育背景") await expect(insight).toContainText("985");
    if (axes[i] === "项目质量")
      await expect(insight.locator(".keyPhrase").first()).toBeVisible();
    if (axes[i] === "方向匹配度") {
      await expect(insight).toContainText("Redis");
      await expect(insight.locator(".fitTitle strong")).toHaveText(["后端开发 ★","Agent 开发"]);
      await expect(insight.locator(".fitTitle b")).toHaveText(["83%","70%"]);
      await expect(insight.locator(".fitLine").first()).toContainText("可靠性有结果验证");
      await expect(insight.locator(".jdCheck")).toContainText("Java 或 Go（必备）待确认");
      await expect(insight.locator(".jdCheck")).toContainText("Redis（优先）有实践");
      await first.locator(".timeLabels button").last().click();
      await expect(insight.locator(".nextStep .fitLine")).toHaveCount(2);
      await expect(insight.locator(".scoreReason")).toBeHidden();
      await slider.press("Home");
      await expect(insight.locator(".scoreReason")).toBeVisible();
    }
    await expect(insight.locator(".scoreReason").first()).toBeVisible();
    await expect(insight.locator("a,button,blockquote")).toHaveCount(0);
    await expect(insight).not.toContainText("↗");
    await expect(insight.locator(".scoreReason")).not.toBeEmpty();
  }
  const lastScore = first.locator(".scores button").last();
  await lastScore.press("ArrowRight");
  await expect(first.locator(".scores button").first()).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await first.setViewportSize({ width: 390, height: 844 });
  await slider.scrollIntoViewIfNeeded();
  const bounds = (await slider.boundingBox())!;
  await first.mouse.move(bounds.x+12,bounds.y+bounds.height/2);
  await first.mouse.down();
  await first.mouse.move(bounds.x+bounds.width*.45,bounds.y+bounds.height/2);
  const between=Number(await slider.inputValue());
  expect(between).toBeGreaterThan(1);
  expect(between).toBeLessThan(2);
  await first.mouse.move(bounds.x+bounds.width-12,bounds.y+bounds.height/2,{steps:8});
  await first.mouse.up();
  await expect(slider).toHaveValue("3");
  await expect(first.locator(".timeSummary")).toContainText("数月");
  const raised = first.locator('.gradeLine b[data-gain^="+"]').first();
  await expect.poll(()=>raised.evaluate(el=>getComputedStyle(el,"::after").content)).toMatch(/\+\d+/);
  await expect
    .poll(() =>
      first.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    )
    .toBe(true);
  await first.locator(".scores button").last().click();
  await expect(insight.locator(".scoreReason")).toBeVisible();
  await first.setViewportSize({ width: 1800, height: 1200 });
  const dims = first.getByLabel("维度", { exact: true });
  await dims.selectOption({ value: "成果说服力" });
  await expect(
    first.locator(".marginCard:visible").first().locator("b"),
  ).toContainText("成果说服力");
  await expect(
    first.locator('.marginCard:visible:not([data-dimension="成果说服力"])'),
  ).toHaveCount(0);
  await dims.selectOption({ index: 0 });
  const pin = first.locator('.pin[aria-label*="说明延迟"]').first();
  await pin.locator("b").click();
  await expect(first.locator(".marginCard.chosen b")).toContainText(
    "成果说服力",
  );
  await first.locator('.pin[aria-label*="说明延迟"]').click();
  const refs = first.locator(".marginCard.chosen .refChip");
  await expect(refs).toHaveCount(3);
  await refs.last().click();
  await expect(first.locator(".ink.chosen.text")).toHaveCount(3);
  await expect(first.locator(".ink.current")).toHaveAttribute("data-ref", "2");
  const inkRatios = await first
    .locator(".ink.chosen rect")
    .evaluateAll((rects) =>
      rects.map((rect) => {
        const img = rect.closest(".proofPage")!.querySelector("img")!;
        const canvas = document.createElement("canvas");
        const image = img.getBoundingClientRect(),
          box = rect.getBoundingClientRect();
        const ctx = canvas.getContext("2d")!;
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        ctx.drawImage(img, 0, 0);
        const sx = canvas.width / image.width,
          sy = canvas.height / image.height;
        const pixels = ctx.getImageData(
          (box.left - image.left) * sx,
          (box.top - image.top) * sy,
          box.width * sx,
          box.height * sy,
        ).data;
        return (
          (pixels.filter((n, i) => i % 4 === 0 && n < 185).length * 4) /
          pixels.length
        );
      }),
    );
  expect(Math.min(...inkRatios)).toBeGreaterThan(0.02);
  await first.getByRole("button", { name: "标为已核对" }).click();
  await expect(first.locator(".marginCard.reviewed")).toHaveCount(1);
  const filter = first.getByLabel("状态", { exact: true });
  await filter.selectOption({ label: "已核对" });
  await expect(first.locator(".marginCard:visible")).toHaveCount(1);
  await filter.selectOption({ index: 0 });
  await first.locator(".marginCard").first().click();
  await expect(first.locator(".pin.chosen b")).toHaveText("1");

  await expect(first.locator("#assessment .roleReading h3")).toHaveText([
    "后端开发",
    "Agent 开发",
    "岗位要求",
  ]);
  await expect(first.locator(".comparison table")).toHaveCount(2);
  await expect(first.locator(".roleGap")).toHaveCount(3);
  await expect(
    first.locator("#assessment details, #assessment button"),
  ).toHaveCount(0);
  await expect(
    first.locator(
      ".methodBranch,.methodTree,.gradeHelp,.scoreEvidence,.diagnostics",
    ),
  ).toHaveCount(0);
  await expect(first.locator(".comparison").last()).toContainText("Redis");
  await expect(first.locator("#manuscript")).not.toContainText(
    "截图含原始个人信息",
  );
  await first.locator(".editOrigin").click();
  await expect(page.getByLabel("修改稿")).toBeVisible();
  await page.getByLabel("修改稿").fill("修改前先核对分页。".repeat(36));
  await expect(page.getByText(/按当前版式试排/)).toBeVisible();
  await page.getByRole("button", { name: "定位原文", exact: true }).click();
  await first.close();
  await trigger.click();
  const second = await open();
  await expect(second.locator(".marginCard").first()).toContainText("原文仍在");
  await expect(second.locator(".change")).toHaveCount(0);
});
test("AI comments are opt-in and must cite a matching passage", async ({
  page,
}) => {
  let called = 0;
  await page.route("https://judge.invalid/**", async (route) => {
    called++;
    const data = JSON.parse(route.request().postDataJSON().messages[1].content);
    const comments = data.entries.map(
      (e: { entry: number; points: string[] }) => ({
        entry: e.entry,
        quote: e.entry ? e.points[0].slice(0, 10) : "编造的内容",
        state: "pass",
        note: "示例评语",
      }),
    );
    await route.fulfill({
      json: {
        choices: [{ message: { content: JSON.stringify({ comments }) } }],
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "简历评测" }).click();
  const dialog = page.locator(".oe-dialog");
  await dialog.getByLabel("评测设置").click();
  await dialog.getByLabel("评测方式").selectOption("text");
  await dialog.getByLabel("接口地址").fill("https://judge.invalid/v1");
  expect(called).toBe(0);
  await dialog.getByText("完成", { exact: true }).click();
  await dialog.locator(".oe-main").click();
  await expect(dialog.getByText(/已回查 2 \/ 3/)).toBeVisible();
  expect(called).toBe(1);
});

test("image consent sends isolated inputs and verifies qualitative judgements", async ({
  page,
}) => {
  const kinds: string[] = [];
  const prompts: string[] = [];
  await page.route("https://api.openai.com/**", async (route) => {
    expect(route.request().headers().authorization).toBe(
      "Bearer fake-test-key",
    );
    const content = route.request().postDataJSON().messages[1].content;
    prompts.push(route.request().postDataJSON().messages[0].content);
    const visual = Array.isArray(content);
    expect(JSON.parse(visual?content[0].text:content).roles[0]).toBe("Agent 开发");
    kinds.push(
      visual ? "image" : JSON.parse(content).synthesis ? "summary" : "text",
    );
    if (visual) expect(content[0].text).not.toContain("hello@example.com");
    if (visual)
      expect(content[1].image_url.url).toMatch(/^data:image\/png;base64,/);
    else expect(content).not.toContain("data:image");
    const sources = visual
      ? JSON.parse(content[0].text).pages.map(
          (p: { lines: { text: string }[] }) => p.lines.map((l) => l.text),
        )
      : JSON.parse(content).entries.map((e: { points: string[] }) => e.points);
    const reviews = sources.map((lines: string[], index: number) => ({
      index,
      quote: lines
        .find((l) => l.length > 4 && !l.includes("[隐藏]"))
        ?.slice(0, 8),
      state: "partial",
      note: visual ? "视觉回查" : "内容回查",
    }));
    await route.fulfill({
      json: {
        choices: [{ message: { content: JSON.stringify({ reviews }) } }],
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "简历评测" }).click();
  const d = page.locator(".oe-dialog");
  await d.getByText("mean", { exact: true }).click();
  await expect(d.locator("input[type=password]:visible")).toHaveCount(1);
  await expect(d.locator("input[type=checkbox]:visible")).toHaveCount(0);
  await expect(d.locator(".oe-main")).toBeDisabled();
  await d.getByLabel("多模态 API Key").fill("fake-test-key");
  await d.getByRole("button", { name: "Agent 开发设为主方向" }).click();
  await expect(
    d.getByRole("button", { name: "Agent 开发设为主方向" }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(kinds).toHaveLength(0);
  await d.locator(".oe-main").click();
  await expect(d.getByText(/已核对 16/)).toBeVisible();
  expect(prompts.filter(p=>p.includes("mean 模式"))).toHaveLength(1);
  expect(prompts.filter(p=>p.includes("经典模式"))).toHaveLength(prompts.length-1);
  expect(kinds.sort()).toEqual([
    "image",
    "summary",
    "text",
    "text",
    "text",
    "text",
    "text",
  ]);
  const [tab] = await Promise.all([
    page.waitForEvent("popup"),
    d.locator(".oe-main").click(),
  ]);
  await expect(tab.locator("#save")).toBeVisible();
  await expect(tab.locator(".marginCard", { hasText: "视觉回查" })).toHaveCount(
    1,
  );
});

test("separate destinations, isolated JD, retry and reuse without secrets in exports", async ({
  page,
}) => {
  const calls: string[] = [];
  let fail = true;
  await page.route(/^https:\/\/(text|vision)\.invalid\//, async (route) => {
    const req = route.request(),
      { model, messages } = req.postDataJSON();
    const payload = messages[1].content;
    const image = Array.isArray(payload);
    const json = JSON.parse(image ? payload[0].text : payload);
    const kind = image
      ? "vision"
      : json.synthesis
        ? "summary"
        : json.jd
          ? "jd"
          : "text";
    calls.push(kind);
    expect(req.url()).toContain((image ? "vision" : "text") + ".invalid");
    expect(req.headers().authorization).toBe(
      "Bearer " + (image ? "secret-v" : "secret-t"),
    );
    expect(model).toBe(image ? "vision-only" : "text-only");
    if (kind === "jd") expect(Object.keys(json)).toEqual(["jd"]);
    if(kind==="summary"){expect(json.candidateContext).not.toHaveProperty("level");expect(json.dimensionsToReview.every((d:any)=>!Object.hasOwn(d,"score"))).toBe(true);}
    if (image && fail) {
      fail = false;
      await route.fulfill({ status: 429, body: "limit" });
      return;
    }
    const answer =
      kind === "summary"
        ? {
            headline: "你是有后端工程实践经验的实习候选人",
            strength: "测试岗位分析",
            improvement: "补充验证方法",
            impression: "测试第一印象",
            dimensions: [
              {
                kind: "工作实践",
                headline: "跨端同步有真实的使用场景",
                assessment:
                  "素材库跨端同步说明你能从用户看到的异常出发，找到不同终端之间的数据差异。",
                recommendation: "保留重连后的验证过程。",
                evidenceIds: ["0.0"],
              },
            ],
            edits:[{entry:0,point:0,action:"保留主要职责，将实现细节留给面试。"}],
            interviews: [
              {
                entry: 0,
                quote: json.entries[0].points
                  .find((v: string) => v.length > 10 && !v.includes("[隐藏]"))
                  .slice(0, 10),
                why: "测试原因",
                questions: ["为什么这样选择？", "怎么验证？"],
              },
            ],
          }
        : kind === "jd"
          ? { requirements: [{ label: "Redis", bonus: false }] }
          : {
              overview: {
                title: "测试综合判断",
                body: "测试岗位分析",
                sources: [0],
              },
              reviews: (image ? json.pages : json.entries).map(
                (p: any, index: number) => ({
                  index,
                  state: "pass",
                  assessment: image
                    ? "你的标题和正文之间有清楚的层次。"
                    : undefined,
                  note: "依据可回查",
                  quote: (image ? p.lines.map((l: any) => l.text) : p.points)
                    .find((v: string) => v.length > 6 && !v.includes("[隐藏]"))
                    .slice(0, 6),
                }),
              ),
            };
    await route.fulfill({
      json: {
        usage: { total_tokens: 100 },
        choices: [{ message: { content: JSON.stringify(answer) } }],
      },
    });
  });
  const enter = async () => {
    await page.getByRole("button", { name: "简历评测" }).click();
    const d = page.locator(".oe-dialog");
    return d;
  };
  await page.goto("/");
  await page.getByRole("button", { name: "简历评测" }).waitFor();
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  const d = await enter();
  await d.locator("textarea").fill("掌握 Redis");
  await d.getByLabel("评测设置").click();
  await d
    .getByLabel("接口地址", { exact: true })
    .fill("https://text.invalid/v1");
  await d.getByLabel("多模态模型", { exact: true }).fill("text-only");
  await d.getByLabel("多模态 API Key").fill("secret-t");
  await d.getByLabel("单独配置视觉模型").check();
  await d.getByLabel("视觉接口地址").fill("https://vision.invalid/v1");
  await d.getByLabel("视觉模型", { exact: true }).fill("vision-only");
  await d.getByLabel("视觉密钥").fill("secret-v");
  await d.getByText("完成", { exact: true }).click();
  await d.locator(".oe-main").click();
  await expect(d.getByText("仅重试未完成任务")).toBeVisible();
  expect(calls).toHaveLength(8);
  await d.getByText("仅重试未完成任务").click();
  await expect(d.getByText(/已核对 16/)).toBeVisible();
  expect(calls).toHaveLength(10);
  const [tab] = await Promise.all([
    page.waitForEvent("popup"),
    d.locator(".oe-main").click(),
  ]);
  await expect(tab.locator(".standing")).toHaveText(/^预估(前|第|低于)/);
  await expect(tab.locator(".brief")).not.toContainText("非真实排名");
  await expect(tab.locator(".brief h2")).toHaveText(/^你是一个.{3,8}的「实践派」候选人$/);
  await expect(tab.locator(".coverAdvice")).toHaveCount(0);
  await expect(tab.locator(".brief p").first()).toHaveText("测试岗位分析");
  await tab.locator(".scores button").first().click();
  await expect(tab.locator(".insight")).toContainText(
    "素材库跨端同步说明你能从用户看到的异常出发",
  );
  await expect(
    tab.locator(".summarySources, .tagScore, .tagNotes"),
  ).toHaveCount(0);
  await tab.locator(".scores button").filter({ hasText: "视觉排版" }).click();
  await expect(tab.locator(".insight")).toContainText(
    "你的标题和正文之间有清楚的层次",
  );
  await expect(tab.locator("#interview")).toHaveCount(0);
  await expect(tab.locator("#appendix,.runSummary,footer")).toHaveCount(0);
  expect(await tab.content()).not.toMatch(/secret-[tv]/);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toMatch(
    /secret-[tv]/,
  );
  await tab.close();
  const again = await enter();
  await again.locator(".oe-main").click();
  await expect(again.getByText(/已核对 16/)).toBeVisible();
  expect(calls).toHaveLength(10);
});

test("failed image review falls back to local layout, cancellation preserves the previous attempt", async ({
  page,
}) => {
  let images = 0;
  await page.route("https://stub.invalid/**", async (route) => {
    const content = route.request().postDataJSON().messages[1].content;
    if (Array.isArray(content)) {
      images++;
      if (images === 1) await route.fulfill({ status: 429, body: "limit" });
      return;
    }
    const reviews = JSON.parse(content).entries.map(
      (e: { points: string[] }, index: number) => ({
        index,
        quote: e.points[0].slice(0, 8),
        note: "原文",
        state: "pass",
      }),
    );
    await route.fulfill({
      json: {
        choices: [{ message: { content: JSON.stringify({ reviews }) } }],
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "简历评测" }).click();
  const d = page.locator(".oe-dialog");
  await d.getByLabel("评测设置").click();
  await d
    .getByLabel("接口地址", { exact: true })
    .fill("https://stub.invalid/v1");
  await d.getByText("完成", { exact: true }).click();
  await d.locator(".oe-main").click();
  await d.getByText("仅重试未完成任务").click();
  await expect.poll(() => images).toBe(2);
  await expect(d.getByRole("progressbar")).toBeVisible();
  await expect(d.locator("fieldset,.oe-foot,.oe-jobs")).toHaveCount(0);
  await d.getByText("停止请求").click();
  await expect(d.getByText("仅重试未完成任务")).toBeEnabled();
  const [tab] = await Promise.all([
    page.waitForEvent("popup"),
    d.getByText("查看报告", { exact: true }).click(),
  ]);
  await expect(tab.locator(".scoreGauge .center b")).toHaveText(/\d/);
  await expect(tab.locator(".coverMeta")).toContainText("排版含本地检查");
});
test("migrates old assistant keys to memory and clears them on reload", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(() =>
    localStorage.setItem(
      "diyjobresume.agent.v1",
      JSON.stringify({
        apiKey: "test-key-in-memory",
        model: "example",
        baseUrl: "https://example.invalid/v1",
      }),
    ),
  );
  const open = async () => {
    await page.getByRole("button", { name: "简历评测" }).click();

    return page.getByLabel("多模态 API Key");
  };
  await expect(await open()).toHaveValue("test-key-in-memory");
  expect(
    await page.evaluate(() => localStorage.getItem("diyjobresume.agent.v1")),
  ).not.toContain("test-key-in-memory");
  await page.reload();
  await expect(await open()).toHaveValue("");
});

test("full text analysis sends no screenshot and still synthesizes", async({page})=>{
  let summary=false,images=0;
  await page.route("https://analysis.invalid/**",async route=>{
    const value=route.request().postDataJSON().messages[1].content;
    if(typeof value!=="string"){images++;await route.abort();return;}
    const data=JSON.parse(value);
    if(data.synthesis)summary=true;
    const reviews=data.entries.map((e:{points:string[]},index:number)=>({index,state:"pass",quote:e.points[0].slice(0,8),note:"原文"}));
    await route.fulfill({json:{choices:[{message:{content:JSON.stringify({reviews})}}]}});
  });
  await page.goto("/");
  await page.getByRole("button",{name:"简历评测"}).click();
  const d=page.locator(".oe-dialog");
  await d.getByLabel("评测设置").click();
  await d.getByLabel("评测方式").selectOption("analysis");
  await d.getByLabel("接口地址",{exact:true}).fill("https://analysis.invalid/v1");
  await d.getByText("完成",{exact:true}).click();
  await d.locator(".oe-main").click();
  await expect(d.getByText("报告已就绪")).toBeVisible();
  expect(images).toBe(0);
  expect(summary).toBe(true);
});
