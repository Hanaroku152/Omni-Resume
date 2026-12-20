import { pathToFileURL } from "node:url";
import { requestStubReview } from "./reviewStub";
import { test, expect } from "@playwright/test";
test("独立评测 PDF 原稿，复评不创建编辑器草稿", async ({
  page,
  context,
}, info) => {
  test.setTimeout(110000);
  await page.goto("/");
  await page.waitForSelector(".resume-paper");
  await page.evaluate(() => document.fonts.ready.then(() => true));
  const buffer = await page.pdf({
    preferCSSPageSize: true,
    printBackground: true,
  });
  await page.getByRole("button", { name: "文件", exact: true }).click();
  const popup = context.waitForEvent("page");
  await page.getByRole("button", { name: "评测 PDF", exact: true }).click();
  const review = await popup;
  await review.waitForURL("**/eval/");
  await review.getByRole("button", { name: "上传简历" }).waitFor();
  await review.setViewportSize({ width: 1440, height: 900 });
  await review.screenshot({
    path: info.outputPath("start.png"),
    animations: "disabled",
  });
  const sample = context.waitForEvent("page");
  await review.getByText("查看示例报告").click();
  const example = await sample;
  const sampleScore = await review.locator('.eval-art text[font-size="44"]').textContent() ?? "";
  expect(sampleScore).toMatch(/^\d+(\.\d+)?$/);
  await expect(example.locator(".scoreScene .center b")).toHaveText(sampleScore);
  await expect(example.locator(".marginNotes")).toContainText("延迟");
  await example.close();
  await review.setViewportSize({ width: 390, height: 844 });
  await review.screenshot({
    path: info.outputPath("phone.png"),
    animations: "disabled",
  });
  expect(
    await review.evaluate(() => document.documentElement.scrollWidth),
  ).toBe(390);
  await review.setViewportSize({ width: 1440, height: 900 });
  const picker = review.locator("input[type=file]");
  const file = { name: "sample.pdf", mimeType: "application/pdf", buffer };
  await picker.setInputFiles(file);
  await expect(review.locator("pre")).toContainText("实习经历");
  await expect(review.locator(".eval-original img")).toBeVisible();
  await expect(review.locator(".eval-art")).toHaveCount(0);
  await review.locator(".pdf-consent input").check();
  await review.locator(".pdf-card summary").click();
  const field = review.locator(".pdf-line textarea").first();
  const before = await field.inputValue();
  await field.fill("校对测试");
  await expect(review.locator(".pdf-mark")).toBeVisible();
  await field.blur();
  await expect(review.locator(".pdf-line textarea").first()).toHaveValue(
    "校对测试",
  );
  await review.getByText("恢复原文", { exact: true }).click();
  await expect(review.locator(".pdf-line textarea").first()).toHaveValue(
    before,
  );
  await review.getByLabel("放大原稿").click();
  await review.keyboard.press("Escape");
  await expect(review.locator(".pdf-full")).toHaveCount(0);
  const first = review.locator(".pdf-line select").first();
  const original = await first.inputValue();
  await first.selectOption("text");
  await expect(first).toHaveValue("text");
  await first.selectOption(original);
  await review.locator(".pdf-card summary").click();
  await expect(review.locator(".oe-head")).toHaveText("简历评测");
  const backend = review.getByRole("button", { name: "后端", exact: true });
  if ((await backend.getAttribute("aria-pressed")) !== "true")
    await backend.click();
  const next = context.waitForEvent("page");
  await requestStubReview(review);
  await review
    .getByRole("dialog")
    .getByRole("button", { name: "查看报告" })
    .click();
  const report = await next;
  await expect(report.locator(".roleReading")).toContainText("先说明异常分支的处理方式与验证过程");
  await expect(report.locator(".interviewPrep")).toHaveCount(0);
  await expect(report.locator(".scoreParts")).toContainText("基础分");
  await expect(report.locator(".coverMeta")).not.toContainText("PDF · AI 审阅");
  await expect(report.locator(".coverMeta")).not.toContainText("原稿可测项");
  await expect(report.locator("#printReport")).toHaveCount(0);
  await expect(report.locator(".marginNotes")).toContainText("核对");
  await expect(report.locator(".editOrigin")).toHaveCount(0);
  await expect(
    report.locator('img[src^="data:image/jpeg"]').first(),
  ).toBeVisible();
  await report.getByText("标为已核对", { exact: true }).click();
  await expect(report.locator(".proofProgress")).toContainText("已处理 1");
  const saving = report.waitForEvent("download");
  report.once("dialog", (d) => d.accept());
  await report.locator("#save").click();
  const filePath = info.outputPath("offline.html");
  await (await saving).saveAs(filePath);
  const offline = await context.newPage();
  await offline.goto(pathToFileURL(filePath).href);
  await expect(offline.locator(".roleReading")).toHaveText(await report.locator(".roleReading").innerText(),{useInnerText:true});
  await expect(offline.locator(".interviewPrep")).toHaveCount(0);
  await expect(offline.locator(".proofProgress")).toContainText("已处理 1");
  await review.bringToFront();
  await review.reload();
  await review.locator(".pdf-records summary").click();
  await review.locator("button.pdf-row").first().click();
  const restored = review.waitForEvent("popup");
  await review.locator(".pdf-go").click();
  await expect((await restored).locator(".proofProgress")).toContainText(
    "已处理 1",
  );
  await review.bringToFront();
  const choose = review.waitForEvent("filechooser");
  await review.getByRole("button", { name: "上传新版复评" }).click();
  await (await choose).setFiles({ ...file, name: "updated.pdf" });
  await expect(review.locator(".pdf-summary")).toContainText("updated.pdf");
  await expect(review.getByText("上次报告")).toBeVisible();
  const updated = context.waitForEvent("page");
  await requestStubReview(review);
  await review
    .getByRole("dialog")
    .getByRole("button", { name: "查看报告" })
    .click();
  await expect((await updated).locator(".marginNotes")).toContainText(
    "复制意见",
  );
  await expect(review.locator(".pdf-records summary")).toContainText("2 次");
  // The report opened a new tab. A real file drop targets the visible upload
  // page, where PDF.js can schedule its animation frames.
  await review.bringToFront();
  await review.evaluate((encoded) => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(
      new File(
        [Uint8Array.from(atob(encoded), (s) => s.charCodeAt(0))],
        "drag.pdf",
        { type: "application/pdf" },
      ),
    );
    document
      .querySelector("main")!
      .dispatchEvent(new DragEvent("drop", { bubbles: true, dataTransfer }));
  }, buffer.toString("base64"));
  await expect(review.locator(".pdf-summary")).toContainText("drag.pdf");
  await expect(review.getByText("上次报告")).toBeVisible();
  await review.getByText("取消上传").click();
  await picker.setInputFiles({ ...file, name: "different.pdf" });
  await expect(review.locator(".pdf-summary")).toContainText("different.pdf");
  await expect(review.getByText("上次报告")).toHaveCount(0);
  await expect(review.locator(".pdf-consent input")).not.toBeChecked();
  await review.locator(".pdf-records summary").click();
  review.once("dialog", (d) => d.accept());
  await review.getByRole("button", { name: "删除全部记录" }).click();
  await expect(review.locator(".pdf-records")).toHaveCount(0);
  await page.reload();
  await page.getByRole("button", { name: "我的简历", exact: true }).click();
  await expect(page.getByRole("menuitemradio")).toHaveCount(1);
});
test("扫描件本地识别，低可信信息先核对", async ({ page }, info) => {
  test.setTimeout(110000);
  await page.setContent(
    '<canvas width="1050" height="730" style="width:700px"></canvas>',
  );
  await page.evaluate(() => {
    const c = document.querySelector("canvas")!.getContext("2d")!;
    c.fillStyle = "white";
    c.fillRect(0, 0, 1050, 730);
    c.fillStyle = "black";
    c.font = "36px Arial";
    [
      "Test Resume",
      "test@example.com",
      "Work Experience",
      "Sample Engineering 2024.01 - 2025.01",
      "Built an API and tested request latency.",
      "Projects",
      "Sample Project",
      "Implemented caching with Redis.",
    ].forEach((s, i) => c.fillText(s, 45, 65 + 76 * i));
  });
  const buffer = await page.pdf({ format: "A4", printBackground: true });

  await page.goto("/eval/");
  await page.setViewportSize({ width: 390, height: 830 });
  await page
    .locator("input[type=file]")
    .setInputFiles({ name: "scan.pdf", mimeType: "application/pdf", buffer });
  await expect(page.locator("pre")).toContainText("Redis", { timeout: 80000 });
  await expect(page.locator(".oe-main")).toBeVisible();
  await expect(page.locator("pre")).toBeHidden();
  expect(await page.evaluate(()=>performance.getEntriesByName("omni.ocr.firstPage").length)).toBeGreaterThan(0);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(390);
  await page.screenshot({ path: info.outputPath("mobile.png") });
});

test("文字页眉下的图片正文由本机补齐，页眉只保留一次",async({page})=>{
  test.setTimeout(100000);
  await page.setContent('<div style="font:20px Arial">Northwind Demo Contact</div><canvas width="1050" height="730" style="width:700px"></canvas>');
  await page.evaluate(()=>{
    const c=document.querySelector("canvas")!.getContext("2d")!;
    c.fillStyle="white";
    c.fillRect(0,0,1050,730);
    c.fillStyle="black";
    c.font="32px Arial";
    ["Professional Experience","Example Cloud Engineering Intern","Built a dashboard for testing network speed.","Measured the download time on a local network.","Compared the results with a baseline dataset.","Implemented caching with Redis."].forEach((s,i)=>c.fillText(s,38,65+i*85));
  });
  const buffer=await page.pdf({format:"A4",printBackground:true});
  await page.goto("/eval/");
  await page.locator("input[type=file]").setInputFiles({name:"mixed.pdf",mimeType:"application/pdf",buffer});
  await expect(page.locator("pre")).toContainText("Redis",{timeout:80000});
  const lines = await page.locator("pre textarea").evaluateAll((items) =>
    items.map((item) => (item as HTMLTextAreaElement).value),
  );
  expect(lines.filter(text => text.includes("Northwind"))).toEqual(["Northwind Demo Contact"]);
});

test("测评首页在插画、按钮和空白处接收 PDF，链接给出提示",async({page},info)=>{
  const path=info.outputPath("drop.pdf");
  await page.setContent("<h1>Sample Resume</h1><p>Software Engineering | Backend development | Implemented automated tests for a task queue.</p>");
  await page.pdf({path});
  const session=await page.context().newCDPSession(page);
  for(const selector of [".eval-art",".pdf-drop","body"]){
    await page.goto("/eval/");
    await page.locator(".pdf-drop").waitFor();
    const box=(await page.locator(selector).first().boundingBox())!;
    const x=selector==="body"?5:box.x+box.width/2;
    const y=selector==="body"?100:box.y+box.height/2;
    const data={items:[],files:[path],dragOperationsMask:1};
    for(const type of ["dragEnter","dragOver","drop"] as const){
      await session.send("Input.dispatchDragEvent",{type,x,y,data});
      if(type==="dragOver") await expect(page.locator(".eval-overlay")).toBeVisible();
    }
    await expect(page.locator(".pdf-summary")).toContainText("drop.pdf");
    await expect(page.locator(".eval-overlay")).toHaveCount(0);
  }
  await page.goto("/eval/");
  await page.locator(".pdf-drop").evaluate(()=>{
    const dataTransfer=new DataTransfer();
    dataTransfer.setData("text/uri-list","https://example.invalid/example.pdf");
    document.dispatchEvent(new DragEvent("drop",{dataTransfer,bubbles:true,cancelable:true}));
  });
  await expect(page.getByRole("alert")).toContainText("没有收到文件");
});

test("拖入阶段不暴露文件类型也可接收，保留来源允许的操作",async({page})=>{
  await page.goto("/eval/");
  const intro=page.locator(".eval-intro");
  const result=await intro.evaluate(el=>{
    const dataTransfer=new DataTransfer();
    Object.defineProperty(dataTransfer,"dropEffect",{value:"link",writable:true});
    const event=new DragEvent("dragover",{dataTransfer,bubbles:true,cancelable:true});
    el.dispatchEvent(event);
    return [event.defaultPrevented,dataTransfer.dropEffect];
  });
  expect(result).toEqual([true,"link"]);
  await expect(page.locator(".eval-overlay")).toBeVisible();
  await intro.evaluate(el=>{
    const dataTransfer=new DataTransfer();
    dataTransfer.items.add(new File(["invalid"],"file.pdf"));
    el.dispatchEvent(new DragEvent("drop",{dataTransfer,bubbles:true,cancelable:true}));
  });
  await expect(page.getByRole("alert")).toContainText("没有识别到 PDF 文件");
  await expect(page.locator(".eval-overlay")).toHaveCount(0);
});
