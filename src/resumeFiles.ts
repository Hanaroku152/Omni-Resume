import { readResume, type Resume } from "./flow";

export interface ResumeFileHandle {
  name: string;
  getFile(): Promise<File>;
  createWritable(options?: { mode?: "exclusive" }): Promise<{
    write(data: string): Promise<void>;
    close(): Promise<void>;
    abort(): Promise<void>;
  }>;
}

const folderEndpoint = "./__resume-folder";

export async function listResumeFolder(): Promise<string[] | null> {
  if (!["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)) return null;
  const response = await fetch(folderEndpoint);
  if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) return null;
  const data = await response.json();
  return Array.isArray(data.files) ? data.files : null;
}

export class FolderResumeFile implements ResumeFileHandle {
  version = "";
  private readonly url: string;

  constructor(readonly name: string) {
    this.url = folderEndpoint + "?" + new URLSearchParams({ file: name });
  }

  async getFile() {
    const response = await fetch(this.url);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    this.version = data.version;
    return new File([data.text], this.name);
  }

  async createWritable() {
    const version = this.version;
    let next = "";
    return {
      write: async (data: string) => { next = data; },
      close: async () => {
        const response = await fetch(this.url, {
          method: "PUT",
          headers: { "Content-Type": "application/json", "If-Match": '"' + version + '"' },
          body: next,
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        this.version = data.version;
      },
      abort: async () => {},
    };
  }
}

const resumeFileType = {
  description: "可编辑简历",
  accept: { "application/json": [".json"] },
};

export const resumeFilePicker = globalThis as typeof globalThis & {
  showOpenFilePicker?(options: { types: typeof resumeFileType[] }): Promise<ResumeFileHandle[]>;
  showSaveFilePicker?(options: {
    types: typeof resumeFileType[];
    suggestedName: string;
  }): Promise<ResumeFileHandle>;
};

export async function openResumeFile() {
  const [handle] = await resumeFilePicker.showOpenFilePicker!({ types: [resumeFileType] });
  const base = await resumeFileText(handle);
  return { handle, base, doc: readResume(JSON.parse(base)) };
}

export async function pickResumeFile(name: string) {
  return resumeFilePicker.showSaveFilePicker!({
    types: [resumeFileType],
    suggestedName: name + ".json",
  });
}

export async function resumeFileText(handle: ResumeFileHandle) {
  const file = await handle.getFile();
  if (file.size > 22_000_000) throw new Error("文件过大。");
  return file.text();
}

export async function writeResumeFile(handle: ResumeFileHandle, doc: Resume, base: string) {
  const output = JSON.stringify(doc, null, 2) + "\n";
  if (new Blob([output]).size > 22_000_000) throw new Error("文件过大。");
  const verify = async () => {
    if ((await resumeFileText(handle)) !== base)
      throw new Error("磁盘上的文件已更新。请先另存当前编辑，再打开更新后的文件核对改动。");
  };
  await verify();
  if (output === base) return base;
  const writer = await handle.createWritable({ mode: "exclusive" });
  try {
    await writer.write(output);
    await verify();
    await writer.close();
  } catch (error) {
    await writer.abort().catch(() => {});
    throw error;
  }
  return output;
}
