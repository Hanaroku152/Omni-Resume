import { readFileSync, readdirSync } from "node:fs";
import type { Plugin } from "vite";
import * as simple from "simple-icons";

// Only ship the index to the picker. Artwork is requested locally on demand.
export function marks(): Plugin {
  const files = new Map<string, string>();
  const index: string[][] = [];
  const folder = "node_modules/@lobehub/icons-static-svg/icons";
  const names = new Set(readdirSync(folder));
  const add = (id: string, name: string, category: string, svg: string) => {
    if (!/^[a-z0-9]+$/.test(id) || files.has(id)) return;
    files.set(id, svg);
    index.push([id, name, category]);
  };
  for (const file of names) {
    if (!/^[a-z0-9]+\.svg$/.test(file)) continue;
    const id = file.slice(0, -4);
    const color = id + "-color.svg";
    const svg = readFileSync(
      folder + "/" + (names.has(color) ? color : file),
      "utf8",
    );
    add(id, svg.match(/<title>([^<]+)<\/title>/)?.[1] || id, "AI", svg);
  }
  for (const icon of Object.values(simple)) {
    add(
      icon.slug,
      icon.title,
      "品牌",
      icon.svg.replace("<svg ", '<svg fill="#' + icon.hex + '" '),
    );
  }
  const data = JSON.stringify(index);
  return {
    name: "local-brand-assets",
    configureServer(server) {
      server.middlewares.use("/marks", (req, res, next) => {
        const path = req.url?.split("?")[0] || "";
        const json = path === "/index.json";
        const body = json
          ? data
          : files.get(/^\/([a-z0-9]+)\.svg$/.exec(path)?.[1] || "");
        if (!body) return next();
        res.setHeader(
          "Content-Type",
          json ? "application/json" : "image/svg+xml",
        );
        res.end(body);
      });
    },
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "marks/index.json",
        source: data,
      });
      for (const [key, source] of files)
        this.emitFile({
          type: "asset",
          fileName: "marks/" + key + ".svg",
          source,
        });
    },
  };
}
