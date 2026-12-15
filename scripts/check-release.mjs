import { copyFileSync, readFileSync, readdirSync, lstatSync } from "node:fs";
import { strict as assert } from "node:assert";
import { join } from "node:path";

const allowed =
  /^(?:reader\/(?:(?:chi_sim|eng)\.traineddata\.gz|(?:worker\.min|tesseract-core-lstm\.wasm)\.js|(?:cmaps|standard_fonts|wasm)\/[\w.-]+\.(?:bcmap|pfb|ttf|wasm|js)|[\w.-]+\.txt)|assets\/sample-[\w-]+\.html|eval\/index\.html|privacy\.md|index\.html|favicon\.svg|ICON-NOTICES\.txt|licenses\/[\w.-]+\.(?:txt|md)|assets\/[\w.-]+\.(?:css|mjs|js|ico|svg|webp|png|woff2?)|crests\/(?:[\da-z]+\.png|(?:index|directory)\.json)|marks\/(?:[a-z0-9]+\.svg|index\.json))$/;
const paths = new Set();
function check(dir = "") {
  for (const item of readdirSync(join("dist", dir), { withFileTypes: true })) {
    const name = dir + item.name;
    assert(!item.isSymbolicLink(), "Linked path: " + name);
    if (item.isDirectory()) {
      check(name + "/");
      continue;
    }
    assert(
      item.isFile() && allowed.test(name),
      "Unexpected release file: " + name,
    );
    assert(lstatSync(join("dist", name)).size > 0, "Empty file: " + name);
    paths.add(name);
  }
}
check();
for (const name of [
  "index.html",
  "favicon.svg",
  "ICON-NOTICES.txt",
  "crests/directory.json",
])
  assert(paths.has(name), "Missing " + name);
for (const [dir, ext] of [
  ["crests", "png"],
  ["marks", "svg"],
]) {
  const items = JSON.parse(readFileSync("dist/" + dir + "/index.json", "utf8"));
  const files = new Set(items.map(([id]) => dir + "/" + id + "." + ext));
  assert.equal(files.size, items.length);
  for (const name of files) assert(paths.has(name), "Missing icon: " + name);
  for (const name of paths)
    if (name.startsWith(dir + "/") && name.endsWith("." + ext))
      assert(files.has(name), "Unlisted icon: " + name);
}
for (const name of ["LICENSE.md", "LICENSING.md", "FONT_LICENSES.md"])
  copyFileSync(name, "dist/licenses/" + name);
copyFileSync("docs/privacy.md", "dist/privacy.md");
console.log("Static release verified:", paths.size, "files plus notices.");
