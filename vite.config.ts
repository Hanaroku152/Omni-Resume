import { localEval } from "./vite.localEval";
import { evalLoop } from "./vite.evalLoop";
import { marks } from "./vite.marks";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { resumeFolder } from "./vite.resumeFolder";

const folder = resolve(process.env.RESUME_FOLDER || "resumes");
export default defineConfig({
  plugins: [evalLoop(), localEval(), react(), marks(), resumeFolder(folder)],
  server: {
    // Editors can truncate a file before rewriting it. Don't cache that empty module.
    watch: {
      ignored: ["**/eval-reports/**"],
      awaitWriteFinish: { stabilityThreshold: 180, pollInterval: 40 },
    },
    fs: {
      deny: ["**/eval-reports/**", ".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/resumes/**", folder.replaceAll("\\", "/") + "/**"],
    },
  },
  optimizeDeps: { include: ["html-to-image", "react-moveable", "fabric"] },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return "react";
        },
      },
    },
  },
  base: "./",
});
