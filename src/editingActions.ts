import { parseMarkdown, type Line, type Resume, type Settings } from "./flow";
import { validLink } from "./formatting";
import { companyIcons, inline } from "./render";

// Parse in an inert template. Only text and supported semantics leave the tree.
export function clipboardSource(data: Pick<DataTransfer, "getData">) {
  const plain = data.getData("text/plain").replace(/\r\n?/g, "\n");
  const html = data.getData("text/html");
  if (!html || html.length > 1000000) return plain;
  const template = document.createElement("template");
  template.innerHTML = html;
  const root = template.content;
  root
    .querySelectorAll("style,script,template,svg,iframe,object,noscript")
    .forEach((el) => el.remove());
  if (
    plain &&
    !root.querySelector("strong,b,i,em,a[href],li,code,u,s,del,h1,h2,h3")
  )
    return plain;
  if (root.querySelectorAll("*").length > 5000) return plain;
  function read(node: Node, depth: number): string {
    if (node.nodeType === Node.TEXT_NODE)
      return node.textContent?.replaceAll("\u00a0", " ") || "";
    if (node.nodeType !== Node.ELEMENT_NODE || depth > 60) return "";
    const el = node as HTMLElement;
    const body = Array.from(el.childNodes, (c) => read(c, depth + 1)).join("");
    const text = body.trim();
    if (el.tagName === "BR") return "\n";
    if (!text) return body;
    switch (el.tagName) {
      case "STRONG":
      case "B":
        return body.replace(text, () => "**" + text + "**");
      case "EM":
      case "I":
        return body.replace(text, () => "*" + text + "*");
      case "U":
        return "<u>" + body + "</u>";
      case "DEL":
      case "S":
        return "~~" + body + "~~";
      case "CODE":
        return "`" + body + "`";
      case "A": {
        const url = el.getAttribute("href") || "";
        return validLink(url)
          ? "[" +
              body +
              "](" +
              url.replaceAll("(", "%28").replaceAll(")", "%29") +
              ")"
          : body;
      }
      case "LI": {
        const list = el.parentElement;
        const prefix =
          list?.tagName === "OL"
            ? (Number(list.getAttribute("start")) || 1) +
              Array.from(list.children).indexOf(el) +
              ". "
            : "- ";
        return prefix + text + "\n";
      }
      case "H1":
      case "H2":
      case "H3":
        return "#".repeat(Number(el.tagName[1])) + " " + text + "\n";
      case "DIV":
      case "P":
      case "UL":
      case "OL":
        return text + "\n";
      default:
        return body;
    }
  }
  return (
    Array.from(root.childNodes, (n) => read(n, 0))
      .join("")
      .replace(/\n[ \t]*\n+/g, "\n")
      .trim() || plain
  );
}

export function pasteInline(data: DataTransfer) {
  const text = clipboardSource(data);
  if (!text) return;
  if (/\*|\]\(|<u>|~~|`/.test(text)) {
    // Never insert the clipboard's HTML directly.
    if (document.execCommand("insertHTML", false, inline(text))) return;
  }
  document.execCommand("insertText", false, text);
}

export function pasteRows(source: string, original: Line) {
  const rows = parseMarkdown(source);
  if (rows.length === 1 && rows[0].kind === "text")
    return [
      {
        ...original,
        text: source,
        kind: original.kind === "blank" ? ("text" as const) : original.kind,
      },
    ];
  rows[0].id = original.id;
  return rows;
}

function paintField(sample: string, target: string): string {
  const icon = (text: string) => {
    const match = /^:([a-z]+):/.exec(text);
    return match && Object.hasOwn(companyIcons, match[1]) ? match[0] : "";
  };
  const prefix = icon(target);
  const src = sample
    .slice(icon(sample).length)
    .replace(/^<span data-resume-role="lead">/, "");
  return prefix + paintText(src, target.slice(prefix.length));
}

function paintText(sample: string, target: string): string {
  if (!target) return target;
  const whole = sample.match(
    /^<span (style="color:#[\da-f]{3,6}"|data-resume-role="secondary")>(.*)<\/span>$/i,
  );
  if (whole && !whole[2].includes("</span>")) {
    const inner = target.replace(
      /^<span (?:style="color:#[\da-f]{3,6}"|data-resume-role="secondary")>([^<>]*)<\/span>$/i,
      "$1",
    );
    return "<span " + whole[1] + ">" + paintField(whole[2], inner) + "</span>";
  }
  if (/^\*\*[^*]+\*\*$/.test(sample) && !target.includes("**"))
    return "**" + target + "**";
  if (/^\*\*[^*]+[：:]\*\*/.test(sample) && !target.startsWith("**")) {
    return target.replace(/^([^*\[<：:]+(?:：|:(?!\/\/)))/, "**$1**");
  }
  return target;
}

export function paintRow(doc: Resume, source: Line, target: Line): Resume {
  if (
    source.id === target.id ||
    source.kind === "blank" ||
    target.kind === "blank"
  )
    return doc;
  const cells = source.text.split(" | ");
  const text = target.text
    .split(" | ")
    .map((part, i) => paintField(cells[i] || "", part))
    .join(" | ");
  const preserveColumns = target.kind === "entry" && source.kind !== "entry";
  const updated = {
    ...target,
    text,
    kind: preserveColumns ? target.kind : source.kind,
    before: source.before,
    depth: source.depth,
    order: source.kind === "ordered" ? (target.order ?? 1) : undefined,
  };
  const next = {
    ...doc,
    lines: doc.lines.map((line) => (line.id === target.id ? updated : line)),
  };
  const canvas = doc.freeform;
  if (canvas?.base === "flow" && canvas.sourceDesign) {
    const designs = canvas.sourceDesign;
    const { dx, dy, width, height, minHeight, tags } = designs[target.id] || {};
    const style = {
      ...designs[source.id],
      dx,
      dy,
      width,
      height,
      minHeight,
      tags,
    };
    next.freeform = {
      ...canvas,
      sourceDesign: { ...designs, [target.id]: style },
    };
  }
  return next;
}

export function compactSettings(base: Settings, level: number): Settings {
  const reduce = (n: number, min: number, delta: number) =>
    Math.min(n, Math.max(min, Math.round((n - delta * level) * 100) / 100));
  const types = { ...base.types };
  for (const key of Object.keys(types) as (keyof typeof types)[]) {
    const t = types[key];
    types[key] = {
      ...t,
      before: reduce(t.before, 0, 3),
      after: reduce(t.after, 0, 2),
    };
  }
  return {
    ...base,
    types,
    top: reduce(base.top, 16, 20),
    bottom: reduce(base.bottom, 16, 20),
    left: reduce(base.left, 22, 16),
    right: reduce(base.right, 22, 16),
    lineHeight: reduce(base.lineHeight, 1.3, 0.3),
    bodyLineHeight:
      base.bodyLineHeight === undefined
        ? undefined
        : reduce(base.bodyLineHeight, 1.3, 0.3),
    bulletBeforeHeadingGap:
      base.bulletBeforeHeadingGap === undefined
        ? undefined
        : reduce(base.bulletBeforeHeadingGap, 0, 4),
  };
}
