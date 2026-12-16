import type { Plugin, ViteDevServer, PreviewServer } from "vite";
import { mkdir, readFile, writeFile, rename, lstat } from "node:fs/promises";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { safeLog, updatedLog } from "./src/eval/diagnostics";

export function diagnosticFile(): Plugin {
  const dir = resolve(
    process.env.OMNI_TEST_LOGS === "1" ? "test-results/logs" : "logs",
  );
  const file = resolve(dir, "omni-eval.json");
  let queue = Promise.resolve();
  function install(server: ViteDevServer | PreviewServer) {
    server.middlewares.use("/__omni-diagnostics", async (req, res) => {
      const end = (status: number) => {
        res.writeHead(status, { "Cache-Control": "no-store" });
        res.end();
      };
      const host = req.headers.host ?? "";
      if (
        req.method !== "POST" ||
        !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
          req.socket.remoteAddress ?? "",
        ) ||
        !/^(?:localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) ||
        !["http://" + host, "https://" + host].includes(
          req.headers.origin ?? "",
        ) ||
        req.headers["content-type"] !== "application/json"
      )
        return end(403);
      try {
        let body = "";
        req.setEncoding("utf8");
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 65536) return end(413);
        }
        const entry = safeLog(JSON.parse(body));
        if (!entry) return end(400);
        const save = queue.then(async () => {
          await mkdir(dir, { recursive: true });
          if (!(await lstat(dir)).isDirectory()) throw Error();
          let old = "[]";
          try {
            const stat = await lstat(file);
            if (!stat.isFile() || stat.size > 4000000) throw Error();
            old = await readFile(file, "utf8");
          } catch (e) {
            if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
          }
          const temp = resolve(dir, randomUUID() + ".tmp");
          await writeFile(temp, updatedLog(entry, old), {
            flag: "wx",
            mode: 0o600,
          });
          await rename(temp, file);
        });
        queue = save.catch(() => {});
        await save;
        end(204);
      } catch {
        end(400);
      }
    });
  }
  return {
    name: "local-review-diagnostics",
    configureServer: install,
    configurePreviewServer: install,
  };
}
