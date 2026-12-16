import { it, expect, vi, afterEach } from "vitest";
import { updatedLog, recordDiagnostic, diagnostic } from "./diagnostics";
afterEach(() => vi.unstubAllGlobals());
it("仅保留七天内二十次，丢弃自由字段和旧记录中的敏感内容", () => {
  const entry = diagnostic(
    [
      {
        id: "private-data",
        title: "private-data",
        state: "失败",
        reason: "private-data",
        ms: 23,
        reuse: 0,
      },
    ],
    "PDF",
    "结束",
    54,
  );
  let stored = updatedLog(
    { ...entry, time: new Date(Date.now() - 8 * 86400000).toISOString() },
    "[]",
  );
  expect(JSON.parse(stored)).toEqual([]);
  stored = updatedLog(
    entry,
    JSON.stringify([{ ...entry, secret: "private-data" }]),
  );
  expect(stored).not.toContain("private-data");
  for (let i = 0; i < 23; i++) stored = updatedLog({ ...entry, ms: i }, stored);
  expect(JSON.parse(stored)).toHaveLength(20);
  expect(JSON.parse(stored)[0].ms).toBe(22);
});
it("公网静默写入站点目录，不发请求", async () => {
  const write = vi.fn(),
    fetch = vi.fn();
  const folder = {
    getFileHandle: async () => ({
      getFile: async () => ({ text: async () => "[]" }),
      createWritable: async () => ({ write, close: vi.fn() }),
    }),
  };
  vi.stubGlobal("location", { hostname: "example.com" });
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("navigator", {
    storage: {
      getDirectory: async () => ({ getDirectoryHandle: async () => folder }),
    },
  });
  await recordDiagnostic(diagnostic([], "编辑器", "结束", 10));
  expect(fetch).not.toHaveBeenCalled();
  expect(write).toHaveBeenCalledOnce();
});
it("存储被禁用时评测可以继续", async () => {
  vi.stubGlobal("localStorage", undefined);
  vi.stubGlobal("navigator", undefined);
  await expect(
    recordDiagnostic(diagnostic([], "编辑器", "停止", 100)),
  ).resolves.toBeUndefined();
});
