import { mockChecks, requestStubReview } from "./reviewStub";
import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { readLibrary } from "./library";

const title=(page:Page)=>page.getByLabel("简历名称",{exact:true});
const menu=(page:Page)=>page.locator(".file-wrap>button");
async function download(page:Page) {
  await menu(page).click();
  const pending=page.waitForEvent("download");
  await page.getByRole("button",{name:"下载全量备份"}).click();
  const file=await pending;
  return JSON.parse(await readFile(await file.path(),"utf8"));
}
async function restore(page:Page, file:unknown, accept=true){
  await menu(page).click();
  const chooser=page.waitForEvent("filechooser");
  await page.getByRole("button",{name:"恢复全量备份"}).click();
  page.once("dialog",d=>accept?d.accept():d.dismiss());
  await (await chooser).setFiles({name:"backup.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(file))});
}
test.beforeEach(async({page})=>{
  await page.goto("/");
  await title(page).waitFor();
  const {activeId}=await readLibrary(page);
  await page.evaluate(id=>{
    localStorage.setItem("omni.score."+id,JSON.stringify([{score:91,time:100}]));
    localStorage.setItem("diyjobresume.agent.turns.v1."+id,JSON.stringify([{role:"user",text:"测试对话"}]));
    localStorage.setItem("diyjobresume.agent.v1",JSON.stringify({apiKey:"excluded-secret"}));
  },activeId);
  await title(page).fill("产品经理");
  await expect.poll(async()=> (await readLibrary(page)).items[0].name).toBe("产品经理");
});
test("repeat restore creates independent copies with history and conversations",async({page})=>{
  const file=await download(page);
  expect(JSON.stringify(file)).not.toContain("excluded-secret");
  expect(file.items[0].history.length).toBeGreaterThan(0);
  await title(page).fill("产品经理新版");
  await expect.poll(async()=> (await readLibrary(page)).items[0].name).toBe("产品经理新版");
  const before=await readLibrary(page);
  for(const n of [2,3]){
    await restore(page,file);
    await expect.poll(async()=> (await readLibrary(page)).items.length).toBe(n);
  }
  await page.reload();
  await expect(title(page)).toHaveValue("产品经理新版");
  const after=await readLibrary(page);
  expect(after.activeId).toBe(before.activeId);
  expect(after.items[0]).toEqual(before.items[0]);
  expect(new Set(after.items.map(x=>x.id)).size).toBe(3);
  expect(new Set(after.items.map(x=>x.name)).size).toBe(3);
  const again=await download(page);
  for(const item of again.items.slice(1)){
    expect(item.data.scores).toEqual([{score:91,time:100}]);
    expect(item.data.turns[0].text).toBe("测试对话");
    expect(item.history[0].docId).toBe(item.entry.id);
    expect(item.history[0].time).toBe(file.items[0].history[0].time);
    expect(item.history[0].id).not.toBe(file.items[0].history[0].id);
  }
});
test("invalid or cancelled restore leaves the library untouched",async({page})=>{
  const file=await download(page);
  const before=await readLibrary(page);
  await restore(page,file,false);
  await expect.poll(async()=>await readLibrary(page)).toEqual(before);
  file.items.push({...file.items[0],entry:{id:"broken",doc:{}}});
  await restore(page,file);
  await expect(page.locator(".notice")).toContainText("恢复失败");
  expect(await readLibrary(page)).toEqual(before);
});
test("failed library transaction rolls back imported auxiliary records",async({page})=>{
  const file=await download(page);
  const before=await readLibrary(page);
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      if(this.name==="index")throw new DOMException("full","QuotaExceededError");
      return put.apply(this,args);
    };
  });
  await restore(page,file);
  await expect(page.locator(".notice")).toContainText("恢复失败");
  expect(await readLibrary(page)).toEqual(before);
  expect(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith("omni.score.")))).toHaveLength(1);
  expect(await page.evaluate(()=>new Promise<number>((resolve,reject)=>{
    const request=indexedDB.open("omni.editor.reports");
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result;
      const count=db.transaction("latest").objectStore("latest").count();
      count.onsuccess=()=>{db.close();resolve(count.result)};
    };
  }))).toBe(0);
});
test("transfer multiple drafts and templates to a separate browser profile",async({page,browser})=>{
  const doc=(await readLibrary(page)).items[0].doc;
  const drawings={version:1,base:"flow",source:"",sourceDesign:{},pages:[
    {id:"page",width:794,height:1123,background:"#ffffff",canvas:{objects:[]}},
  ]};
  const template={version:1,id:"shared",name:"设计",drawings,
    sectionFrame:{x:42,y:90,width:710,height:29},slots:{},settings:doc.settings,
    draft:{...doc,freeform:drawings},updatedAt:1};
  const seed=(p:Page)=>p.evaluate(t=>{
    localStorage.setItem("diyjobresume.templates.v1",JSON.stringify([t]));
  },template);
  await seed(page);
  await page.getByRole("button",{name:"我的简历",exact:true}).click();
  await page.locator(".doc-actions button").first().click();
  await expect.poll(async()=>(await readLibrary(page)).items.length).toBe(2);
  const file=await download(page);
  expect(file.templates).toHaveLength(1);
  const destination=await browser.newPage({baseURL:page.url()});
  try {
    await destination.goto("/");
    await title(destination).waitFor();
    await seed(destination);
    const original=await readLibrary(destination);
    await restore(destination,file);
    await expect.poll(async()=>(await readLibrary(destination)).items.length).toBe(3);
    await destination.reload();
    await title(destination).waitFor();
    const result=await readLibrary(destination);
    expect(result.items[0]).toEqual(original.items[0]);
    expect(result.items.slice(1).map(x=>x.doc.lines)).toEqual(file.items.map((x:any)=>x.entry.doc.lines));
    const templates=await destination.evaluate(()=>JSON.parse(localStorage.getItem("diyjobresume.templates.v1")!));
    expect(templates).toHaveLength(2);
    expect(templates[0]).toEqual(template);
    expect(templates[1].id).not.toBe(template.id);
  } finally { await destination.close(); }
});

test("旧备份不保留悬空的报告入口", async ({page}) => {
  const file = await download(page);
  file.version = 1;
  delete file.items[0].reports;
  file.items[0].data.scores[0].reportId = "missing";
  await restore(page, file);
  await expect.poll(async () => (await readLibrary(page)).items.length).toBe(2);
  const after = await download(page);
  expect(after.items[1].data.scores).toEqual([{time:100,score:91}]);
});

test("测评报告随全量备份跨浏览器恢复，原稿、趋势、勋章均可用", async ({page,browser}) => {
  await mockChecks(page);
  await page.locator(".review-trigger").click();
  await requestStubReview(page);
  await page.keyboard.press("Escape");
  const file = await download(page);
  expect(file.version).toBe(2);
  const item = file.items[0];
  expect(item.data.scores).toHaveLength(2);
  expect(item.reports.latest).toBe(item.data.scores[1].reportId);
  expect(item.reports.records[0][1].originals.length).toBeGreaterThan(0);
  expect(JSON.stringify(file)).not.toContain("stub-key");
  expect(JSON.stringify(file)).not.toContain("review.invalid");
  const dest = await browser.newPage({baseURL:page.url()});
  try {
    await dest.goto("/");
    await title(dest).waitFor();
    await restore(dest,file);
    await expect.poll(async () => (await readLibrary(dest)).items.length).toBe(2);
    const copy = (await readLibrary(dest)).items[1];
    expect(copy.id).not.toBe(item.entry.id);
    await dest.getByRole("button",{name:"我的简历",exact:true}).click();
    await dest.getByRole("menuitemradio",{name:copy.name}).click();
    await expect(title(dest)).toHaveValue(copy.name);
    await dest.reload();
    await expect(dest.locator(".mw-trigger")).toHaveAttribute("data-lit","true");
    await expect(dest.locator(".review-trigger")).toHaveAttribute("title",/报告/);
    await dest.locator(".sh-trigger").click();
    await expect(dest.locator(".sh-entry:disabled")).toHaveCount(1);
    const [report] = await Promise.all([dest.waitForEvent("popup"),dest.locator(".sh-entry:enabled").click()]);
    await expect(report.locator("#manuscript")).toBeAttached();
    await expect(report.locator(".reportTitle time")).toHaveCount(1);
    await report.close();
    await dest.keyboard.press("Escape");
    const restored = (await download(dest)).items.find((i:any)=>i.entry.id===copy.id);
    expect(restored.reports).toEqual(item.reports);
  } finally { await dest.close(); }
});

test("事务中断不覆盖已有报告、分数和勋章", async ({page}) => {
  await mockChecks(page);
  await page.locator(".review-trigger").click();
  await requestStubReview(page);
  await page.keyboard.press("Escape");
  const before = (await download(page)).items[0];
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function(...args) {
      const result = put.apply(this, args);
      if (this.name === "latest" && Array.isArray(args[1]) && args[1][0] === 1)
        this.transaction.abort();
      return result;
    };
  });
  await page.locator(".review-repeat").click();
  const dialog=page.locator(".oe-dialog");
  await dialog.getByText("幼师",{exact:true}).click();
  await dialog.locator(".oe-main").click();
  await dialog.getByRole("button",{name:"查看报告"}).waitFor();
  await page.keyboard.press("Escape");
  await expect(page.locator(".notice")).toContainText("未能保存");
  await page.reload();
  const after = (await download(page)).items[0];
  expect(after.data.scores).toEqual(before.data.scores);
  expect(after.data.medals).toEqual(before.data.medals);
  expect(after.reports).toEqual(before.reports);
});
