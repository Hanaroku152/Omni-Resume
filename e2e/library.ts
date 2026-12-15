import type { Page } from "@playwright/test";

export function readLibrary(page: Page) {
  return page.evaluate(() => new Promise<{activeId:string;items:any[]}>((resolve,reject) => {
    const open = indexedDB.open("omni.resume.library");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(["index","drafts"]);
      const meta = tx.objectStore("index").get("library");
      const rows = tx.objectStore("drafts").getAll();
      tx.onabort = () => reject(tx.error);
      tx.oncomplete = () => {
        db.close();
        const {activeId, ids} = meta.result;
        resolve({activeId, items:ids.map((id:string)=>rows.result.find(row=>row.id===id))});
      };
    };
  }));
}

export async function replaceLibrary(page: Page, library: Awaited<ReturnType<typeof readLibrary>>) {
  await page.evaluate(items => new Promise<void>((resolve,reject) => {
    const open = indexedDB.open("omni.resume.library");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("drafts", "readwrite");
      for (const item of items) tx.objectStore("drafts").put(item);
      tx.onabort = () => reject(tx.error);
      tx.oncomplete = () => { db.close(); resolve(); };
    };
  }), library.items);
}
