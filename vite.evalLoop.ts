import type { Plugin } from "vite";
import { audit } from "./scripts/loop-quality";
import { randomUUID, createHash } from "node:crypto";
import { mkdir, writeFile, rename } from "node:fs/promises";
import { resolve } from "node:path";

const json = (v: unknown) => JSON.stringify(v, null, 2) + "\n";
const hash = (v: string) => createHash("sha256").update(v).digest("hex");

export async function archive(root: string, payload: any) {
  const { input, scoring, report, calls, tasks } = payload;
  if (
    !Array.isArray(input?.facts?.entries) ||
    !input.target ||
    !Array.isArray(input.rows) ||
    !Array.isArray(scoring?.groups) ||
    !Array.isArray(calls) ||
    !Array.isArray(tasks) ||
    !Array.isArray(report?.checks)
  )
    throw Error("invalid report");
  const id =
    new Date().toISOString().replace(/[:.]/g, "-") + "-" + randomUUID();
  const base = resolve(root, "eval-reports");
  const dir = resolve(base, "runs", id);
  const meta = {
    schema: 2,
    id,
    mode: input.mode,
    total: scoring.total,
    raw: scoring.raw,
    inputHash: hash(json([input.facts, input.target, input.jd, input.mode])),
    calls: calls.length,
    blockers: report.blockers,
    pending: input.pending,
  };
  const files = {
    manifest: meta,
    input,
    scoring,
    report,
    prompts: calls.map(({ instruction, input }: any, index: number) => ({
      index,
      instruction,
      input,
    })),
    responses: calls.map(({ content }: any, index: number) => ({
      index,
      content,
    })),
    trace: {
      elapsedMs: payload.elapsedMs,
      tasks,
      calls: calls.map(({ model, status, ms, tokens }: any, index: number) => ({
        index,
        model,
        status,
        ms,
        tokens,
      })),
    },
  };
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const write = (name: string, data: string) =>
    writeFile(resolve(dir, name), data, { flag: "wx", mode: 0o600 });
  for (const [name, value] of Object.entries(files))
    await write(name + ".json", json(value));
  await write("quality.json", json(audit(files)));
  const html = json({
    meta,
    narrative: report.narrative,
    dimensions: report.readings,
    notes: report.notes,
    groups: scoring.groups,
  })
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  await write(
    "report.html",
    '<!doctype html><meta charset=utf-8><meta http-equiv="Content-Security-Policy" content="default-src \'none\';style-src \'unsafe-inline\'"><title>Omni-Eval Loop</title><pre style="white-space:pre-wrap;max-width:90ch;margin:auto">' +
      html +
      "</pre>",
  );
  await write("complete.json", json(meta));
  const tmp = resolve(base, id + ".tmp");
  await writeFile(tmp, json(meta), { mode: 0o600 });
  await rename(tmp, resolve(base, "latest.json"));
  return id;
}

export function evalLoop(): Plugin {
  const enabled = process.env.npm_lifecycle_event === "dev:loop";
  return {
    name: "omni-eval-loop",
    apply: "serve",
    config: () => ({
      define: { "import.meta.env.OMNI_LOOP": JSON.stringify(enabled) },
    }),
    configureServer(server) {
      if (!enabled) return;
      server.middlewares.use(async (req, res, next) => {
        if (req.url !== "/__eval_loop") return next();
        const addr = server.httpServer?.address();
        const host =
          addr && typeof addr !== "string" ? "127.0.0.1:" + addr.port : "";
        if (
          !host ||
          req.socket.remoteAddress !== "127.0.0.1" ||
          req.headers.host !== host ||
          req.headers.origin !== "http://" + host ||
          req.method !== "POST" ||
          req.headers["content-type"] !== "application/json"
        )
          return res.writeHead(403).end();
        try {
          let size = 0;
          const chunks: Buffer[] = [];
          for await (const chunk of req) {
            if ((size += chunk.length) > 8 * 1024 * 1024)
              return res.writeHead(413).end();
            chunks.push(chunk);
          }
          const id = await archive(
            server.config.root,
            JSON.parse(Buffer.concat(chunks).toString()),
          );
          server.config.logger.info("[Omni-Eval Loop] eval-reports/runs/" + id);
          res.writeHead(201).end(id);
        } catch {
          res.writeHead(400).end();
        }
      });
    },
  };
}
