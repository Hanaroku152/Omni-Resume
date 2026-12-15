import { inline } from "../render";

type Glyph = { text: string; bold: boolean };
type Run = Glyph & { changed: boolean };

function glyphs(text: string): Glyph[] {
  const template = document.createElement("template");
  template.innerHTML = inline(text);
  const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT);
  const result: Glyph[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const bold = !!node.parentElement?.closest("strong,b");
    for (const char of node.textContent ?? "") result.push({text: char, bold});
  }
  return result;
}

function runs(chars: Glyph[], kept: Uint8Array) {
  const parts: Run[] = [];
  chars.forEach(({text, bold}, i) => {
    const changed = !kept[i], last = parts.at(-1);
    if (last && last.bold === bold && last.changed === changed) last.text += text;
    else parts.push({text, bold, changed});
  });
  return parts;
}

// Align the rendered text, including emphasis. Bound the matrix for pasted documents.
export function rewriteDiff(original: string, draft: string) {
  const a = glyphs(original), b = glyphs(draft);
  const left = new Uint8Array(a.length), right = new Uint8Array(b.length);
  const same = (i: number, j: number) => a[i].text === b[j].text && a[i].bold === b[j].bold;
  let start = 0, m = a.length, n = b.length;
  while (start < m && start < n && same(start, start)) {
    left[start] = right[start] = 1;
    start++;
  }
  while (start < m && start < n && same(m - 1, n - 1)) left[--m] = right[--n] = 1;
  if (m > start && n > start && (m - start) * (n - start) <= 250_000) {
    const width = n - start + 1;
    const table = new Uint16Array((m - start + 1) * width);
    const at = (i: number, j: number) => (i - start) * width + j - start;
    for (let i = m - 1; i >= start; i--) {
      for (let j = n - 1; j >= start; j--) {
        table[at(i,j)] = same(i,j) ? 1 + table[at(i+1,j+1)]
          : Math.max(table[at(i+1,j)], table[at(i,j+1)]);
      }
    }
    let i = start, j = start;
    while (i < m && j < n) {
      if (same(i,j)) left[i++] = right[j++] = 1;
      else if (table[at(i+1,j)] >= table[at(i,j+1)]) i++;
      else j++;
    }
  }
  return { before: runs(a, left), after: runs(b, right) };
}
