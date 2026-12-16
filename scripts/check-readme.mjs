import { readFileSync, statSync } from "node:fs";
import { resolve, relative } from "node:path";

for (const file of ["README.md", "README.en.md"]) {
  const text = readFileSync(file, "utf8");
  const ids = new Set([...text.matchAll(/<a id="([^"]+)"/g)].map(m => m[1]));
  let count = 0;
  for (const [, link] of text.matchAll(/(?:\]\(|<img\s+[^>]*?src=")([^")\n]+)/g)) {
    if (/^https?:\/\//i.test(link)) continue;
    if (link.startsWith("#")) {
      if (!ids.has(link.slice(1))) throw Error(`${file}: missing anchor ${link}`);
    } else {
      const path = resolve(decodeURIComponent(link.split(/[?#]/)[0]));
      const stat = relative(".", path).startsWith("..") ? null : statSync(path, { throwIfNoEntry: false });
      if (!stat?.isFile() || !stat.size) throw Error(`${file}: missing or empty file ${link}`);
    }
    count++;
  }
  console.log(`${file}: checked ${count} local links and assets`);
}
