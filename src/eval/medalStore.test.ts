import { afterEach, it, expect, vi } from "vitest";
import {
  saveMedals,
  readMedals,
  markSeen,
  medalKey,
  clearMedals,
} from "./medalStore";
import type { Medal } from "./medals";

afterEach(() => vi.unstubAllGlobals());
it("勋章按简历隔离，不保留证据原文，只提示首次获得或升级", () => {
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => data.get(key),
    setItem: (k: string, v: string) => data.set(k, v),
    removeItem: (k: string) => data.delete(k),
  });
  vi.stubGlobal("window", new EventTarget());
  const medal: Medal = {
    symbol: "star",
    name: "人气开源",
    earned: 1,
    max: 1,
    reason: "私有经历原文",
    rare: false,
    progress: 680,
    upgrade: "还差 320 Stars",
  };
  expect(saveMedals("a", [medal], true)).toBe(true);
  expect(readMedals("b")).toBeNull();
  expect(data.get(medalKey("a"))).not.toContain(medal.reason);
  expect(readMedals("a")?.unread).toHaveLength(1);
  markSeen("a");
  saveMedals("a", [medal], true);
  expect(readMedals("a")?.unread).toEqual([]);
  saveMedals("a", [medal], false);
  expect(readMedals("a")?.unread).toHaveLength(1);
  markSeen("a");
  saveMedals(
    "a",
    [{ ...medal, rare: true, name: "高星项目", earned: 2.5 }],
    false,
  );
  expect(readMedals("a")?.unread).toEqual(["star1"]);
  saveMedals("a", [], false);
  expect(readMedals("a")?.items).toEqual([]);
  clearMedals("a");
  expect(readMedals("a")).toBeNull();
});
