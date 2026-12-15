import { test, expect, type Page } from "@playwright/test";
import sample from "./fixtures/extended.json" with { type: "json" };
import { readLibrary } from "./library";

const key = "diyjobresume.docs.v1";
const title = (page:Page) => page.getByLabel("简历名称", {exact:true});
const items = ["first","second"].map((id,i) => ({
  id, name:id, doc:{...sample,name:id}, updatedAt:123+i,
}));
const original = JSON.stringify({activeId:"second",items});
async function seed(page:Page, raw = original, storageKey = key) {
  await page.addInitScript(({raw,storageKey}) => {
    if (!localStorage.getItem(storageKey)) localStorage.setItem(storageKey,raw);
  }, {raw,storageKey});
}
test("migrate once, preserve order, active ID, pictures, and legacy bytes", async ({page})=>{
  await seed(page);
  await page.goto("/");
  await expect(title(page)).toHaveValue("second");
  const lib = await readLibrary(page);
  expect(lib.items.map(x=>x.id)).toEqual(["first","second"]);
  expect(lib.items[0].updatedAt).toBe(123);
  expect(lib.items[0].doc.pictures).toEqual(sample.pictures);
  await title(page).fill("更新");
  await expect.poll(async()=> (await readLibrary(page)).items[1].name).toBe("更新");
  await page.reload();
  await expect(title(page)).toHaveValue("更新");
  expect(await page.evaluate(k=>localStorage.getItem(k),key)).toBe(original);
  expect((await readLibrary(page)).items[0]).toEqual(lib.items[0]);
});
test("legacy single resume survives reload",async({page})=>{
  await seed(page,JSON.stringify(items[0].doc),"diyjobresume.document.v2");
  await page.goto("/");
  await expect(title(page)).toHaveValue("first");
  const id=(await readLibrary(page)).activeId;
  await page.reload();
  await expect(title(page)).toHaveValue("first");
  expect((await readLibrary(page)).activeId).toBe(id);
});
test("aborted migration retries without partial records",async({page})=>{
  await seed(page);
  await page.addInitScript(()=>{
    if(sessionStorage.getItem("failed"))return;
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      if(this.name==="index"){
        sessionStorage.setItem("failed","1");
        throw new DOMException("full","QuotaExceededError");
      }
      return put.apply(this,args);
    };
  });
  await page.goto("/");
  await expect(page.getByText("暂时无法打开本机简历库")).toBeVisible();
  expect(await page.evaluate(k=>localStorage.getItem(k),key)).toBe(original);
  await page.reload();
  await expect(title(page)).toHaveValue("second");
  expect((await readLibrary(page)).items).toHaveLength(2);
});
test("unreadable legacy data is never replaced by a sample",async({page})=>{
  await seed(page,"{broken");
  await page.goto("/");
  await expect(page.getByText("暂时无法打开本机简历库")).toBeVisible();
  expect(await page.evaluate(k=>localStorage.getItem(k),key)).toBe("{broken");
});
test("disabled IndexedDB never opens an outdated localStorage copy for editing", async({page})=>{
  await seed(page);
  await page.goto("/");
  await title(page).fill("新版");
  await expect.poll(async()=> (await readLibrary(page)).items[1].name).toBe("新版");
  await page.addInitScript(()=> {
    if (!sessionStorage.getItem("blocked")) {
      sessionStorage.setItem("blocked","1");
      Object.defineProperty(window,"indexedDB",{value:undefined});
    }
  });
  await page.reload();
  await expect(page.getByText("暂时无法打开本机简历库")).toBeVisible();
  await expect(title(page)).toHaveCount(0);
  await page.reload();
  await expect(title(page)).toHaveValue("新版");
});
test("failed write keeps last committed draft and lets user retry",async({page})=>{
  await seed(page);
  await page.goto("/");
  await title(page).waitFor();
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      if(this.name==="index"){
        IDBObjectStore.prototype.put=put;
        throw new DOMException("full","QuotaExceededError");
      }
      return put.apply(this,args);
    };
  });
  await title(page).fill("待保存");
  await expect(page.locator(".save-state")).toContainText("保存失败");
  expect((await readLibrary(page)).items[1].name).toBe("second");
  await title(page).fill("重试成功");
  await expect.poll(async()=> (await readLibrary(page)).items[1].name).toBe("重试成功");
});
test("version one text and image are copied with original bytes intact",async({page})=>{
  const image="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=";
  const raw=JSON.stringify({version:1,name:"初版",blocks:[{kind:"header",title:"测试姓名"},{kind:"image",image}]});
  await seed(page,raw,"diyjobresume.document.v1");
  await page.goto("/");
  await expect(title(page)).toHaveValue("初版");
  const {doc}=(await readLibrary(page)).items[0];
  expect(doc.lines[0].text).toBe("测试姓名");
  expect(doc.pictures[0].src).toBe(image);
  expect(await page.evaluate(()=>localStorage.getItem("diyjobresume.document.v1"))).toBe(raw);
});
test("concurrent edits to distinct drafts both survive",async({page,context})=>{
  await seed(page);
  await page.goto("/");
  await expect(title(page)).toHaveValue("second");
  const other=await context.newPage();
  await other.goto("/");
  await other.getByRole("button",{name:"我的简历",exact:true}).click();
  await other.getByRole("menuitemradio",{name:"first"}).click();
  await expect(title(other)).toHaveValue("first");
  await Promise.all([title(page).fill("乙"),title(other).fill("甲")]);
  await expect.poll(async()=> (await readLibrary(page)).items.map(x=>x.name)).toEqual(["甲","乙"]);
});
