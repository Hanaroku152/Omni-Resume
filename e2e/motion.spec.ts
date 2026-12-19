import { test, expect } from "@playwright/test";

test("工具栏动效只响应操作，减少动态效果时静止",async({page},info)=>{
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.goto("/");
  const drawer=page.locator(".editor-drawer");
  await expect(drawer).toBeVisible();
  await page.evaluate(()=>{
    document.addEventListener("animationstart",e=>{
      if (e instanceof AnimationEvent) document.body.dataset.played=(document.body.dataset.played||"")+" "+e.animationName;
    });
  });
  const played=async(name:string)=>expect(page.locator("body")).toHaveAttribute("data-played",new RegExp(name));
  await page.locator(".review-trigger").hover();
  await played("glass-scan");
  await page.locator(".symbol-tiles").hover();
  await played("tile-swap");
  await page.locator(".theme-toggle").click();
  await expect(page.locator(".day-night > g")).toHaveCSS("opacity","0");
  await page.locator(".theme-toggle").click();
  await drawer.click();
  await expect(drawer.locator("path")).toHaveCSS("transform","matrix(1, 0, 0, 1, -4, 0)");
  await drawer.click();
  await page.locator(".doc-toggle").click();
  await page.getByTitle("复制当前这份").click();
  await played("copy-away");
  await page.mouse.move(1,300);
  await page.waitForTimeout(550);
  await page.screenshot({path:info.outputPath("icons.png"),clip:{x:0,y:0,width:1800,height:160}});
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.locator(".review-trigger").hover();
  await expect(page.locator(".review-glass g")).toHaveCSS("animation-name","none");
  await page.locator(".symbol-tiles").hover();
  await expect(page.locator(".symbol-tiles circle")).toHaveCSS("animation-name","none");
  await expect(drawer.locator("path")).toHaveCSS("transition-duration","0s");
});

test("新增分数延伸曲线，刷新后保持静止",async({page})=>{
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.addInitScript(()=>{
    const read=Storage.prototype.getItem;
    Storage.prototype.getItem=function(key){
      if(key.startsWith("omni.score.") && !read.call(this,key))
        this.setItem(key,JSON.stringify([{time:1000,scope:"same",score:70}]));
      return read.call(this,key);
    };
    document.addEventListener("animationstart",event=>{
      if(event.animationName==="sh-grow")document.body.dataset.grew="yes";
    });
  });
  await page.goto("/");
  const value=page.locator(".sh-trigger b");
  await expect(value).toHaveText("70.0");
  await page.evaluate(()=>{
    const key=Object.keys(localStorage).find(k=>k.startsWith("omni.score."))!;
    const scores = [{time:1000,scope:"same",score:70},{time:2000,scope:"same",score:81.5}];
    localStorage.setItem(key, JSON.stringify(scores));
    window.dispatchEvent(new CustomEvent("evaluation-index", {
      detail: {id:key.slice("omni.score.".length), scores:true, index:{scores,wall:null}},
    }));
  });
  await expect(page.locator("body")).toHaveAttribute("data-grew","yes");
  await expect(value).toHaveText("81.5");
  await page.reload();
  await expect(value).toHaveText("81.5");
  await expect(page.locator(".sh-travel")).toHaveCount(0);
});
