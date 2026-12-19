import {medalId,type Medal} from "./achievements/catalog";
export {medalId};

export const medalKey = (id: string) => "omni.medals.v1." + id;
type Item = Pick<Medal, "symbol" | "rare" | "earned" | "upgrade" | "name"> & {
  count?: number;
  max?: number;
};
export type Wall = {
  time: number;
  sample: boolean;
  items: Item[];
  unread: string[];
  known: string[];
};

export function readMedals(id: string): Wall | null {
  try {
    const data = JSON.parse(localStorage.getItem(medalKey(id)) || "null");
    return validWall(data) ? data : null;
  } catch {
    return null;
  }
}
export function validWall(data: any): data is Wall {
  if (
    !data ||
    !Number.isFinite(data.time) ||
    !Array.isArray(data.items) ||
    !Array.isArray(data.unread) ||
    !Array.isArray(data.known)
  )
    return false;
  if (
    !data.items.every(
      (m: Item) =>
        m &&
        typeof m.symbol === "string" &&
        typeof m.name === "string" &&
        typeof m.rare === "boolean" &&
        Number.isFinite(m.earned) &&
        (!m.upgrade || typeof m.upgrade === "string"),
    )
  )
    return false;
  return [...data.unread, ...data.known].every((k) => typeof k === "string");
}
export function update(id: string, data: Wall | null) {
  try {
    if (data) localStorage.setItem(medalKey(id), JSON.stringify(data));
    else localStorage.removeItem(medalKey(id));
    window.dispatchEvent(new CustomEvent("omni-medals", { detail: id }));
    return true;
  } catch {
    return false;
  }
}
export const clearMedals = (id: string) => update(id, null);
export function markSeen(id: string) {
  const wall = readMedals(id);
  if (wall?.unread.length) update(id, { ...wall, unread: [] });
}
export function saveMedals(id: string, medals: Medal[], sample: boolean) {
  return update(id, nextWall(readMedals(id), medals, sample));
}
export function nextWall(
  prev: Wall | null,
  medals: Medal[],
  sample: boolean,
): Wall {
  const prior = prev?.sample === sample ? prev : null;
  // Store only award metadata. Never persist the supporting resume excerpts.
  const items = medals.map(
    ({ symbol, rare, earned, upgrade, name, occurrences, max }) => ({
      max,
      count: occurrences?.length,
      symbol,
      rare,
      earned,
      upgrade,
      name,
    }),
  );
  const keys = items.map(medalId);
  const unread = keys.filter(
    (k) => !prior?.known.includes(k) || prior.unread.includes(k),
  );
  const known = [...new Set([...(prior?.known || []), ...keys])];
  return { time: Date.now(), sample, items, known, unread };
}
