// Isolate all run files and resume input from the developer's workspace.
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import {
  copyFileSync,
  readdirSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

mkdirSync("test-results", { recursive: true });
const root = mkdtempSync(resolve("test-results", "loop-"));
for (const file of [
  "index.html",
  "package.json",
  "vitest.config.ts",
  "vite.config.ts",
  "vite.localEval.ts",
  "vite.evalLoop.ts",
  "vite.resumeFolder.ts",
  "vite.marks.ts",
])
  copyFileSync(file, resolve(root, file));
for (const dir of ["src", "scripts"]) {
  mkdirSync(resolve(root, dir));
  for (const file of readdirSync(dir, {
    recursive: true,
    withFileTypes: true,
  })) {
    const path = resolve(file.parentPath, file.name);
    const dest = resolve(root, path.slice(process.cwd().length + 1));
    if (file.isDirectory()) mkdirSync(dest, { recursive: true });
    if (file.isFile() && !file.name.includes(".test."))
      copyFileSync(path, dest);
  }
}
process.env.RESUME_FOLDER = resolve(root, "resumes");
process.env.npm_lifecycle_event = "dev:loop";
const server = await createServer({
  root,
  server: {
    host: "127.0.0.1",
    port: 0,
    fs: { allow: [root, resolve("node_modules")] },
  },
  logLevel: "error",
});
let browser;
try {
  await server.listen();
  const origin = server.resolvedUrls.local[0];
  browser = await chromium.launch({
    channel: process.platform === "win32" ? "msedge" : undefined,
  });
  const page = await browser.newPage();
  await page.route("**/*", (route) =>
    route.request().url().startsWith(origin) ? route.continue() : route.abort(),
  );
  await page.goto(origin);
  await page.getByRole("button", { name: "简历评测" }).click();
  const dialog = page.locator(".oe-dialog");
  await dialog.getByText(/Omni-Eval Loop/).waitFor();
  await dialog.getByLabel("评测设置").click();
  await dialog.getByLabel("评测方式").selectOption("local");
  await dialog.getByText("完成", { exact: true }).click();
  const saved = page.waitForResponse((r) => r.url() === origin + "__eval_loop");
  await dialog.locator(".oe-main").click();
  const response = await saved;
  assert.equal(response.status(), 201);
  const id = await response.text();
  const latest = JSON.parse(
    readFileSync(resolve(root, "eval-reports/latest.json"), "utf8"),
  );
  assert.equal(latest.id, id);
  assert.equal(
    (await page.request.get(origin + "eval-reports/latest.json")).status(),
    403,
  );
  assert.equal(
    (await page.request.post(origin + "__eval_loop", { data: {} })).status(),
    403,
  );
  const cli = (...args) =>
    JSON.parse(
      execFileSync(
        process.execPath,
        [
          resolve("node_modules/vite-node/vite-node.mjs"),
          "--config",
          "vitest.config.ts",
          "scripts/eval-loop.ts",
          ...args,
        ],
        { cwd: root, encoding: "utf8" },
      ),
    );
  assert.equal(cli("latest").id, id);
  const quality = JSON.parse(
    readFileSync(
      resolve(root, "eval-reports/runs", id, "quality.json"),
      "utf8",
    ),
  );
  assert.equal(latest.schema, 2);
  assert.deepEqual(cli("audit", id), { id, ...quality });
  assert.deepEqual(cli("suite", "baseline").baselineChanges, []);
  assert.deepEqual(cli("suite").baselineChanges, []);
  assert.deepEqual(cli("replay", id).changes, {});
  assert.deepEqual(cli("compare", id, "latest").changes, {});
  await page.route(origin + "mock/chat/completions", (route) =>
    route.fulfill({
      json: {
        usage: { total_tokens: 19 },
        choices: [
          {
            message: { content: JSON.stringify({ note: "demo@example.org" }) },
          },
        ],
      },
    }),
  );
  const sample = await page.evaluate(async () => {
    const { requestJudge, mask } = await import("/src/eval/judge.ts");
    const { record, clearCalls } = await import("/src/eval/loop.ts");
    clearCalls();
    await requestJudge(
      {
        model: "synthetic",
        apiKey: "private-test-marker",
        baseUrl: location.origin + "/mock",
      },
      "review",
      [
        { type: "text", text: "13800000000" },
        { type: "image_url", image_url: { url: "private-image-marker" } },
      ],
      new AbortController().signal,
    );
    const original = window.fetch;
    let body;
    try {
      window.fetch = async (_, options) => {
        body = options.body;
        return new Response("ok");
      };
      await record({}, mask);
    } finally {
      window.fetch = original;
      clearCalls();
    }
    return body;
  });
  assert.doesNotMatch(
    sample,
    /private-test-marker|private-image-marker|demo@example|13800000000/,
  );
  const [call] = JSON.parse(sample).calls;
  assert.equal(call.status, "parsed");
  assert.equal(call.tokens, 19);
  assert.equal(call.instruction, "review");
  assert.match(call.content, /隐藏/);
  console.log("Loop capture, isolation, replay and comparison passed");
} finally {
  await browser?.close();
  await server.close();
  rmSync(root, { recursive: true, force: true });
}
