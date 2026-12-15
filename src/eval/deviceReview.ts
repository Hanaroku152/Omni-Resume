import type { Settings } from "./models";

export type ReviewProfile = { settings: Settings; mode: string };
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
    { name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(profile))
  );
  await record("put", { key, iv, ciphertext });
}

export async function loadProfile(): Promise<ReviewProfile | undefined> {
  const stored = await record("get");
  if (!stored) return;
  const { key, iv, ciphertext } = stored;
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
  return JSON.parse(new TextDecoder().decode(plain));
}

export const forgetProfile = () => record("delete");
