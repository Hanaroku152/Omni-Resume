import { DOCS_KEY, loadLibrary, mergeDrafts, normalizeEntry, settleLegacyTurns } from "./docs";
import type { DocEntry, DocLibrary } from "./docs";
import { OLD_KEY, STORAGE_KEY } from "./flow";

const database = "omni.resume.library";
export const changeKey = database + ".revision";
type Index = { revision: number; activeId: string; ids: string[] };
type State = { library: DocLibrary; revision: number };

function connect(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(database, 1);
    let blocked = false;
    request.onblocked = () => { blocked = true; reject(new Error("blocked")); };
    request.onerror = () => reject(request.error);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("index");
      request.result.createObjectStore("drafts", { keyPath: "id" });
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      if (blocked) db.close();
      else resolve(db);
    };
  });
}

function validate({ items, activeId }: DocLibrary) {
  const ids = items.map(item => item.id);
  if (new Set(ids).size !== ids.length || !ids.includes(activeId))
    throw new Error("Invalid draft index");
  return ids;
}

// Compare and update inside one transaction. A request succeeding is not a commit.
function transact(db: IDBDatabase, base?: State, update?: (latest: DocLibrary) => DocLibrary) {
  const writing = !base || !!update;
  return new Promise<State & { notice: string }>((resolve, reject) => {
    const tx = db.transaction(["index", "drafts"], writing ? "readwrite" : "readonly");
    const index = tx.objectStore("index"), drafts = tx.objectStore("drafts");
    let result: State & { notice: string };
    let failure: unknown;
    tx.onabort = () => reject(failure ?? tx.error);
    tx.oncomplete = () => resolve(result);
    function guard(run: () => void) {
      try { run(); } catch (error) { failure = error; tx.abort(); }
    }
    function finish(latest: DocLibrary, revision: number, notice = "") {
      const library = update ? update(latest) : latest;
      if (update || !revision) {
        const ids = validate(library);
        const previous = new Map(revision ? latest.items.map(item => [item.id, item]) : []);
        for (const item of library.items) {
          if (previous.get(item.id) !== item) drafts.put(item);
          previous.delete(item.id);
        }
        for (const id of previous.keys()) drafts.delete(id);
        index.put({ ids, activeId: library.activeId, revision: ++revision }, "library");
      }
      result = { library, revision, notice };
    }
    const request = index.get("library");
    request.onsuccess = () => guard(() => {
      const meta: Index | undefined = request.result;
      if (meta && base && meta.revision === base.revision) {
        finish(base.library, base.revision);
        return;
      }
      const rows = drafts.getAll();
      rows.onsuccess = () => guard(() => {
        if (!meta) {
          // Never seed an empty demo over a missing index or an unreadable source.
          if (base || rows.result.length || localStorage.getItem(changeKey))
            throw new Error("Missing draft index");
          for (const key of [DOCS_KEY, STORAGE_KEY, OLD_KEY]) localStorage.getItem(key);
          const legacy = loadLibrary(false);
          if (legacy.unreadable) throw new Error("Unreadable legacy library");
          finish(legacy.library, 0, legacy.notice);
          return;
        }
        const entries = new Map<string, DocEntry>(rows.result.map(row => [row.id, row]));
        if (entries.size !== meta.ids.length || !Number.isSafeInteger(meta.revision) || meta.revision < 1)
          throw new Error("Incomplete draft library");
        const items = meta.ids.map(id => {
          const entry = normalizeEntry(entries.get(id));
          if (!entry || entry.id !== id) throw new Error("Unreadable draft");
          return entry;
        });
        const library = { activeId: meta.activeId, items };
        validate(library);
        finish(library, meta.revision);
      });
    });
  });
}

export async function openDraftStore() {
  const db = await connect();
  let state: State & { notice: string };
  try { state = await transact(db); }
  catch (error) { db.close(); throw error; }
  settleLegacyTurns(state.library.items);
  const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel(database) : null;
  function signal() {
    try { localStorage.setItem(changeKey, String(state.revision)); } catch { /* quota */ }
    channel?.postMessage(state.revision);
  }
  signal();
  async function write(update: (latest: DocLibrary) => DocLibrary) {
    state = await transact(db, state, update);
    signal();
    return state.library.items;
  }
  return {
    ...state,
    async append(copies: DocEntry[]) {
      return write(latest => {
        if (latest !== state.library) throw new Error("其他页面更新了简历，请刷新后再恢复。");
        return {...latest, items:[...latest.items,...copies]};
      });
    },
    async commit(next: DocLibrary) {
      const base = state.library;
      return write(latest => latest === base ? next : mergeDrafts(base, base, next, latest));
    },
    async refresh(id: string, copy?: DocEntry) {
      const items = await write(latest => ({
        activeId: copy?.id ?? latest.items.find(item => item.id === id)?.id ?? latest.items[0].id,
        items: copy ? [copy, ...latest.items] : latest.items,
      }));
      return { items, target: items.find(item => item.id === state.library.activeId)! };
    },
    async external() {
      const remote = await transact(db, state);
      return remote.revision > state.revision ? remote : null;
    },
    subscribe(check: () => void) {
      const storage = (event: StorageEvent) => {
        if (!event.key || event.key === changeKey) check();
      };
      window.addEventListener("storage", storage);
      window.addEventListener("focus", check);
      channel?.addEventListener("message", check);
      return () => {
        window.removeEventListener("storage", storage);
        window.removeEventListener("focus", check);
        channel?.removeEventListener("message", check);
      };
    },
  };
}
