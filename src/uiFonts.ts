// Local typefaces are optional. Builds without the files use the CSS fallbacks.
const sources = import.meta.glob<string>("./local-fonts/*.woff2", {
  eager: true, query: "?url", import: "default",
});
for (const style of ["Sans", "Serif", "Mono"]) {
  const url = sources[`./local-fonts/Anthropic${style}-Roman-Web.woff2`];
  if (!url) continue;
  document.fonts.add(new FontFace("Anthropic " + style, `url("${url}") format("woff2")`, {
    weight: "300 800",
    unicodeRange: "U+0000-024F, U+1E00-1EFF, U+2000-206F",
  }));
}
