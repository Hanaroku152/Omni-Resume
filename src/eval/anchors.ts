import type { Region } from "./manuscript";

export type Box = Pick<Region, "x" | "y" | "w" | "h" | "page">;
export type Anchor = {
  id?: string;
  exact?: string;
  prefix?: string;
  suffix?: string;
  area?: Box;
  frame?: boolean;
};
export type EvidenceMark = Anchor & {
  kind: "text" | "block" | "region";
  boxes: Box[];
};
type Glyph = { char: string; box: Box };
// Snapshot-local geometry. Never serialize the character index into the report or model request.
const index = new WeakMap<Region, Glyph[]>();
const clean = (v: string) => v.replace(/[\s\u200b\u00ad]/gu, "");
export function measure(region: Region, el: HTMLElement, page: DOMRect) {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange(),
    glyphs: Glyph[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    let offset = 0;
    for (const char of node.nodeValue ?? "") {
      const start = offset;
      offset += char.length;
      if (!clean(char)) continue;
      range.setStart(node, start);
      range.setEnd(node, offset);
      const b = range.getBoundingClientRect();
      if (!b.width || !b.height) continue;
      const box = {
        page: region.page,
        x: (b.left - page.left) / page.width,
        y: (b.top - page.top) / page.height,
        w: b.width / page.width,
        h: b.height / page.height,
      };
      for (let i = 0; i < char.length; i++) glyphs.push({ char: char[i], box });
    }
  }
  index.set(region, glyphs);
}
// PDF text spans have bounds but no DOM ranges. Estimate glyph positions
// inside each span, preserving separate boxes for wrapped lines.
export function measureRuns(region: Region, runs: {text:string;box:Box}[]) {
  const glyphs:Glyph[]=[];
  for (const {text,box} of runs) {
    const chars=Array.from(text);
    const weight=(c:string)=>c.charCodeAt(0)<128?0.55:1;
    const total=chars.reduce((n,c)=>n+weight(c),0);
    let x=box.x;
    for(const c of chars){
      const w=box.w*weight(c)/total;
      if(clean(c)) for(let i=0;i<c.length;i++)glyphs.push({char:c[i],box:{...box,x,w}});
      x+=w;
    }
  }
  index.set(region,glyphs);
}
// Only row bounds and line breaks are needed for local layout checks.
export function dateBox(region:Region){
  const glyphs=index.get(region);
  if(!glyphs)return;
  const date=glyphs.map(g=>g.char).join("").match(/(?:20\d{2}[.\/年-]\d{1,2}月?|至今|现在)$/)?.[0];
  if(!date)return;
  const tail=glyphs.slice(-date.length);
  const x=tail[0].box.x, right=tail.at(-1)!.box.x+tail.at(-1)!.box.w;
  const y=Math.min(...tail.map(g=>g.box.y)),bottom=Math.max(...tail.map(g=>g.box.y+g.box.h));
  if(right>x && bottom-y<tail[0].box.h*1.5)return {x,right,y,bottom};
}
export function visualRows(region: Region) {
  const rows: {x:number;y:number;right:number;bottom:number;text:string}[]=[];
  for (const {char,box:b} of index.get(region) ?? []) {
    const row = rows.at(-1);
    if (!row || Math.abs((row.y+row.bottom-b.h)/2-b.y)>b.h*.55)
      rows.push({x:b.x,y:b.y,right:b.x+b.w,bottom:b.y+b.h,text:char});
    else {
      row.x=Math.min(row.x,b.x);
      row.right=Math.max(row.right,b.x+b.w);
      row.bottom=Math.max(row.bottom,b.y+b.h);
      row.y=Math.min(row.y,b.y);
      row.text+=char;
    }
  }
  return rows;
}
export function originalQuote(text:string,quote:string,prefix?:string,suffix?:string){
  const positions:number[]=[];
  let normalized="";
  for(let i=0;i<text.length;i++){
    if(/[\s\u200b\u00ad]/u.test(text[i]))continue;
    positions.push(i);
    normalized+=text[i];
  }
  const exact=quote.replace(/[\s\u200b\u00ad]/gu,"");
  if(exact.length<2||maskedQuote(exact))return;
  const start=uniqueSpan(normalized,{exact,prefix,suffix});
  if(start<0)return;
  const first=positions[start], last=positions[start+exact.length-1]+1;
  for(const m of text.matchAll(/\[(?:隐藏|开源PR链接|论文链接)\]/g))
    if(m.index!<last && m.index!+m[0].length>first)return;
  return text.slice(first,last);
}

const maskedQuote = (s:string) => /\[(?:隐藏|开源PR链接|论文链接)\]/.test(s);
const fold = (s:string) => s.replace(/[，：；（）]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xfee0));
export function uniqueSpan(text: string, ref: Anchor) {
  text = fold(text);
  const exact = fold(clean(ref.exact ?? ""));
  if (!exact) return -1;
  const hits: number[] = [];
  for (let i = text.indexOf(exact); i !== -1; i = text.indexOf(exact, i + 1))
    hits.push(i);
  if (hits.length === 1) return hits[0];
  const matches = hits.filter(
    (i) =>
      text.slice(0, i).endsWith(fold(clean(ref.prefix ?? ""))) &&
      text.slice(i + exact.length).startsWith(fold(clean(ref.suffix ?? ""))),
  );
  return matches.length === 1 ? matches[0] : -1;
}
// Resolve against the rendered text so inline formatting never shifts offsets.
export function quoteRange(elements: HTMLElement[], anchor: Anchor) {
  const positions: { node: Node; offset: number }[] = [];
  let text = "";
  for (const el of elements) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const value = node.nodeValue ?? "";
      for (let offset = 0; offset < value.length; offset++) {
        if (!clean(value[offset])) continue;
        text += value[offset];
        positions.push({node, offset});
      }
    }
  }
  const start = uniqueSpan(text, anchor);
  if (start < 0) return;
  const first = positions[start], last = positions[start + clean(anchor.exact!).length - 1];
  const range = document.createRange();
  range.setStart(first.node, first.offset);
  range.setEnd(last.node, last.offset + 1);
  return range;
}
export function mergeBoxes(boxes: Box[]) {
  const out: Box[] = [];
  for (const b of boxes) {
    const a = out.at(-1);
    if (
      a &&
      a.page === b.page &&
      Math.abs(a.y + a.h / 2 - b.y - b.h / 2) < Math.min(a.h, b.h) * 0.45 &&
      b.x <= a.x + a.w + 0.012 &&
      b.x + b.w >= a.x - 0.012
    ) {
      const x = Math.min(a.x, b.x),
        y = Math.min(a.y, b.y);
      a.w = Math.max(a.x + a.w, b.x + b.w) - x;
      a.h = Math.max(a.y + a.h, b.y + b.h) - y;
      a.x = x;
      a.y = y;
    } else out.push({ ...b });
  }
  return out;
}
export function resolveAnchor(lines: Region[], ref: Anchor): EvidenceMark {
  if (ref.area) return { ...ref, kind: "region", boxes: [ref.area] };
  const regions = lines.filter((l) => l.id === ref.id);
  if (!ref.exact || ref.frame)
    return {
      ...ref,
      kind: ref.frame ? "region" : "block",
      boxes: regions.map(({ page, x, y, w, h }) => ({ page, x, y, w, h })),
    };
  const glyphs = regions.flatMap((r) => index.get(r) ?? []);
  const text = glyphs.map((g) => g.char).join("");
  const start = uniqueSpan(text, ref),
    end = start + clean(ref.exact).length;
  if (start < 0) {
    if (regions.length === 1 && ref.id && originalQuote(regions[0].text, ref.exact, ref.prefix, ref.suffix)) {
      const {page,x,y,w,h}=regions[0];
      return {...ref, kind:"block", boxes:[{page,x,y,w,h}]};
    }
    return { ...ref, kind: "text", boxes: [] };
  }
  return {
    ...ref,
    kind: "text",
    prefix: text.slice(Math.max(0, start - 18), start),
    suffix: text.slice(end, end + 18),
    boxes: mergeBoxes(glyphs.slice(start, end).map((g) => g.box)),
  };
}
export function metrics(point: string) {
  return Array.from(
    point.matchAll(
      /[\d,，]+(?:\.\d+)?\s*(?:个)?(?:并发)?连接|(?:每秒(?:发送)?\s*)?[\d,]+(?:\.\d+)?\s*(?:条弹幕|QPS|TPS)|P(?:90|95|99)\s*(?:延迟|耗时)?\s*(?:为|约为|[:：=])?\s*\d+(?:\.\d+)?\s*(?:ms|毫秒|秒)/gi,
    ),
    (m) => m[0].replace(/^[，,]/, ""),
  );
}
