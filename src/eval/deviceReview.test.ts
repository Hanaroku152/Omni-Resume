import { expect, it } from "vitest";
import { restoredSettings } from "./deviceReview";

const legacy = {
  mode: "full",
  settings: {
    shared: false,
    text: { baseUrl: "https://api.deepseek.com/v1", model: "deepseek-flash", apiKey: "text" },
    vision: { baseUrl: "https://api.minimax.cn/v1", model: "MiniMax-M4", apiKey: "vision" },
  },
};

it("only switches the legacy default pair, keeping both credentials intact", () => {
  expect(restoredSettings(legacy)).toEqual({ ...legacy.settings, shared: true });
  expect(legacy.settings.shared).toBe(false);
  for (const version of [2, 3]) {
    expect(restoredSettings({ ...legacy, version })).toBe(legacy.settings);
  }
});

it("leaves explicitly shared settings and custom models or endpoints untouched", () => {
  const shared = { ...legacy.settings, shared: true };
  expect(restoredSettings({ ...legacy, settings: shared })).toBe(shared);
  for (const slot of ["text", "vision"] as const) {
    for (const change of [{ model: "custom" }, { baseUrl: "https://proxy.invalid/v1" }]) {
      const settings = { ...legacy.settings, [slot]: { ...legacy.settings[slot], ...change } };
      expect(restoredSettings({ ...legacy, settings })).toBe(settings);
    }
  }
});
