import type { Session } from "./ReviewPanel";
import { createReviewState } from "./reviewState";

type Live = Session & { stamp: string };
type Saved = Omit<Live, "progress" | "cache" | "synthesis" | "notes">;

// String keys hold the latest report (including legacy records) or a pointer.
// Compound keys scope each immutable assessment to its own resume.
export async function access<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore, finish: (value:T)=>void)=>void) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("omni.editor.reports", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("latest");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction("latest", mode);
      let result: T;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error);
      run(tx.objectStore("latest"), value => { result = value; });
    });
  } finally {
    db.close();
  }
}

export function saveReport(id: string, session: Live, reportId?: string) {
  const { report, originals, mode, target, jd, last, score, scorePending, stamp, planning } = session;
  const data: Saved = { report, originals, mode, target, jd, last, score, scorePending, stamp, planning };
  return access<void>("readwrite", store => {
    if (reportId) store.add(data, [id, reportId]);
    store.put(reportId ?? data, id);
  });
}

function latest(store: IDBObjectStore, id: string, finish: (data?:Saved)=>void) {
  const req = store.get(id);
  req.onsuccess = () => {
    if (typeof req.result !== "string") return finish(req.result);
    const entry = store.get([id, req.result]);
    entry.onsuccess = () => finish(entry.result);
  };
}

export function removeReport(id: string, keepLatest = false) {
  return access<void>("readwrite", store => {
    const remove = (saved?: Saved) => {
      store.delete(IDBKeyRange.bound([id], [id, []]));
      if (saved) store.put(saved, id);
      else store.delete(id);
    };
    if (keepLatest) latest(store, id, remove);
    else remove();
  });
}

export function historicalReport(id: string, reportId: string) {
  return access<Saved["report"] | undefined>("readonly", (store, finish) => {
    const req = store.get([id, reportId]);
    req.onsuccess = () => finish(req.result?.report);
  });
}

export async function loadReport(id: string): Promise<Live | undefined> {
  const data = await access<Saved | undefined>("readonly", (store, finish) => latest(store,id,finish));
  if (!data) return;
  const { report, originals, target, jd, mode } = data;
  const notes = report.notes ?? [];
  return { ...data, notes, progress: createReviewState(id, notes, originals, [target, jd, mode]) };
}
