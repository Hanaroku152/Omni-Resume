import { createHash, randomUUID } from "node:crypto";
import { lstat, readFile, readdir, rename, unlink, writeFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import type { Plugin } from "vite";

const endpoint = "/__resume-folder";
const maxBytes = 22_000_000;
const isResumeName = (name: string) =>
  !name.startsWith(".") && /^[^/\\:\u0000]+\.json$/i.test(name);
const versionOf = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

export function resumeFolder(root: string): Plugin {
  const writes = new Set<string>();
  const send = (res: ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(body));
  };

  async function read(path: string) {
    const stat = await lstat(path);
    if (!stat.isFile() || stat.size > maxBytes) throw new Error("invalid file");
    return readFile(path);
  }

  async function serve(req: IncomingMessage, res: ServerResponse, url: URL) {
    const name = url.searchParams.get("file");
    if (req.method === "GET" && name === null) {
      const entries = await readdir(root, { withFileTypes: true }).catch((error) => {
        if (error.code === "ENOENT") return [];
        throw error;
      });
      return send(res, 200, {
        files: entries.filter((entry) => entry.isFile() && isResumeName(entry.name))
          .map((entry) => entry.name).sort((a, b) => a.localeCompare(b)),
      });
    }
    if (!name || !isResumeName(name)) return send(res, 400, { error: "无效的简历文件名。" });
    const path = join(root, name);
    if (req.method === "GET") {
      const data = await read(path);
      return send(res, 200, { text: data.toString("utf8"), version: versionOf(data) });
    }
    if (req.method !== "PUT") return send(res, 405, { error: "不支持此文件操作。" });
    if (writes.has(path)) return send(res, 409, { error: "文件正在保存，请稍后重试。" });
    const baseline = req.headers["if-match"];
    if (typeof baseline !== "string" || !/^"[a-f0-9]{64}"$/.test(baseline))
      return send(res, 428, { error: "请先打开磁盘文件。" });
    writes.add(path);
    const temporary = join(root, "." + randomUUID() + ".tmp");
    try {
      const chunks: Buffer[] = [];
      let length = 0;
      for await (const chunk of req) {
        length += chunk.length;
        if (length > maxBytes) return send(res, 413, { error: "文件过大。" });
        chunks.push(chunk);
      }
      const data = Buffer.concat(chunks);
      try {
        const doc = JSON.parse(data.toString("utf8"));
        if (doc?.version !== 2 || !Array.isArray(doc.lines)) throw new Error();
      } catch {
        return send(res, 400, { error: "这不是有效的简历 JSON。" });
      }
      await writeFile(temporary, data, { flag: "wx" });
      if ('"' + versionOf(await read(path)) + '"' !== baseline)
        return send(res, 409, { error: "磁盘上的简历有新版本，请先重新打开。" });
      await rename(temporary, path);
      return send(res, 200, { version: versionOf(data) });
    } finally {
      writes.delete(path);
      await unlink(temporary).catch(() => {});
    }
  }

  const middleware = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = new URL(req.url || "/", "http://localhost");
    if (url.pathname !== endpoint) return next();
    const host = req.headers.host || "";
    const origin = req.headers.origin;
    const site = req.headers["sec-fetch-site"];
    if (
      !/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host) ||
      !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress || "") ||
      (origin && origin !== "http://" + host && origin !== "https://" + host) ||
      (site && site !== "same-origin" && site !== "none")
    ) return send(res, 403, { error: "只能从本机编辑器读取简历文件夹。" });
    void serve(req, res, url).catch(() => {
      if (!res.headersSent) send(res, 404, { error: "无法读取或保存这个简历文件。" });
    });
  };
  return {
    name: "resume-folder",
    configureServer(server) { server.middlewares.use(middleware); },
    configurePreviewServer(server) { server.middlewares.use(middleware); },
  };
}
