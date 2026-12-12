import { expect, it, vi } from "vitest";
import { initialResume } from "./flow";
import { writeResumeFile } from "./resumeFiles";

it("writes a stable editable JSON file and skips an unchanged save", async () => {
  const expected = initialResume();
  let disk = "";
  let draft = "";
  const handle = {
    name: "resume.json",
    getFile: async () => new File([disk], "resume.json"),
    createWritable: vi.fn(async () => ({
      write: async (value: string) => { draft = value; },
      close: async () => { disk = draft; },
      abort: async () => {},
    })),
  };
  const base = await writeResumeFile(handle, expected, "");
  expect(JSON.parse(disk)).toEqual(expected);
  expect(disk.endsWith("\n")).toBe(true);
  await writeResumeFile(handle, expected, base);
  expect(handle.createWritable).toHaveBeenCalledTimes(1);
});

it("rejects a changed file before and during a save", async () => {
  let disk = "prior";
  const writer = {
    write: vi.fn(async () => { disk = "external edit"; }),
    close: vi.fn(async () => {}),
    abort: vi.fn(async () => {}),
  };
  const handle = {
    name: "resume.json",
    getFile: async () => new File([disk], "resume.json"),
    createWritable: vi.fn(async () => writer),
  };
  const doc = initialResume();
  await expect(writeResumeFile(handle, doc, "older")).rejects.toThrow("文件已更新");
  expect(handle.createWritable).not.toHaveBeenCalled();
  await expect(writeResumeFile(handle, doc, "prior")).rejects.toThrow("文件已更新");
  expect(writer.abort).toHaveBeenCalledOnce();
  expect(writer.close).not.toHaveBeenCalled();
  expect(disk).toBe("external edit");
});
