import {offlineReport} from "./vite.report";
import { diagnosticFile } from "./vite.diagnostics";
import { readerAssets } from "./vite.reader";
import { localEval } from "./vite.localEval";
import { evalLoop } from "./vite.evalLoop";
import { marks } from "./vite.marks";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { resumeFolder } from "./vite.resumeFolder";

const folder = resolve(process.env.RESUME_FOLDER || "resumes");
export default defineConfig({
  define: { __EVAL_SAMPLE_SCORE__: JSON.stringify(JSON.parse(readFileSync(resolve("docs/omni-eval/sample.html"),"utf8").match(/^const report=(.*);$/m)![1]).score.total) },
  plugins: [offlineReport(), diagnosticFile(), readerAssets(), evalLoop(), localEval(), react(), marks(), resumeFolder(folder)],
  server: {
    // Editors can truncate a file before rewriting it. Don't cache that empty module.
    watch: {
      ignored: ["**/logs/**","**/eval-reports/**"],
      awaitWriteFinish: { stabilityThreshold: 180, pollInterval: 40 },
    },
    fs: {
      deny: ["**/logs/**","**/eval-reports/**", ".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/resumes/**", folder.replaceAll("\\", "/") + "/**"],
    },
  },
  optimizeDeps: { include: ["html-to-image", "react-moveable", "fabric"] },
  build: {
    rollupOptions: {
      input: { editor: resolve("index.html"), evaluation: resolve("eval/index.html") },
      output: {
        manualChunks(id) {
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return "react";
        },
      },
    },
  },
  base: "./",
});
