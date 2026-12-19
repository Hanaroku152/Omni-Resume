import { readFile } from "node:fs/promises";
import { transformWithEsbuild, type Plugin } from "vite";

// Compile the typed offline widget once during build. The downloaded HTML
// must work on file:// without loading modules or contacting the app.
export function offlineReport(): Plugin {
  return {
    name: "omni-offline-report",
    enforce: "pre",
    async load(id) {
      if (!id.endsWith(".ts?offline")) return;
      const path = id.slice(0, -"?offline".length);
      this.addWatchFile(path);
      const { code } = await transformWithEsbuild(
        await readFile(path, "utf8"),
        path,
        {
          loader: "ts",
          format: "iife",
          globalName: "reportUI",
          target: "es2022",
          sourcemap: false,
        },
      );
      return "export default " + JSON.stringify(code);
    },
  };
}
