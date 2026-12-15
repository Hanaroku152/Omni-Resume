import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import type { Plugin } from "vite";

// Keep worker scripts and language models on the same origin, including in static builds.
export function readerAssets(): Plugin {
  const files = new Map<string, string>();
  function add(name: string, path: string) {
    files.set("reader/" + name, resolve("node_modules", path));
  }
  for (const folder of ["cmaps", "standard_fonts", "wasm"]) {
    for (const f of readdirSync("node_modules/pdfjs-dist/" + folder)) {
      if (f.startsWith("quickjs")) continue;
      add(
        f.startsWith("LICENSE") ? folder + "-" + f + ".txt" : folder + "/" + f,
        "pdfjs-dist/" + folder + "/" + f,
      );
    }
  }
  for (const lang of ["chi_sim", "eng"])
    add(
      lang + ".traineddata.gz",
      "@tesseract.js-data/" +
        lang +
        "/4.0.0_best_int/" +
        lang +
        ".traineddata.gz",
    );
  add("worker.min.js", "tesseract.js/dist/worker.min.js");
  add(
    "tesseract-core-lstm.wasm.js",
    "tesseract.js-core/tesseract-core-lstm.wasm.js",
  );
  add("pdfjs.txt", "pdfjs-dist/LICENSE");
  add("ocr.txt", "tesseract.js/LICENSE.md");
  add("ocr-core.txt", "tesseract.js-core/LICENSE");
  return {
    name: "local-reader-assets",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const key = req.url?.split("?")[0].slice(1) ?? "";
        const path = files.get(key);
        if (!path) return next();
        res.setHeader(
          "Content-Type",
          key.endsWith(".js")
            ? "text/javascript"
            : key.endsWith(".wasm")
              ? "application/wasm"
              : "application/octet-stream",
        );
        res.end(readFileSync(path));
      });
    },
    buildStart() {
      if (this.meta.watchMode) return;
      for (const [fileName, path] of files)
        this.emitFile({ type: "asset", fileName, source: readFileSync(path) });
    },
  };
}
