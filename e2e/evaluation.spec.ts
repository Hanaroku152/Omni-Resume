import { isSupportingReview, answerBatch, requestStubReview, reviewAnswer, mockChecks } from "./reviewStub";
import { test, expect } from "@playwright/test";

test("compact review setup keeps the target, service, and consent accessible", async ({ page }) => {
  const calls = await mockChecks(page);
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "简历评测", exact: true });
  await expect(trigger).toBeVisible();
  const scripts = () => page.evaluate(() =>
    performance.getEntriesByType("resource").map(e => new URL(e.name).pathname).join("\n"),
  );
  expect(await scripts()).not.toMatch(/\/assets\/(ReviewPanel|RewriteDialog|output)-/);
  await trigger.click();
  const setup = page.locator(".oe-setup");
  await expect(setup.locator(".oe-head")).toHaveText("简历评测");
  expect(await scripts()).toMatch(/\/assets\/ReviewPanel-/);
  await expect(setup.locator(".oe-role button:first-child")).toHaveText(["Agent 开发","后端","前端","AI Infra","搜广推算法","测开/测试","LLM 算法"]);
  await expect(setup.locator(".oe-keys input")).toHaveCount(1);
  await expect(setup.getByLabel("图文 API Key")).toHaveValue("");
  await expect(setup.getByLabel("视觉 API Key")).toHaveCount(0);
  for (const width of [320, 390, 520, 1366]) {
    await page.setViewportSize({ width, height: 720 });
    const body = setup.locator(".oe-body");
    await expect(setup.getByLabel("求职阶段", { exact: true })).toBeVisible();
    expect(await body.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await expect(setup.locator(".oe-main")).toBeInViewport({ ratio: 1 });
    await expect(setup.locator(".oe-preview-send, .oe-privacy")).toHaveCount(0);
  }
  await setup.locator(".oe-keys").scrollIntoViewIfNeeded();
  await setup.screenshot({path:test.info().outputPath("setup.png")});
  await page.setViewportSize({ width: 360, height: 700 });
  await expect(setup.getByText(/切换本地检查/)).toHaveCount(0);
  await expect(setup.locator(".oe-main")).toHaveText("先来填写 API Key 吧");
  await setup.getByLabel("图文 API Key").fill("text-test");
  await expect(setup.locator(".oe-main")).toHaveText("正在连接…");
  await expect(setup.locator(".oe-main")).toBeDisabled();
  await expect(setup.getByText("同时审阅排版")).toHaveCount(0);
  await expect(setup.getByText("评测设置")).toHaveCount(0);

  await expect(setup.locator(".oe-main")).toHaveText("开始测评吧");
  await expect(setup.locator(".oe-main")).toBeEnabled();
  expect(calls).toEqual(["Bearer text-test"]);
  await expect(setup.locator(".oe-main")).toBeInViewport({ ratio: 1 });
});

test("one mixed report, stubbed dual review, with comparison and source navigation", async ({
  page,
}) => {
  await mockChecks(page);
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "简历评测" });
  await trigger.click();
  const dialog = page.locator(".oe-dialog");
  const stage = dialog.getByLabel("求职阶段", { exact: true });
  await expect(stage.locator("option")).toHaveCount(5);
  const initialStage = await stage.inputValue();
  await stage.selectOption("社招");
  await expect(stage).toHaveValue("社招");
  await stage.selectOption(initialStage);
  await expect(dialog.locator(".oe-stages")).not.toContainText("首次实习");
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
  for (const role of ["后端", "Agent 开发"])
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
  await requestStubReview(page);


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
  await expect(first.locator(".brief p").first()).toContainText("在线服务和流程自动化");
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
  await expect(scene.locator(".center small")).toHaveText("综合评分");
  await expect(scene.locator(".scoreParts")).toContainText("附加分 +");
  await expect(first.locator(".profileTraits .rankEstimate")).toContainText(/预计(?:前|后|超过) [\d.]+%/);
  await expect(scene.locator(".awards button")).toHaveCount(3);
  await expect(scene.locator(".awards")).toContainText("人气开源");
  await scene.locator(".awards button").first().click();
  await expect(first.locator(".honor small")).toContainText("附加分 +");
  await first.locator(".honor").getByText("返回报告").click();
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
  await expect(first.locator(".splitScore")).toHaveCount(0);
  await first.locator(".scores button").nth(axes.indexOf("教育背景")).click();
  const coverScore = await scene.locator(".center b").textContent();
  await slider.press("ArrowRight");
  await expect(first.locator(".timeSummary")).toContainText("当天");
  // Day one prioritizes writing and layout.
  const buttons=first.locator(".scores button");
  await expect(insight.locator("h3")).toContainText(/表达质量|视觉排版/);
  await buttons.nth(axes.indexOf("视觉排版")).click();
  await expect(insight.locator("h3")).toContainText("视觉排版");
  await expect(insight.locator(".nextStep")).toHaveCount(1);
  await expect.poll(async()=>Number(await first.locator(".scores b").nth(axes.indexOf("视觉排版")).textContent())).toBeGreaterThanOrEqual(Number(current[axes.indexOf("视觉排版")]));
  await slider.press("ArrowRight");
  await expect(slider).toHaveValue("2");
  await expect(insight.locator("h3")).toContainText("项目质量");
  await buttons.nth(axes.indexOf("方向匹配度")).click();
  await expect(insight.locator("h3")).toContainText("方向匹配度");
  await first.locator(".scores button").nth(axes.indexOf("项目质量")).click();
  await expect(insight.locator("h3")).toContainText("项目质量");
  await expect(insight.locator(".nextStep")).toContainText("EchoFrame");
  await expect(insight.locator(".nextStep")).toContainText("保留能复测的步骤和结果");
  await first.locator(".timeLabels button").last().click();
  await expect(slider).toHaveValue("3");
  await expect(outline).toBeVisible();
  await expect(insight.locator(".nextStep")).toHaveCount(1);
  await expect(first.locator(".timeSummary")).toContainText("数月");
  await first.locator(".scores button").nth(axes.indexOf("实习与工作")).click();
  await expect.poll(()=>first.locator(".scores b").allTextContents()).not.toEqual(current);
  await expect(insight.locator(".nextStep")).toContainText("实习分保持不变");
  await expect(scene.locator(".center b")).toHaveText(coverScore!);
  await slider.press("Home");
  await expect.poll(()=>first.locator(".scores b").allTextContents()).toEqual(current);
  await expect(outline).toBeHidden();
  await expect(first.locator(".radar radialGradient")).toHaveCount(1);
  await expect(first.locator(".scores .beyond")).toHaveCount(current.filter(value=>Number(value)>100).length);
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
    await expect(insight).not.toContainText(/教育维度最高|满分|参考档位|折算后|递减加分|折算为|计入履历|该项权重|按最高可识别阶段计算/);
    await expect(insight.locator(".scoreReason")).not.toContainText(
      /补充|改写参考|可以先|调大字号|［/,
    );
    await expect(insight.locator(".quickTake")).toHaveCount(1);
    await expect(insight.locator(".quickTake")).toBeVisible();
    if (axes[i] === "视觉排版") await expect(insight.locator(".quickTake")).toContainText("已检查的排版项目没有明显问题");
    if (["项目质量","实习与工作"].includes(axes[i])) {
      await expect(insight.locator(".experienceReview p").first()).toBeVisible();
      await expect(insight.locator("table")).toHaveCount(0);
    }
    if (axes[i] === "表达质量") {
      await expect(insight.locator(".nextStep")).toBeEmpty();
      await expect(insight.locator(".quickTake")).toBeVisible();
      await expect(insight.locator(".quickTake")).not.toHaveText("");
      await expect(insight).not.toContainText(/STAR 原则|五项等级|writing\s*[:：]/);
      await expect(insight.locator(".writingGrid")).toHaveCount(0);
      }
    if (axes[i] === "视觉排版") {
      await expect(insight).toContainText("已检查的排版项目没有明显问题");
      await expect(insight.locator(".currentValue")).toHaveText(/^[0-9]+\s*分$/);
      const passed=insight.locator(".visualRules");
      await expect(passed.locator(".visualVerdict").first()).toBeHidden();
      await expect(insight).not.toContainText(/截图覆盖|未核验|未计分项|组待调整/);
      await passed.locator("summary").click();
      await expect(passed.locator(".visualVerdict").first()).toBeVisible();
      await passed.locator("summary").click();
    }
    if (axes[i] === "教育背景") {
      await expect(insight.locator(".educationFacts")).not.toContainText("名校背景");
      await expect(insight.locator(".educationFacts")).toContainText("软件工程");
      await expect(insight).toContainText("985");
      await expect(insight.locator(".quickTake")).toContainText("院校背景很强");
      await expect(insight).not.toContainText("字节跳动");
    }
    if (axes[i] === "项目质量") {
      const project = insight.locator(".experienceReview").filter({ hasText: "EchoFrame" });
      await expect(project.locator("p")).toContainText("P95 延迟为 69 ms");
      await expect(project).toContainText("人气开源");
    }
    if (axes[i] === "方向匹配度") {
      await expect(insight.locator(".quickTake")).toContainText("主投职位仍有必备项待确认");
      await expect(insight).toContainText("Redis");
      await expect(insight.locator(".fitTitle strong")).toHaveText(["后端开发 ★","Agent 开发"]);
      const scores = await first.evaluate(() => {
        const payload = document.querySelector("script")!.textContent!.split("const report=")[1].split("\n")[0].replace(/;$/,"");
        return JSON.parse(payload).score.directions.map((d:{scores:number[]})=>d.scores) as number[][];
      });
      expect(scores[0][0]).toBeGreaterThan(0);
      expect(scores[0][3]).toBeGreaterThan(0);
      await expect(insight.locator(".fitTitle b")).toHaveText(scores.map(s=>s[0]+"%"));
      await expect(insight.locator(".fitLine").first()).toBeVisible();
      await expect(insight.locator(".jdCheck")).toContainText("必备项中 0 / 1 项有实践依据");
      await expect(insight.locator(".jdCheck")).toContainText("Java 或 Go（必备）");
      await expect(insight.locator(".jdCheck")).toContainText("Redis（优先）有实践");
      await first.locator(".timeLabels button").last().click();
      await expect(insight.locator("h3")).toContainText("实习与工作");
      await buttons.nth(i).click();
      await expect(insight.locator(".nextStep .fitLine")).toHaveCount(2);
      await expect(insight.locator(".nextStep .fitTitle b")).toHaveText(scores.map(s=>s[0]===s[3]?s[0]+"%":s[0]+"% → "+s[3]+"%"));
      // The selected project verification is the only investment in this fixture.
      expect(scores.map(s=>s[3])).toEqual(scores.map(s=>s[0]));
      await expect(insight.locator(".nextStep")).not.toContainText("固定输入");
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
  await expect(first.locator('.gradeLine b[data-gain^="+"]').first()).toBeVisible();
  await expect(first.locator(".scores button").first()).toHaveAttribute("aria-pressed","true");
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
  const pane=first.locator(".marginNotes");
  await expect(pane.locator(".proofTabs button")).toHaveCount(5);
  const tasks = pane.locator('.marginCard:not([data-level="4"])');
  await expect(pane.locator(".proofProgress")).toHaveText("已处理 0 / " + await tasks.count());
  await expect(pane.locator(".marginCard").filter({hasText:"Java 或 Go · 岗位要求"})).toHaveCount(0);
  const orderBy=first.getByLabel("排序",{exact:true});
  await orderBy.selectOption({label:"按重要程度"});
  await pane.locator(".proofTabs button").last().click();
  await expect(pane.locator('.marginCard:visible:not([data-level="4"])')).toHaveCount(0);
  await expect(pane.getByRole("button",{name:"忽略",exact:true})).toBeHidden();
  await expect(pane.locator(".editOrigin")).toBeHidden();
  await pane.locator(".proofTabs button").first().click();
  await orderBy.selectOption({index:0});
  await pane.locator(".marginCard").first().click();
  await pane.getByRole("button",{name:"忽略",exact:true}).click();
  await expect(pane.locator('[data-status="已忽略"]')).toHaveCount(1);
  await pane.getByLabel("状态",{exact:true}).selectOption({label:"已忽略"});
  await pane.getByText("撤销忽略").click();
  await expect(pane.locator(".marginCard:visible")).toHaveCount(0);
  await pane.getByLabel("状态",{exact:true}).selectOption({index:0});
  await first.locator(".proofGrid").focus();
  await first.keyboard.press("ArrowDown");
  await expect(pane.locator(".marginCard.chosen b")).toContainText("02");
  await first.keyboard.press("ArrowUp");
  await expect(pane.locator(".marginCard.chosen b")).toContainText("01");
  const dims = first.getByLabel("维度", { exact: true });
  await dims.selectOption({ value: "成果说服力" });
  await expect(
    first.locator(".marginCard:visible").first().locator("b"),
  ).toContainText("成果说服力");
  await expect(
    first.locator('.marginCard:visible:not([data-dimension="成果说服力"])'),
  ).toHaveCount(0);
  await dims.selectOption({ index: 0 });
  const resultCard = pane.locator('.marginCard[data-dimension="成果说服力"]').first();
  const resultName = await resultCard.getAttribute("aria-label");
  expect(resultName).toBeTruthy();
  const pin = first.locator('.pin[aria-label*='+JSON.stringify(resultName)+']').first();
  await pin.locator("b").click();
  await expect(first.locator(".marginCard.chosen b")).toContainText(
    "成果说服力",
  );
  await first.locator('.pin[aria-label*="核对示例联系方式"]').first().click();
  const refs = first.locator(".marginCard.chosen .refChip");
  await expect(refs).toHaveCount(2);
  await refs.last().click();
  await expect(first.locator(".ink.chosen.text")).toHaveCount(2);
  await expect(first.locator(".ink.current")).toHaveAttribute("data-ref", "1");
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
  // Keep tracking the same editable task even when this dimension only has highlights.
  const issue = pane.locator('.marginCard:is([data-level="2"],[data-level="3"]):not(:has(.refChip))').first();
  const resultTitle = await issue.getAttribute("aria-label", {timeout: 5000});
  expect(resultTitle).toBeTruthy();
  const number = parseInt(await issue.locator("b").first().innerText(), 10);
  await first.locator('.pin[aria-label^="批注 '+number+' "]').first().click();
  await expect(pane.locator(".marginCard.chosen")).toHaveAttribute("aria-label", resultTitle!);
  await first.getByRole("button", { name: "标为已核对" }).click();
  await expect(first.locator(".marginCard.reviewed")).toHaveCount(1);
  const filter = first.getByLabel("状态", { exact: true });
  await filter.selectOption({ label: "已核对" });
  await expect(first.locator(".marginCard:visible")).toHaveCount(1);
  await filter.selectOption({ index: 0 });
  await first.locator(".marginCard").first().click();
  await expect(first.locator(".pin.chosen b")).toHaveText("1");

  await expect(first.locator("#assessment .roleReading summary strong")).toHaveText([
    "后端开发",
    "Agent 开发",
  ]);
  await expect(first.locator(".interviewPrep, .jobMatrix").filter({hasText:/面试追问|同一段经历，投不同方向/})).toHaveCount(0);
  const jd = first.locator(".jobMatrix").filter({hasText:"岗位要求逐项核对"});
  await expect(jd.locator("table")).toBeHidden();
  await jd.locator("summary").click();
  await expect(first.locator('.comparison table[aria-label="岗位要求逐项核对"]')).toBeVisible();
  await expect(first.locator("#assessment .roleReading details[open]")).toHaveCount(2);
  await expect(first.locator(".roleReading")).not.toContainText("方向分");
  await expect(
    first.locator("#assessment button"),
  ).toHaveCount(0);
  await expect(
    first.locator(
      ".methodBranch,.methodTree,.gradeHelp,.scoreEvidence,.diagnostics",
    ),
  ).toHaveCount(0);
  await expect(first.locator('.comparison table[aria-label="岗位要求逐项核对"]')).toContainText("Redis");
  await expect(first.locator("#manuscript")).not.toContainText(
    "截图含原始个人信息",
  );
  await first.locator(".editOrigin").click();
  const card = page.locator(".review-card");
  await expect(card).toBeVisible();
  const pencil = card.locator(".review-pencil");
  await expect(pencil).toHaveCSS("animation-name", "review-write");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(pencil).toHaveCSS("animation-name", "none");
  await expect(card.locator("[data-active] .review-symbol svg")).toHaveCSS("animation-name", "none");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const processed = card.locator(".review-filters button").nth(1);
  await expect(processed).toContainText("已处理 1");
  await processed.click();
  await expect(card.locator("[data-active]")).toContainText(resultTitle!);
  await card.getByRole("button", { name: "恢复待处理" }).click();
  await expect(first.locator(".marginCard.reviewed")).toHaveCount(0);
  await card.getByRole("button", { name: "标为已核对" }).click();
  await expect(first.locator(".marginCard.reviewed")).toHaveCount(1);
  await card.getByRole("button", { name: "忽略", exact: true }).click();
  await expect(first.locator('.marginCard[data-status="已忽略"]')).toHaveCount(1);
  await processed.click();
  await card.locator(".review-row").filter({ hasText: "已忽略" }).click();
  await card.getByRole("button", { name: "恢复待处理" }).click();
  await expect(first.locator('.marginCard[data-status="已忽略"]')).toHaveCount(0);
  const reportTitle = await first.locator(".marginCard.chosen").getAttribute("aria-label");
  await first.locator(".editOrigin").click();
  await expect(card.locator(".review-filters button").first()).toHaveAttribute("aria-pressed", "true");
  const selectedTitle = card.locator("[data-active] .review-row strong");
  await expect(selectedTitle).toHaveText(reportTitle ?? "");
  const title = await selectedTitle.innerText();
  const toggle = page.locator(".review-marks > button");
  await expect(toggle).toHaveAttribute("aria-pressed","true");
  await toggle.click();
  await expect(card).toHaveCount(0);
  await toggle.click();
  await expect(selectedTitle).toHaveText(title);
  await expect(page.getByLabel("修改稿")).toHaveCount(0);
  await expect(page.locator("[data-review-current]").first()).toBeAttached();
  await card.getByRole("button",{name:/编辑原文|预览改写/}).click();
  await expect(page.getByLabel("修改稿")).toBeVisible();
  await page.getByLabel("修改稿").fill("修改前先核对分页。".repeat(36));
  await page.getByText("查看试排数据").click();
  await expect(page.getByText(/按当前版式试排/)).toBeVisible();
  await page.locator("dialog[open]").getByRole("button", { name: "定位原文", exact: true }).click();
  await first.close();
  const preview = page.waitForEvent("popup");
  await page.getByRole("button",{name:"查看报告",exact:true}).click();
  const reopened = await preview;
  await expect(reopened.locator("#manuscript")).toBeAttached();
  await expect(reopened.locator(".marginCard.reviewed")).toHaveCount(1);
  await reopened.locator(".editOrigin").click();
  await expect(reopened.locator(".editOrigin")).toContainText("已定位");
  await card.getByRole("button",{name:/编辑原文|预览改写/}).click();
  await page.getByLabel("修改稿").fill("修改后的原文");
  await page.getByText("确认应用",{exact:true}).click();
  await expect(reopened.locator('.marginCard[data-status="原文已修改"]').first()).toBeAttached();
  await reopened.locator(".editOrigin").click();
  await expect(reopened.locator(".editOrigin")).toContainText("此处已修改");
  await expect(card).toContainText("批注对应的是原稿");
  await expect(card.locator(".review-filters")).toContainText("待复评");
  await expect(reopened.locator(".proofProgress")).toContainText("待复评");
  await expect(page.locator(".review-trigger")).toHaveAttribute("title","上次报告");
  await expect(card.locator(".review-revise")).toHaveCount(0);
  await page.locator(".review-marks > button").click();
  await page.keyboard.press("Control+z");
  await expect(reopened.locator('.marginCard[data-status="原文已修改"]')).toHaveCount(0);
  await reopened.close();
  const marks = page.locator(".review-marks > button");
  const desktop = page.viewportSize()!;
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(marks).toBeInViewport({ ratio: 1 });
    await expect(page.locator(".zoom-control .zoom-value").first()).toBeInViewport({ ratio: 1 });
    await marks.click();
    await expect(card).toBeInViewport({ ratio: 0.99 });
    const previewBounds = await page.locator(".review-stage .paper-workspace").boundingBox();
    expect((await card.boundingBox())!.y).toBeGreaterThanOrEqual(previewBounds!.y + previewBounds!.height - 1);
    await marks.click();
  }
  await page.setViewportSize(desktop);
  await marks.click();
  await expect(page.locator(".review-card")).toBeVisible();
  await expect(page.locator(".paper-workspace [data-review-mark]").first()).toBeAttached();
  await marks.click();
  await expect(page.locator("[data-review-mark]")).toHaveCount(0);
  await page.locator(".review-repeat").click();
  const second = await open();
  await expect(second.locator(".marginCard").first()).toContainText("原文仍在");
  await expect(second.locator(".change")).toHaveCount(0);
});
test("both keys are required, including after changing provider", async ({page})=>{
  await mockChecks(page);
  await page.goto("/");
  await page.getByRole("button",{name:"简历评测"}).click();
  const d=page.locator(".oe-dialog");
  await expect(d.getByText(/请填写文字 API Key|仅本页有效|图文审阅/)).toHaveCount(0);
  await d.getByLabel("管理模型服务").click();
  await d.getByLabel("单独配置视觉模型").check();
  await d.getByText("完成",{exact:true}).click();
  await d.getByLabel("视觉 API Key").fill("image");
  await expect(d.locator(".oe-main")).toBeDisabled();
  await d.getByLabel("文本 API Key").fill("text");
  await expect(d.locator(".oe-main")).toBeEnabled();
  await d.getByLabel("管理模型服务").click();
  await expect(d.getByLabel("评测方式")).toHaveCount(0);
  await d.getByLabel("接口地址",{exact:true}).fill("https://review.invalid/v1");
  await expect(d.getByLabel("文本 API Key")).toHaveValue("");
  await expect(d.getByLabel("文本 API Key")).toHaveValue("");
  await d.getByText("完成",{exact:true}).click();
  await expect(d.locator(".oe-main")).toBeDisabled();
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
    if(typeof content==="string" && isSupportingReview(JSON.parse(content)))return reviewAnswer(route);
    prompts.push(route.request().postDataJSON().messages[0].content);
    const visual = Array.isArray(content);
    if(!visual && JSON.parse(content).batchReview)return answerBatch(route,JSON.parse(content));
    if (visual) expect(JSON.parse(content[0].text)).not.toHaveProperty("roles");
    else expect(JSON.parse(content).roles[0]).toBe("Agent 开发");
    if(!visual && JSON.parse(content).pointReview) return answerPoint(route, JSON.parse(content));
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
  await mockChecks(page);
  await page.goto("/");
  await page.getByRole("button", { name: "简历评测" }).click();
  const d = page.locator(".oe-dialog");
  await d.getByText("mean", { exact: true }).click();
  await d.getByLabel("管理模型服务").click();
  await d.getByLabel("单独配置视觉模型").check();
  await d.getByLabel("视觉接口地址").fill("https://api.openai.com/v1");
  await d.getByLabel("接口地址",{exact:true}).fill("https://api.openai.com/v1");
  await d.getByLabel("文本模型",{exact:true}).fill("gpt-4o-mini");
  await d.getByText("完成",{exact:true}).click();


  await d.getByLabel("管理模型服务").click();
  await d.locator(".oe-privacy > summary").click();
  await expect(d.locator(".oe-privacy")).toHaveAttribute("open","");
  await expect(d.locator(".oe-privacy")).toContainText("可能计费");
  await d.getByText("完成",{exact:true}).click();
  await expect(d.locator("input[type=password]:visible")).toHaveCount(2);
  await expect(d.locator("input[type=checkbox]:visible")).toHaveCount(1);
  await expect(d.locator(".oe-main")).toBeDisabled();
  await d.getByLabel("文本 API Key").fill("fake-test-key");
  await d.getByLabel("视觉 API Key").fill("fake-test-key");
  await expect(d.locator(".oe-disclosure")).toHaveText("历次报告含原稿截图，保存在此浏览器，可随简历删除。");
  await d.getByRole("button", { name: "Agent 开发设为主方向" }).click();
  await expect(
    d.getByRole("button", { name: "Agent 开发设为主方向" }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(kinds).toHaveLength(0);
  await d.locator(".oe-main").click();
  await expect(d.getByText(/已核对 \d+/)).toBeVisible();
  expect(prompts.filter(p=>p.includes("mean 模式"))).toHaveLength(1);
  expect(prompts.filter(p=>p.includes("经典模式"))).toHaveLength(prompts.length-1);
  expect(kinds.sort()).toEqual([
    "image",
    "summary",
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
  let segmentCalls=0;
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
    expect(req.url()).toContain((image ? "vision" : "text") + ".invalid");
    expect(req.headers().authorization).toBe(
      "Bearer " + (image ? "secret-v" : "secret-t"),
    );
    expect(model).toBe(image ? "vision-only" : "text-only");
    if(isSupportingReview(json))return reviewAnswer(route);
    if(json.batchReview){segmentCalls+=json.entries.length;return answerBatch(route,json);}
    if(json.pointReview){segmentCalls++;return answerPoint(route,json);}
    calls.push(kind);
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
            strength: "你在任务编排中让模型描述意图，把校验和执行交给程序，职责划分很清楚。",
            strengthRefs:["0.0"],improvementRefs:["0.0"],
            improvement: "任务编排提到缩短任务耗时，建议写清解耦前后两次计时的起点和终点。",
            impression: "测试第一印象",
            findings:[{
              dimension:"前后一致性",title:"对照两处描述",body:"核对两处描述是否对应同一任务。",
              refs:[0,1].map(point=>({entry:0,point,quote:json.entries[0].points[point].slice(0,10)}))
            }],
            dimensions: [
              {
                kind: "工作实践",
                headline: "任务编排有明确的职责划分",
                assessment:
                  "任务编排说明你能拆分模型和程序的职责，让程序负责校验和执行。",
                recommendation: "如果留有记录，可说明解耦前后如何计时。",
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
              absent:json.roleCriteria?.flatMap(({role,core}:{role:string;core:string[]})=>core.map(name=>({role,name}))),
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
  await mockChecks(page);
  await page.goto("/");
  await page.getByRole("button", { name: "简历评测" }).waitFor();
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  const d = await enter();
  await d.locator("textarea").fill("掌握 Redis");
  await d.getByLabel("管理模型服务").click();
  await d.getByLabel("单独配置视觉模型").check();
  await d
    .getByLabel("接口地址", { exact: true })
    .fill("https://text.invalid/v1");
  await d.getByLabel("文本模型", { exact: true }).fill("text-only");
  await d.getByLabel("文本 API Key").fill("secret-t");

  await d.getByLabel("视觉接口地址").fill("https://vision.invalid/v1");
  await d.getByLabel("视觉模型", { exact: true }).fill("vision-only");
  await d.getByLabel("视觉 API Key").fill("secret-v");
  await d.getByText("完成", { exact: true }).click();
  await d.locator(".oe-main").click();
  await expect(d.getByText("重试视觉审阅")).toBeVisible();
  expect(segmentCalls).toBe(5);
  expect([...calls].sort()).toEqual(["jd", "summary", "text", "vision"]);
  const beforeRetry = [...calls];
  await d.getByText("重试视觉审阅").click();
  await expect(d.getByText(/已核对 \d+/)).toBeVisible();
  expect(segmentCalls).toBe(5);
  expect(calls).toEqual([...beforeRetry, "vision"]);
  const [tab] = await Promise.all([
    page.waitForEvent("popup"),
    d.locator(".oe-main").click(),
  ]);
  await expect(tab.locator(".brief")).not.toContainText(/(?:预估|约)前\s*[\d.]+%|百分位/);
  await expect(tab.locator(".brief")).not.toContainText("非真实排名");
  await expect(tab.locator(".brief h2")).toHaveText(/^你是一个.{3,8}的「实践派」候选人$/);
  await expect(tab.locator(".coverAdvice")).toHaveCount(0);
  await expect(tab.locator(".brief p").first()).toHaveText("你在任务编排中让模型描述意图，把校验和执行交给程序，职责划分很清楚。");
  await expect(tab.locator(".brief p[data-summary=ai]")).toContainText(["任务编排","两次计时的起点和终点"]);
  await expect(tab.locator(".marginCard",{hasText:"对照两处描述"}).locator(".refChip")).toHaveCount(2);
  await expect(tab.locator('.pin[aria-label*="对照两处描述"]')).toHaveCount(2);
  await tab.locator(".scores button").first().click();
  await expect(tab.locator(".insight")).toContainText(
    "直接对应后端开发方向",
  );
  await expect(
    tab.locator(".summarySources, .tagScore, .tagNotes"),
  ).toHaveCount(0);
  await tab.locator(".scores button").filter({ hasText: "视觉排版" }).click();
  await expect(tab.getByLabel("排版检测明细")).toContainText("字体与字号");
  await expect(tab.getByLabel("排版检测明细")).toContainText("信息密度与留白");
  await expect(tab.locator("#interview")).toHaveCount(0);
  await expect(tab.locator("#appendix,.runSummary,footer")).toHaveCount(0);
  expect(await tab.content()).not.toMatch(/secret-[tv]/);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toMatch(
    /secret-[tv]/,
  );
  await tab.close();
  const again = await enter();
  await again.locator(".oe-main").click();
  await expect(again.getByText(/已核对 \d+/)).toBeVisible();
  expect(segmentCalls).toBe(5);
  // The original synthesis lacked visual evidence. Only the summary needs refreshing.
  expect(calls).toEqual([...beforeRetry, "vision", "summary"]);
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
    if(isSupportingReview(JSON.parse(content)))return reviewAnswer(route);
    if(JSON.parse(content).batchReview)return answerBatch(route,JSON.parse(content));
    if(JSON.parse(content).pointReview)return answerPoint(route, JSON.parse(content));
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
  await mockChecks(page);
  await page.goto("/");
  await page.getByRole("button", { name: "简历评测" }).click();
  const d = page.locator(".oe-dialog");
  await d.getByLabel("管理模型服务").click();
  await d.getByLabel("单独配置视觉模型").check();
  await d
    .getByLabel("接口地址", { exact: true })
    .fill("https://stub.invalid/v1");
  await d.getByLabel("视觉接口地址").fill("https://stub.invalid/v1");
  await d.getByLabel("视觉 API Key").fill("stub-vision");
  await d.getByLabel("文本 API Key").fill("stub");
  await d.getByText("完成", { exact: true }).click();
  await d.locator(".oe-main").click();
  await d.getByText("重试视觉审阅").click();
  await expect.poll(() => images).toBe(2);
  await expect(d.getByRole("progressbar")).toBeVisible();
  await expect(d.locator(".oe-meter")).toHaveText("");
  await expect.poll(() => d.evaluate(el => {
    const center = (s:string) => {
      const box = el.querySelector(s)!.getBoundingClientRect();
      return box.left + box.width / 2;
    };
    return Math.abs(center(".oe-rail") - center("#oe-heading"));
  })).toBeLessThan(1);
  await d.getByText("后台运行").click();
  await expect(d).toBeHidden();
  const busyButton = page.locator(".review-trigger");
  await expect(busyButton).toHaveAttribute("aria-busy", "true");
  await expect(busyButton).toHaveCSS("background-color", "rgb(255, 245, 217)");
  await expect(busyButton.locator(".review-glass")).toHaveCSS("animation-name", "review-simmer");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(busyButton.locator(".review-glass")).toHaveCSS("animation-name", "none");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.locator(".review-trigger").click();
  await expect(d.getByRole("progressbar")).toBeVisible();
  await expect(d.locator("fieldset,.oe-foot,.oe-jobs")).toHaveCount(0);
  await d.getByText("停止请求").click();
  await expect(busyButton).toHaveAttribute("aria-busy", "false");
  await expect(d.getByText("重试视觉审阅")).toBeEnabled();
  await expect(d.getByText(/已使用本地排版检查/)).toBeVisible();
  const [tab] = await Promise.all([
    page.waitForEvent("popup"),
    d.getByText("查看报告", { exact: true }).click(),
  ]);
  await expect(tab.locator(".scoreGauge .center b")).toHaveText(/\d/);
  await expect(tab.locator(".scores button").filter({hasText:"视觉排版"})).toBeVisible();
});
test("migrates old assistant keys to memory and clears them on reload", async ({
  page,
}) => {
  await mockChecks(page);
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

    return page.getByLabel("图文 API Key");
  };
  await expect(await open()).toHaveValue("");
  expect(
    await page.evaluate(() => localStorage.getItem("diyjobresume.agent.v1")),
  ).not.toContain("test-key-in-memory");
  await page.reload();
  await expect(await open()).toHaveValue("");
});

for(const skip of [false,true]) test(skip?"综合解读期间可跳过等待并保留逐段批注":"image review synthesizes with separate credentials", async({page})=>{
  let summary=false,images=0;
  let finish!: () => void;
  const pending = new Promise<void>(resolve => { finish = resolve; });
  await page.route("https://analysis.invalid/**",async route=>{
    const value=route.request().postDataJSON().messages[1].content;
    if(typeof value!=="string"){images++;return reviewAnswer(route);}
    const data=JSON.parse(value);
    if(isSupportingReview(data))return reviewAnswer(route);
    if(data.batchReview)return answerBatch(route,data,true);
    if(data.pointReview){
      const points:string[]=data.entries[0].points;
      const point=points.findIndex(p=>p.includes("规则校验和模型评审"));
      if(point<0)return answerPoint(route,data);
      const findings=[{dimension:"技术合理性",impact:"core",title:"说明评审分歧的处理方式",body:"规则校验和模型评审得出不同结论时，如何处理？举一个核验步骤。",refs:[{entry:0,point,quote:"规则校验和模型评审"}]}];
      return route.fulfill({json:{choices:[{message:{content:JSON.stringify({checked:points.map((_,i)=>i),findings})}}]}});
    }
    if(data.synthesis){
      summary=true;
      expect(data.pointReviews).toContainEqual(expect.objectContaining({
        title:"说明评审分歧的处理方式",refs:expect.arrayContaining([expect.stringMatching(/^\d+\.\d+$/)]),
      }));
      await pending;
    }
    const reviews=data.entries.map((e:{points:string[]},index:number)=>({index,state:"pass",quote:e.points[0].slice(0,8),note:"原文"}));
    await route.fulfill({json:{choices:[{message:{content:JSON.stringify({reviews})}}]}});
  });
  await mockChecks(page);
  await page.goto("/");
  await page.getByRole("button",{name:"简历评测"}).click();
  const d=page.locator(".oe-dialog");
  await d.getByLabel("管理模型服务").click();
  await d.getByLabel("单独配置视觉模型").check();
  await d.getByLabel("视觉接口地址").fill("https://analysis.invalid/v1");
  await d.getByLabel("视觉 API Key").fill("stub-vision");
  await d.getByLabel("接口地址",{exact:true}).fill("https://analysis.invalid/v1");
  await d.getByLabel("文本 API Key").fill("stub");
  await d.getByText("完成",{exact:true}).click();
  await d.locator(".oe-main").click();
  if(skip){
    await expect.poll(()=>summary).toBe(true);
    await expect(d.locator(".oe-sheet")).toHaveAttribute("data-step","summary");
    await expect(d.locator("#oe-heading")).toHaveText("把几段经历放在一起看看");
    await d.screenshot({path:test.info().outputPath("summary.png")});
    await d.getByText("跳过综合解读").click();
    await expect(d.getByText(/综合解读由本地生成/)).toBeVisible();
    finish();
  }else{
  await d.getByText("后台运行").click();
  const trigger = page.locator(".review-trigger");
  await page.setViewportSize({width:1100,height:800});
  await expect(trigger.locator("svg")).toBeVisible();
  await expect(trigger).toHaveAttribute("aria-busy","true");
  finish();
  await expect(trigger.locator(".review-sparkles")).toHaveCount(1);
  await expect(page.locator(".sh-trigger")).toBeVisible();
  await expect(trigger).toHaveAttribute("title","查看报告");
  await page.setViewportSize({width:1800,height:1200});
  await trigger.click();
  }
  await expect(d.getByText("看完啦，聊聊你的简历")).toBeVisible();
  expect(images).toBe(1);
  expect(summary).toBe(true);
  if (!skip) {
    await page.keyboard.press("Escape");
    await expect(page.locator(".review-trigger")).toHaveAttribute("title","查看报告");
    await page.reload();
    await expect(page.locator(".review-trigger")).toHaveAttribute("title",/^(查看|上次)报告$/);
  }
  const [report]=await Promise.all([page.waitForEvent("popup"),(skip ? d.locator(".oe-main") : page.locator(".review-trigger")).click()]);
  expect(images).toBe(1);
  await expect(report.locator(".marginCard",{hasText:"说明评审分歧的处理方式"})).toHaveCount(1);
  await expect(report.locator("body")).not.toContainText("独立产品 0 /");
  await expect(report.locator(".bonusSummary")).toContainText("顶级名企附加分 +2 分");
  await expect(report.locator(".awards")).toContainText("顶级名企");
});

test("段落批注合并、加粗预览、待填保护和试排应用",async({page})=>{
  await mockChecks(page);
  await page.goto("/");
  await page.getByRole("tab",{name:"Markdown",exact:true}).click();
  await page.locator(".markdown-editor").fill("# 林同学\n电话：已隐藏 | 邮箱：demo@resume.test | 后端开发\n## 教育背景\n### 示例大学 | 软件工程 · 本科 | 2023.09 — 2027.06\n## 实习经历\n### 松林科技 | 后端实习生 | 2026.03 — 2026.07\n- **批量查询优化：** 对订单列表逐条查询的问题，合并商品与库存请求。相同请求集下，平均耗时从 100ms 降至 80ms，降低 50%。\n- **缓存更新：** 为解决商品详情页缓存更新不及时的问题，使用 **MySQL 变更日志** 捕获商品价格变化，由 **异步消费任务** 更新 Redis。对重复投递的消息按 **商品编号与版本号** 做幂等校验，**过期事件不再覆盖新价格**。在测试环境用 **同一商品连续调价** 的记录模拟消息重试与乱序到达，比较 **缓存与数据库中的最终价格**，**通过 24 组回归用例**。\n### 海湾软件 | 后端实习生 | 2026.06 — 2026.09\n- **文件预览：** 针对弱网下预览卡顿的问题，上传时生成缩略图。同一相册首屏图片传输量由 8.6 MB 降至 1.9 MB。\n- **导出任务：** 为异步导出增加失败重试，使用 Mysql 记录每个文件的处理状态。重复点击导出时复用已生成文件，任务失败率降低 63%。\n## 项目经历\n### 课程资料检索工具 | 个人项目\n- **检索与评测：** 整理 120 道课后题并逐题标注参考段落。对纯向量检索未能召回的算法名和课程缩写，引入 BM25 匹配并合并两路排名。在相同题集上，前五条结果命中参考段落的题数从 82 道增至 101 道。\n- **版本管理：** 在该项目中，为解决讲义更新后旧答案引用错位的问题，将引用绑定到文件版本和段落编号。在此过程中，上传新版时复用未变更页面的向量，并重建引用与页面之间的映射。在这一过程中，为避免不同课程之间的同名讲义被覆盖，按课程和学期隔离索引，使用 Mysql 维护文件版本和索引的对应关系，删除资料时保留历史问答中的引用快照，在本项目中，用户从旧答案中仍能打开当时采用的讲义原文，并直接跳转到对应段落查看上下文。");
  await page.locator(".review-trigger").click();
  const d=page.locator(".oe-dialog");
  await requestStubReview(page);


  const [tab]=await Promise.all([page.waitForEvent("popup"),d.locator(".oe-main").click()]);
  const selected=tab.locator(".marginCard.chosen");
  await tab.locator(".marginCard").filter({hasText:"加粗太多"}).click();
  await expect(selected.locator(".proofDraft strong")).toHaveCount(2);
  await tab.locator(".marginCard").filter({hasText:"降低 63%"}).first().click();
  await expect(selected.locator(".proofFill")).toBeVisible();
  await expect(selected.locator(".copyDraft")).toHaveCount(0);
  await tab.locator(".leftProof").filter({hasText:"精简"}).first().click();
  await expect(selected).toContainText("我建议改成");
  await expect(tab.locator(".leftProof").filter({hasText:"精简"}).first()).toHaveAttribute("style",/top: [0-9]/);
  await expect(selected.locator(".proofDraft")).toContainText("MySQL");
  await tab.locator(".editOrigin").click();
  const highlighted = page.locator(".paper-workspace [data-review-current]").first();
  await expect(highlighted).toBeInViewport();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.locator(".review-card")).toBeInViewport();
  await expect(highlighted).toBeInViewport();
  await page.setViewportSize({ width: 1152, height: 840 });
  await expect(highlighted).toBeInViewport();
  await page.setViewportSize({ width: 1640, height: 840 });
  await expect(highlighted).toBeInViewport();
  await page.locator(".review-card").getByText("预览改写").click();
  const rewrite = page.getByRole("dialog", { name: "预览改写" });
  await expect(rewrite.locator(".oe-head p")).not.toContainText("<span");
  await expect(rewrite.locator(".rewrite-copy del").first()).toBeVisible();
  await rewrite.getByText("编辑 Markdown").click();
  const area=page.getByLabel("修改稿");
  const draft=await area.inputValue();
  expect(draft).toContain("**版本管理：**");
  await area.fill(draft+"【待填写】");
  await expect(page.getByText("确认应用",{exact:true})).toBeDisabled();
  await area.fill(draft);
  await rewrite.getByText("查看试排数据").click();
  await expect(page.locator(".trialSample .ink").first()).toBeVisible();
  await expect(page.getByText(/按当前版式试排/)).toContainText("行 →");
  await page.getByText("确认应用",{exact:true}).click();
  await expect(tab.locator(".proofProgress")).toHaveText(/^已处理 0 \/ \d+ · 待复评 1$/);
  await expect(page.locator(".review-filters button").first()).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".review-card [data-active] .review-actions")).toBeVisible();
  await page.keyboard.press("Control+z");
  await expect(tab.locator(".proofProgress")).toHaveText(/^已处理 0 \/ \d+$/);
});

async function answerPoint(route:import("@playwright/test").Route,data:{entries:{points:string[]}[]}){
  expect(data.entries).toHaveLength(1);
  expect(data).not.toHaveProperty("jd");
  const checked=data.entries[0].points.map((_,i)=>i);
  await route.fulfill({json:{choices:[{message:{content:JSON.stringify({checked,findings:[]})}}]}});
}

test("记住双 Key、替换其中一个、取消后仅保留当前页",async({page})=>{
  const calls=await mockChecks(page);
  const d=page.locator(".oe-setup");
  const open=async()=>{
    await page.goto("/");
    await page.getByRole("button",{name:"简历评测",exact:true}).click();
  };
  const text=d.getByLabel("文本 API Key"), image=d.getByLabel("视觉 API Key");
  const keep=d.getByRole("checkbox",{name:/记住我的 Key/});
  const start=d.locator(".oe-main");
  await open();
  await d.getByLabel("管理模型服务").click();
  await d.getByLabel("单独配置视觉模型").check();
  await d.getByText("完成",{exact:true}).click();
  await expect(keep).not.toBeChecked();
  await keep.check();
  await text.fill("test-text-only");
  await image.fill("test-image-only");
  await expect(start).toBeEnabled();
  await expect(text).toHaveAttribute("placeholder","********");
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).not.toContain("test-text-only");
  calls.length=0;
  await open();
  await expect(keep).toBeChecked();
  await expect(start).toBeEnabled();
  expect(calls.sort()).toEqual(["Bearer test-image-only","Bearer test-text-only"]);
  const columns=await d.locator(".oe-key").evaluateAll(nodes=>nodes.map(node=>{
    const field=node.querySelector("input")!.getBoundingClientRect();
    const tick=node.querySelector(".oe-check-state svg")!.getBoundingClientRect();
    return [Math.round(field.width),Math.round(node.getBoundingClientRect().width),
      Math.abs(field.top+field.height/2-tick.top-tick.height/2),field.right-tick.right];
  }));
  expect(columns).toHaveLength(2);
  for(const [width,column,offset,inset] of columns) {
    expect(width).toBe(column);
    expect(offset).toBeLessThan(1);
    expect(inset).toBeGreaterThan(0);
  }
  await d.screenshot({path:test.info().outputPath("remembered.png")});
  await text.focus();
  await expect(text).toHaveValue("");
  await text.blur();
  await expect(text).toHaveAttribute("placeholder","********");
  await text.fill("new-test-text");
  await expect(start).toBeDisabled();
  await expect(image).toHaveAttribute("placeholder","********");
  await expect(start).toBeEnabled();
  calls.length=0;
  await open();
  await expect(start).toBeEnabled();
  expect(calls.sort()).toEqual(["Bearer new-test-text","Bearer test-image-only"]);
  await keep.uncheck();
  await expect(keep).not.toBeChecked();
  await expect(start).toBeEnabled();
  await open();
  await expect(d.getByLabel("图文 API Key")).toHaveValue("");
  await expect(image).toHaveCount(0);
  await expect(start).toBeDisabled();
});

test("自动检测独立防抖，错误、重试和恢复只影响修改的一侧", async ({page})=>{
  const calls=await mockChecks(page);
  await page.goto("/");
  await page.getByRole("button",{name:"简历评测",exact:true}).click();
  const d=page.locator(".oe-setup"), start=d.locator(".oe-main");
  const text=d.getByLabel("文本 API Key"), image=d.getByLabel("视觉 API Key");
  await d.getByLabel("管理模型服务").click();
  await d.getByLabel("单独配置视觉模型").check();
  await d.getByText("完成",{exact:true}).click();
  await text.fill("partial");
  await text.fill("denied");
  await image.fill("limited");
  await expect(start).toContainText("两个服务都没连上");
  expect(calls).toHaveLength(2);
  await text.fill("valid");
  await expect(d.getByLabel("文字连接成功")).toBeVisible();
  await expect(start).toContainText("视觉");
  await expect(start).toBeDisabled();
  await d.getByLabel("重试视觉连接").click();
  await expect(start).toContainText("请求太频繁");
  expect(calls.filter(key=>key==="Bearer valid")).toHaveLength(1);
  await image.fill("valid-image");
  await expect(start).toBeEnabled();
  await expect(d.getByLabel("视觉连接成功")).toBeVisible();
  await text.fill("");
  await expect(start).toBeDisabled();
  await expect(d.getByLabel("文字连接成功")).toHaveCount(0);
});

test("视觉故障只补审图片，日志静默保存至本机",async({page})=>{
  test.setTimeout(90000);
  await page.goto("/");
  await page.getByRole("button",{name:"简历评测",exact:true}).click();
  // Other pages can append to the same local log between the two requests.
  const timestamps = new Set<string>();
  page.on("request", req => {
    if (req.method() === "POST" && new URL(req.url()).pathname === "/__omni-diagnostics") {
      timestamps.add(req.postDataJSON().time);
    }
  });
  let vision=0,text=0;
  await requestStubReview(page,async route=>{
    const image=Array.isArray(route.request().postDataJSON().messages[1].content);
    if(!image)text++;
    if(image && ++vision===1)return route.fulfill({status:429,body:"private-body"});
    return reviewAnswer(route);
  });
  const prior=text;
  await page.getByRole("button",{name:"重试视觉审阅"}).click();
  await expect(page.locator(".oe-dialog").getByRole("button",{name:"查看报告"})).toBeVisible();
  expect(vision).toBe(2);
  expect(text).toBe(prior);
  await expect(page.getByRole("button",{name:"重试视觉审阅"})).toHaveCount(0);
  await page.getByRole("button",{name:"返回设置"}).click();
  await expect(page.getByText("测评日志")).toHaveCount(0);
  const read=async()=>JSON.parse(await (await import("node:fs/promises")).readFile("test-results/logs/omni-eval.json","utf8"));
  const ownRecords = async () => (await read().catch(() => [])).filter((row: {time:string}) => timestamps.has(row.time));
  await expect.poll(async () => (await ownRecords()).length).toBe(2);
  const records = await ownRecords();
  expect(records.map((row: {onlyVision:boolean}) => row.onlyVision)).toEqual([true,false]);
  expect(JSON.stringify(records)).not.toMatch(/stub-key|stub-image|private-body|review.invalid|花绿青|base64/);
  expect(records[0].tasks).toHaveLength(1);
  expect(records[1].tasks).toContainEqual(expect.objectContaining({id:"M3",cause:"限流"}));
});

test("直接粘贴整串替换待验证和已保存的 Key，重开只使用新值",async({page})=>{
  const calls=await mockChecks(page);
  const panel=page.locator(".oe-setup");
  const key=panel.getByLabel("图文 API Key");
  const open=async()=>{
    await page.goto("/");
    await page.locator(".review-trigger").first().click();
  };
  const paste=async(value:string)=>{
    await key.focus();
    await key.evaluate((el,text)=>{
      const data=new DataTransfer();
      data.setData("text/plain", text);
      el.dispatchEvent(new ClipboardEvent("paste",{clipboardData:data,bubbles:true,cancelable:true}));
    },value);
  };
  await open();
  await panel.getByRole("checkbox",{name:/记住我的 Key/}).check();
  await key.fill("old-test");
  await key.press("End");
  await paste("denied");
  await expect(panel.getByText("Key 验证失败，请检查或更换")).toBeVisible();
  await expect(key).toHaveAttribute("placeholder",/更换|\*{8}/);
  expect(calls.at(-1)).toBe("Bearer denied");
  // Reload with the new credential's verification still pending.
  let release!:()=>void;
  const blocked = new Promise<void>(resolve=>{release=resolve;});
  await page.route("**/chat/completions",async route=>{
    await blocked;
    await route.abort().catch(()=>{});
  },{times:1});
  const pending=page.waitForRequest("**/chat/completions");
  await paste(" Authorization: Bearer replacement-test ");
  expect((await pending).headers().authorization).toBe("Bearer replacement-test");
  try {
    await expect(key).toHaveAttribute("placeholder","********",{timeout:3000});
    await expect(key).toHaveValue("");
    calls.length=0;
    await open();
  } finally { release(); }
  await expect(panel.locator(".oe-main")).toBeEnabled();
  expect(calls).toEqual(["Bearer replacement-test"]);
});

test("记住新 Key 后即使试连失败或立即关闭，也不恢复旧 Key", async ({page})=>{
  const calls=await mockChecks(page);
  const panel=page.locator(".oe-setup");
  const key=panel.getByLabel("图文 API Key");
  const open=async()=>{
    await page.goto("/");
    await page.locator(".review-trigger").first().click();
  };
  await open();
  await panel.getByRole("checkbox",{name:/记住我的 Key/}).check();
  await key.fill("old-test");
  await expect(panel.locator(".oe-main")).toBeEnabled();
  await key.fill("denied");
  await key.blur();
  await expect(panel.getByText("Key 验证失败，请检查或更换")).toBeVisible();
  await expect(panel.locator(".oe-main")).toBeDisabled();
  await open();
  await expect(panel.getByText("Key 验证失败，请检查或更换")).toBeVisible();
  calls.length=0;
  await key.fill("replacement-test");
  await key.press("Escape");
  await expect(panel).toBeHidden();
  await open();
  await expect(panel.locator(".oe-main")).toBeEnabled();
  expect(calls).toEqual(["Bearer replacement-test"]);
});

test("图文共用一个 Key，刷新后仅试连一次，切换服务时清空凭据", async ({page})=>{
  const calls = await mockChecks(page);
  const panel = page.locator(".oe-setup");
  const open = async () => {
    await page.goto("/");
    await page.locator(".review-trigger").first().click();
  };
  await open();
  await panel.getByLabel("记住我的 Key，下次还要测评呢").check();
  const key = panel.getByLabel("图文 API Key");
  await key.fill("shared-test");
  await key.blur();
  await expect(key).toHaveAttribute("placeholder","********");
  // The saved indicator can now appear before the debounced probe starts.
  await expect(panel.locator(".oe-main")).toBeEnabled();
  expect(calls).toEqual(["Bearer shared-test"]);
  await open();
  await expect(panel.locator(".oe-main")).toBeEnabled();
  expect(calls).toEqual(["Bearer shared-test","Bearer shared-test"]);
  await panel.getByLabel("管理模型服务").click();
  await panel.getByLabel("单独配置视觉模型").check();
  await expect(panel.getByLabel("视觉 API Key")).toHaveValue("");
  await panel.getByLabel("单独配置视觉模型").uncheck();
  await panel.getByLabel("接口地址",{exact:true}).fill("https://review.invalid/v1");
  await expect(key).toHaveValue("");
  await expect(key).toHaveAttribute("placeholder","粘贴 API Key");
});
