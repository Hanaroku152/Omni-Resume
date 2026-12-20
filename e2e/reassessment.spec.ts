import { test, expect } from "@playwright/test";
import { requestStubReview, reviewAnswer } from "./reviewStub";

for (const pdf of [false, true]) {
  test((pdf ? "外部 PDF" : "编辑器") + " · 查看未完成复评后保留原报告，重试只补缺", async ({page}) => {
    test.setTimeout(100000);
    await page.goto("/");
    await page.waitForSelector(".resume-paper");
    if (pdf) {
      await page.evaluate(()=>document.fonts.ready.then(()=>true));
      const buffer = await page.pdf({preferCSSPageSize:true,printBackground:true});
      await page.goto("/eval/");
      await page.locator("input[type=file]").setInputFiles({name:"example.pdf",mimeType:"application/pdf",buffer});
      await page.locator(".pdf-consent input").check();
    } else {
      await page.locator(".review-trigger").click();
    }
    let fail = false, batches = 0, visual = 0;
    let repaired = false;
    let brokenBatch = "", brokenCalls = 0;
    const panel=page.locator(".oe-dialog");
    await requestStubReview(page, async route=>{
      const data=route.request().postDataJSON().messages[1].content;
      if (Array.isArray(data)) visual++;
      else if (JSON.parse(data).batchReview) {
        batches++;
        if (batches===1) brokenBatch=data;
        if (data===brokenBatch && !repaired) {
          const prompt=route.request().postDataJSON().messages[0].content;
          brokenCalls++;
          if (brokenCalls===2) expect(prompt).toContain("完整闭合");
          if (brokenCalls<=2) return route.fulfill({json:{choices:[{message:{content:'{"reviews":['}}]}});
          expect(prompt).toContain("精简补审");
          expect(prompt).toContain("上次 JSON");
          repaired=true;
        }
        if (fail) return route.fulfill({status:400,body:"offline"});
      }
      await reviewAnswer(route);
    });
    await expect(page.locator(pdf ? ".pdf-work .oe-dialog[open]" : ".oe-dialog:modal")).toBeVisible();
    const open=async()=>{
      const tab=page.waitForEvent("popup");
      await panel.getByRole("button",{name:"查看报告"}).click();
      return tab;
    };
    const first=await open();
    await expect(first.locator(".scoreGauge .center b")).toHaveText(/\d/);
    expect(repaired).toBe(true);
    await first.close();
    const again=page.getByRole("button",{name:/重新评测/}).first();
    await again.click();
    const stage=panel.getByLabel("求职阶段",{exact:true});
    await stage.selectOption(await stage.inputValue()==="社招"?"日常实习":"社招");
    fail=true;
    await panel.locator(".oe-main").click();
    const retry=panel.getByRole("button",{name:"仅重试未完成任务"});
    await expect(retry).toBeVisible();
    const preview=await open();
    await preview.close();
    await expect(retry).toBeVisible();
    const calls=batches, images=visual;
    fail=false;
    await retry.click();
    const second=await open();
    await expect(second.locator(".scoreGauge .center b")).toHaveText(/\d/);
    expect(batches).toBeGreaterThan(calls);
    expect(visual).toBe(images);
    await second.close();
    if (pdf) await expect(page.locator(".pdf-records summary")).toContainText("2 次");
  });
}

test("后台失败后只允许切换到最新稿，确认再发送新内容", async ({page})=>{
  await page.goto("/");
  await page.getByRole("tab",{name:"Markdown",exact:true}).click();
  await page.locator(".review-trigger").click();
  let release!:()=>void;
  const hold=new Promise<void>(resolve=>{release=resolve});
  let fail=true, fresh=false;
  const pending=requestStubReview(page,async route=>{
    const data=route.request().postDataJSON().messages[1].content;
    if(typeof data==="string" && JSON.parse(data).batchReview){
      if(fail){await hold;return route.fulfill({status:400,body:"offline"})}
      if(data.includes("最新稿测试"))fresh=true;
    }
    return reviewAnswer(route);
  });
  const dialog=page.locator(".oe-dialog");
  await dialog.getByText("后台运行").click();
  const md=page.locator(".markdown-editor");
  const original=await md.inputValue();
  expect(original).toContain("任务编排");
  await md.fill(original.replace("任务编排","最新稿测试"));
  await page.locator(".review-trigger").click();
  await expect(dialog.getByText(/简历已更新/)).toBeVisible();
  release();
  await pending;
  await expect(dialog.getByText("仅重试未完成任务")).toHaveCount(0);
  await dialog.getByText("评测最新简历").click();
  fail=false;
  await dialog.getByText("开始测评吧").click();
  await expect(dialog.getByText("查看报告",{exact:true})).toBeVisible();
  expect(fresh).toBe(true);
});
