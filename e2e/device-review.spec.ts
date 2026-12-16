import { expect, test, type Page } from "@playwright/test";
import { mockChecks } from "./reviewStub";

// Seed the encrypted, unversioned record used by previous releases.
async function seed(page: Page, custom: boolean) {
  await page.evaluate(async custom => {
    const settings = {
      shared: false,
      text: {baseUrl:"https://api.deepseek.com/v1",model:"deepseek-flash",apiKey:"fake-text"},
      vision: {baseUrl:"https://api.minimax.cn/v1",model:custom ? "custom-vision" : "MiniMax-M4",apiKey:"fake-image"},
    };
    const key = await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = await crypto.subtle.encrypt({name:"AES-GCM",iv},key,
      new TextEncoder().encode(JSON.stringify({settings,mode:"full"})));
    await new Promise<void>((resolve,reject) => {
      const req = indexedDB.open("omni.review.device",1);
      req.onupgradeneeded = () => req.result.createObjectStore("profiles");
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const tx = req.result.transaction("profiles","readwrite");
        tx.objectStore("profiles").put({key,iv,ciphertext},"review");
        tx.oncomplete = () => { req.result.close(); resolve(); };
        tx.onabort = () => reject(tx.error);
      };
    });
  },custom);
}

for (const pdf of [false,true]) {
  for (const custom of [false,true]) {
    test((pdf ? "独立 PDF" : "编辑器") + (custom ? "保留自定义双模型" : "旧默认组合迁移一次，允许切回双模型"), async ({page}) => {
      const calls = await mockChecks(page);
      await page.goto("/");
      await seed(page,custom);
      if (pdf) {
        await page.waitForSelector(".resume-paper");
        await page.evaluate(() => document.fonts.ready.then(() => true));
        const buffer = await page.pdf({preferCSSPageSize:true, printBackground:true});
        await page.goto("/eval/");
        await page.locator("input[type=file]").setInputFiles({name:"sample.pdf",mimeType:"application/pdf",buffer});
      } else {
        await page.locator(".review-trigger").click();
      }
      const panel = page.locator(".oe-setup");
      const image = panel.getByLabel("视觉 API Key");
      if (!custom) {
        await expect(panel.getByLabel("图文 API Key")).toHaveAttribute("placeholder","********");
        await expect(panel.getByText("图文服务已连接")).toBeVisible();
        await expect(image).toHaveCount(0);
        expect(calls).toEqual(["Bearer fake-text"]);
        await panel.getByLabel("管理模型服务").click();
        await panel.getByLabel("单独配置视觉模型").check();
        await panel.getByText("完成",{exact:true}).click();
      }
      await expect(image).toHaveAttribute("placeholder","********");
      await expect.poll(() => calls.includes("Bearer fake-image")).toBe(true);
      await expect(panel.locator("fieldset")).toBeEnabled();
      await page.goto("/");
      await page.locator(".review-trigger").click();
      await expect(page.getByLabel("视觉 API Key")).toHaveAttribute("placeholder","********");
      await page.getByLabel("管理模型服务").click();
      await expect(page.getByLabel("视觉模型",{exact:true})).toHaveValue(custom ? "custom-vision" : "MiniMax-M4");
    });
  }
}
