import type { Resume } from "./flow";

export type SnapshotKind = "自动" | "手动" | "冲突保护" | "更新前";
export interface Snapshot {
  id: string;
  time: number;
  docId: string;
  kind: SnapshotKind;
  doc: Resume;
}
export const limit = 20;
const interval = 5 * 60 * 1000;
const storeName = "snapshots";
let connection: Promise<IDBDatabase> | undefined;
function database() {
  if (!connection) {
    connection = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("diyjobresume.history", 1);
      request.onupgradeneeded = () => {
        request.result
          .createObjectStore(storeName, { keyPath: "id" })
          .createIndex("byDoc", "docId");
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          connection = undefined;
        };
        resolve(db);
      };
    }).catch((error) => {
      connection = undefined;
      throw error;
    });
  }
  return connection;
}

// Read and prune within the same transaction so tabs share the retention limit.
async function transact(
  docId: string,
  edit?: (store: IDBObjectStore, rows: Snapshot[]) => void,
) {
  const db = await database();
  return new Promise<Snapshot[]>((resolve, reject) => {
    const tx = db.transaction(storeName, edit ? "readwrite" : "readonly");
    const store = tx.objectStore(storeName);
    const read = store.index("byDoc").getAll(docId);
    let rows: Snapshot[] = [];
    read.onsuccess = () => {
      rows = (read.result as Snapshot[]).sort((a, b) => b.time - a.time);
      edit?.(store, rows);
    };
    tx.oncomplete = () => resolve(rows);
    tx.onabort = () => reject(tx.error || new Error("历史记录不可用"));
  });
}
export const listSnapshots = (docId: string) => transact(docId);
export function snapshot(docId: string, doc: Resume, kind: SnapshotKind) {
  return transact(docId, (store, rows) => {
    const last = rows[0],
      time = Date.now();
    if (kind === "自动" && last && time - last.time < interval) return;
    if (last && JSON.stringify(last.doc) === JSON.stringify(doc)) {
      if (kind === "手动") {
        last.kind = kind;
        last.time = time;
        store.put(last);
      }
      return;
    }
    const row = { id: crypto.randomUUID(), docId, time, kind, doc };
    store.add(row);
    rows.unshift(row);
    for (const expired of rows.splice(limit)) store.delete(expired.id);
  });
}
export function clearSnapshots(docId: string) {
  return transact(docId, (store, rows) =>
    rows.forEach((row) => store.delete(row.id)),
  );
}

// Imported versions always have fresh IDs. add() rejects collisions without replacing anything.
export async function addVersions(rows: Snapshot[]) {
  if (!rows.length) return;
  const db = await database();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    const store = tx.objectStore(storeName);
    try { for (const row of rows) store.add(row); }
    catch (error) { tx.abort(); reject(error); }
  });
}
