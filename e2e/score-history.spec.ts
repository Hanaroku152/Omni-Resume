import {test,expect} from "@playwright/test";
import { requestStubReview, mockChecks } from "./reviewStub";

test("评测趋势关联本机报告，刷新、悬停、固定、清空",async({page},info)=>{
  await mockChecks(page);
  await page.goto("/");
  const trigger=page.locator(".sh-trigger"), pop=page.locator(".sh-pop");
  await expect(trigger.locator(".sh-icon")).toBeVisible();
  await trigger.hover();
  await expect(pop).toContainText("完成两次评测");
  await page.keyboard.press("Escape");
  await page.getByRole("button",{name:"简历评测",exact:true}).click();
  await requestStubReview(page);
  await expect(trigger).toHaveAccessibleName(/最近/);
  const hint=page.getByText("你的测评历史在这里哦",{exact:true});
  await expect(hint).toHaveCount(0);
  const [report]=await Promise.all([page.waitForEvent("popup"),page.locator(".oe-dialog .oe-main").click()]);
  await report.close();
  await page.bringToFront();
  await expect(hint).toBeInViewport({ratio:1});
  await hint.click();
  await expect(pop.locator(".sh-entry:enabled")).toHaveCount(1);
  await expect(hint).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(page.locator(".review-cluster .review-trigger")).toBeVisible();
  await expect(page.locator(".review-cluster .sh-trigger")).toBeVisible();
  await trigger.hover();
  await expect(pop.locator("li")).toHaveCount(1);
  await expect(pop.locator(":scope > svg")).toHaveCount(0);
  const stored=await page.evaluate(async()=>{
    const key=Object.keys(localStorage).find(k=>k.startsWith("omni.score."))!;
    const data=JSON.parse(localStorage.getItem(key)!);
    localStorage.setItem(key,JSON.stringify([73,78,76,81,83,82,86].map((score,i)=>({score,time:Date.now()-86400000*(7-i),scope:i<2?undefined:i%2?"a":"b"}))));
    // Simulate a pre-index installation. Current readers deliberately ignore stale mirrors.
    await new Promise<void>((resolve,reject)=>{
      const req=indexedDB.open("omni.editor.reports");
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{
        const tx=req.result.transaction("latest","readwrite");
        tx.objectStore("latest").delete([1,key.slice("omni.score.".length)]);
        tx.oncomplete=()=>{req.result.close();resolve()};
        tx.onabort=()=>reject(tx.error);
      };
    });
    return data;
  });
  expect(Object.keys(stored[0]).sort()).toEqual(["reportId","scope","score","time"]);
  expect(stored[0].scope).toMatch(/^[a-f0-9]{64}$/);
  await page.reload();
  await trigger.hover();
  await expect(pop.locator("li")).toHaveCount(7);
  await expect(pop.locator(":scope > svg")).toBeVisible();
  await expect(pop.locator(':scope > svg path[stroke="currentColor"]')).toHaveAttribute("d",/^M(?:[^ML]+L){6}[^ML]+$/);
  await expect(pop.locator(".sh-entry span")).toHaveText(["+4.0","-1.0","+2.0","+5.0","-2.0","+5.0","—"]);
  await expect(pop.locator("footer")).toContainText("+13.0");
  await trigger.click();
  await page.mouse.move(10,400);
  await expect(pop).toBeVisible();
  await page.waitForTimeout(350);
  await page.screenshot({path:info.outputPath("trend.png"),clip:{x:0,y:0,width:1800,height:470}});
  await page.keyboard.press("Escape");
  await expect(pop).toHaveCount(0);
  for(const width of [1560,1280,1121,1024,900,768,610,390,320]){
    await page.setViewportSize({width,height:800});
    const mobile=width<=760;
    const action=page.locator(mobile?".review-menu-toggle":".review-trigger");
    await expect(action).toBeInViewport({ratio:1});
    if (mobile) {
      await expect(trigger).toBeHidden();
    } else {
      await expect(trigger).toBeInViewport();
      const pdf=await page.locator(".header-actions .primary").boundingBox();
      const review=await action.boundingBox();
      expect([review?.width,review?.height,review?.y]).toEqual([pdf?.width,pdf?.height,pdf?.y]);
      if(width===1560) await expect(trigger.locator("svg:not(.lucide)")).toBeVisible();
      if(width===1280) {
        await expect(trigger.locator("svg:not(.lucide)")).toBeHidden();
        await expect(trigger.locator("b")).toBeVisible();
        // The same viewport must also adapt when the left pane grows.
        const switcher=page.locator(".doc-switch");
        await switcher.evaluate(el=>el.style.width="340px");
        await expect(trigger.locator("b")).toBeHidden();
        await switcher.evaluate(el=>el.style.removeProperty("width"));
        await expect(trigger.locator("b")).toBeVisible();
      }
      if(width===1024) await expect(trigger.locator("b")).toBeHidden();
    }
    expect(await page.locator(".app-header").evaluate(h=>h.scrollWidth-h.clientWidth),String(width)).toBeLessThanOrEqual(1);
  }
  await page.locator(".review-menu-toggle").click();
  await expect(page.locator(".mw-trigger")).toBeVisible();
  await trigger.click();
  await expect(pop).toBeInViewport({ratio:1});
  await pop.getByText("清空记录").click();
  await pop.getByText("确认清空").click();
  await expect(trigger.locator(".sh-icon")).toBeVisible();
  await expect(trigger).toHaveAccessibleName(/暂无评测记录/);
});

test("评测隐私提示显示盾牌",async({page})=>{
  await mockChecks(page);
  await page.goto("/");
  await page.getByRole("button",{name:"简历评测",exact:true}).click();
  const dialog=page.locator(".oe-dialog");
  await dialog.getByLabel("管理模型服务").click();
  await dialog.getByLabel("单独配置视觉模型").check();
  await dialog.getByLabel("文本 API Key").fill("stub-key");
  await dialog.getByLabel("视觉 API Key").fill("stub-image");
  await dialog.getByText("完成",{exact:true}).click();
  await expect(dialog.locator(".oe-disclosure .lucide-shield-check")).toBeVisible();
});

test("两次评测独立存档，列表与曲线打开对应原稿，清空后仍可看最近报告",async({page})=>{
  await mockChecks(page);
  await page.goto("/");
  await page.locator(".review-trigger").click();
  await requestStubReview(page);
  await page.keyboard.press("Escape");
  await page.locator(".review-repeat").click();
  const dialog=page.locator(".oe-dialog");
  await dialog.getByText("幼师",{exact:true}).click();
  await dialog.locator(".oe-main").click();
  await dialog.getByRole("button",{name:"查看报告"}).waitFor();
  await page.keyboard.press("Escape");
  await page.reload();
  const trigger=page.locator(".sh-trigger"), pop=page.locator(".sh-pop");
  await trigger.click();
  await expect(pop.locator(".sh-entry:enabled")).toHaveCount(2);
  await expect(pop.locator(".sh-entry").first().locator("span")).toHaveText(/^[+-]?\d+\.\d$/);
  await expect(pop.locator('path[stroke="currentColor"]')).toHaveAttribute("d",/L/);
  const [old]=await Promise.all([page.waitForEvent("popup"),pop.locator(".sh-entry").last().click()]);
  await expect(old.locator(".reportTitle time")).toHaveAttribute("datetime", /T.*Z$/);
  await expect(old.locator(".coverMeta")).toContainText("经典");
  await expect(old.locator("#manuscript")).toBeAttached();
  await expect(old.locator(".editOrigin")).toHaveCount(0);
  await old.close();
  const chart=pop.locator(":scope > svg");
  const [recent]=await Promise.all([page.waitForEvent("popup"),chart.locator(".sh-tip").click()]);
  await expect(recent.locator(".coverMeta")).toContainText("幼师");
  await recent.close();
  await pop.getByText("清空记录").click();
  await pop.getByText("确认清空").click();
  await expect(trigger).toHaveAccessibleName(/暂无评测记录/);
  await page.reload();
  const main=page.locator(".review-trigger");
  await expect(main).toHaveAttribute("title",/报告/);
  const [latest]=await Promise.all([page.waitForEvent("popup"),main.click()]);
  await expect(latest.locator(".coverMeta")).toContainText("幼师");
  await expect(latest.locator(".reportTitle time")).toHaveCount(0);
});

test("手机端回到编辑器后通过气泡打开测评历史",async({page})=>{
  await mockChecks(page);
  await page.goto("/");
  await page.locator(".review-trigger").click();
  await requestStubReview(page);
  await page.setViewportSize({width:390,height:844});
  const [report]=await Promise.all([page.waitForEvent("popup"),page.locator(".oe-dialog .oe-main").click()]);
  await report.close();
  await page.bringToFront();
  const hint=page.locator(".sh-invite");
  await expect(hint).toBeInViewport({ratio:1});
  await hint.getByText("你的测评历史在这里哦").click();
  await expect(page.locator(".sh-pop .sh-entry:enabled")).toBeVisible();
  await expect(hint).toHaveCount(0);
});
