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
