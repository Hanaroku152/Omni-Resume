import { marks } from "./vite.marks";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { resumeFolder } from "./vite.resumeFolder";

const folder = resolve(process.env.RESUME_FOLDER || "resumes");
export default defineConfig({
  plugins: [react(), marks(), resumeFolder(folder)],
  server: {
    fs: {
      deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/resumes/**", folder.replaceAll("\\", "/") + "/**"],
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
