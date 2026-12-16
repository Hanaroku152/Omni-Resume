import type { Settings } from "./models";

export type ReviewProfile = { settings: Settings; mode: string };
type SavedProfile = ReviewProfile & { version?: number };

// Older profiles didn't distinguish a default pair from a deliberate selection.
// Only upgrade the exact factory pair. Keep the vision credentials dormant.
export function restoredSettings({version, settings}: SavedProfile): Settings {
  const { text, vision } = settings;
  if (version === undefined && settings.shared === false &&
      text.baseUrl === "https://api.deepseek.com/v1" && text.model === "deepseek-flash" &&
      vision.baseUrl === "https://api.minimax.cn/v1" && vision.model === "MiniMax-M4") {
    return { ...settings, shared: true };
  }
  return settings;
}
type Stored = { key: CryptoKey; iv: Uint8Array<ArrayBuffer>; ciphertext: ArrayBuffer };

// Browser-profile convenience only. Same-origin code can use this key.
async function record(op: "get" | "put" | "delete", value?: Stored) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("omni.review.device", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("profiles");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<Stored | undefined>((resolve, reject) => {
      const tx = db.transaction("profiles", op === "get" ? "readonly" : "readwrite");
      const store = tx.objectStore("profiles");
      const req = op === "get" ? store.get("review") :
        op === "delete" ? store.delete("review") : store.put(value, "review");
      tx.oncomplete = () => resolve(op === "get" ? req.result : undefined);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function saveProfile(profile: ReviewProfile) {
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify({...profile, version: 2}))
  );
  await record("put", { key, iv, ciphertext });
}

export async function loadProfile(): Promise<(ReviewProfile & { needsMigration: boolean }) | undefined> {
  const stored = await record("get");
  if (!stored) return;
  const { key, iv, ciphertext } = stored;
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
  const profile: SavedProfile = JSON.parse(new TextDecoder().decode(plain));
  const settings = restoredSettings(profile);
  return { mode: profile.mode, settings, needsMigration: settings !== profile.settings };
}

export const forgetProfile = () => record("delete");
