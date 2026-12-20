import { it, expect, vi, afterEach } from "vitest";
import { updatedLog, recordDiagnostic, diagnostic } from "./diagnostics";
it("最终批注回填同次评分，日志不接收自由文本",()=>{
  const log=diagnostic([],"PDF","结束",25,false,{work:[[1,2,1]]});
  const next={...log,trace:{...log.trace!,funnel:[9,8,7,6,1,5],projects:[["private" as any]]}};
  const result=updatedLog(next,updatedLog(log,"[]"));
  expect(result).not.toContain("private");
  expect(JSON.parse(result)).toHaveLength(1);
  expect(JSON.parse(result)[0].trace.funnel.at(-1)).toBe(5);
});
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
