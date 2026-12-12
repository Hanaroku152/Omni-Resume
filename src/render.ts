import bytedance from "./assets/bytedance.svg";
import deerflow from "./assets/deerflow.ico";
import qwencode from "./assets/qwencode.svg";
import { siGithub, siGitlab, siDocker, siPython, siGo, siReact, siRust, siTypescript, siRedis, siClaude, siHuggingface, siLangchain, siOllama, siKubernetes, siPostgresql, siMysql, siSpring } from "simple-icons";
import MarkdownIt from "markdown-it";
import { siBilibili, siWechat, siKuaishou, siTiktok } from "simple-icons";
import wecomImage from "./assets/wecom.png";
import tjuSeal from "./assets/tju-seal.svg";
import { boundedCache } from "./boundedCache";
import { colorOpen, elementColor } from "./inlineColor";
import { normalizeHex } from "./color";
import type { Line, Picture, Settings, Template } from "./flow";
export const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const markdown = new MarkdownIt({ html: false, breaks: true, linkify: false });
markdown.disable("image");
const developerIcons = Object.fromEntries(
  [siGithub, siGitlab, siDocker, siPython, siGo, siReact, siRust, siTypescript, siRedis, siClaude, siHuggingface, siLangchain, siOllama, siKubernetes, siPostgresql, siMysql, siSpring]
    .map(icon => [icon.slug, {title:icon.title,path:icon.path,color:"#"+icon.hex}])
);
export const companyIcons: Record<string, {title:string;path:string;color:string}|{title:string;src:string}> = {
  ...developerIcons,
  book: { title: "书页", color: "#2876bf", path: "M1 4Q6 2 11 5V21Q6 18 1 20ZM13 5Q18 2 23 4V20Q18 18 13 21Z" },
  bytedance: { title: "字节跳动", src: bytedance },
  deerflow: { title: "DeerFlow", src: deerflow },
  qwencode: { title: "Qwen Code", src: qwencode },
  wechat: { title: "微信", path: siWechat.path, color: "#07c160" },
  kuaishou: { title: "快手", path: siKuaishou.path, color: "#ff5000" },
  tiktok: { title: "TikTok", path: siTiktok.path, color: "#111111" },
  bilibili: { title: "哔哩哔哩", path: siBilibili.path, color: "#00a1d6" },
  wecom: { title: "企业微信", src: wecomImage },
  tju: { title: "天津大学校徽", src: tjuSeal },
};
const isCompanyIcon = (key: string): key is keyof typeof companyIcons =>
  Object.hasOwn(companyIcons, key);
markdown.inline.ruler.before("emphasis", "company_icon", (state, silent) => {
  const match = /^:([a-z]+):/.exec(state.src.slice(state.pos));
  if (!match || !isCompanyIcon(match[1])) return false;
  if (!silent) {
    const token = state.push("company_icon", "", 0);
    token.content = match[1];
  }
  state.pos += match[0].length;
  return true;
});
markdown.renderer.rules.company_icon = (tokens, index) => {
  const key = tokens[index].content as keyof typeof companyIcons;
  const icon = companyIcons[key];
  const art = "src" in icon
    ? `<img src="${icon.src}" alt="" style="display:block;width:100%;height:100%;object-fit:contain">`
    : `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="${icon.color}" aria-hidden="true"><path d="${icon.path}"></path></svg>`;
  return `<span data-company-icon="${key}" contenteditable="false" aria-label="${icon.title}" style="display:inline-block;width:1em;height:1em;vertical-align:-0.12em;margin-right:0.3em">${art}</span>`;
};
markdown.validateLink = (href) =>
  /^(https?:\/\/|mailto:)[^\s<>"']+$/i.test(href);
markdown.inline.ruler.before("html_inline", "resume_span", (state, silent) => {
  if (Number(state.env?.colorDepth || 0) >= 24) return false;
  const source = state.src.slice(state.pos);
  const open = /^<span\s+style=["']color:\s*(#[a-f\d]{6}|#[a-f\d]{3});?["']\s*>/i.exec(source);
  const role = /^<span data-resume-role="(lead|secondary|separator)">/.exec(source);
  if (!open && !role) return false;
  const tags = /<span\b[^>]*>|<\/span>/gi;
  const start = state.pos + (open || role)![0].length;
  tags.lastIndex = start;
  let depth = 1,
    match: RegExpExecArray | null,
    end = -1;
  while ((match = tags.exec(state.src))) {
    depth += match[0].toLowerCase() === "</span>" ? -1 : 1;
    if (!depth) {
      end = match.index;
      break;
    }
  }
  if (end < 0) return false;
  if (!silent) {
    const token = state.push("resume_span", "span", 0);
    token.content = state.src.slice(start, end);
    token.meta = open ? { hex: normalizeHex(open[1]) } : { role: role![1] };
  }
  state.pos = end + 7;
  return true;
});
markdown.renderer.rules.resume_span = (tokens, index, _options, env) => {
  const token = tokens[index], { hex, role } = token.meta!;
  if (role)
    return `<span data-resume-role="${role}">${markdown.renderInline(token.content, { ...env, colorDepth: Number(env?.colorDepth || 0) + 1 })}</span>`;
  return `<span class="inline-color" data-inline-color="${hex}" style="color:${hex}!important">${markdown.renderInline(token.content, { inlineColor: hex, colorDepth: Number(env?.colorDepth || 0) + 1 })}</span>`;
};
for (const name of ["strong_open", "em_open", "s_open", "code_inline"]) {
  const original = markdown.renderer.rules[name];
  markdown.renderer.rules[name] = (tokens, index, options, env, self) => {
    const html = original
      ? original(tokens, index, options, env, self)
      : self.renderToken(tokens, index, options);
    return env?.inlineColor
      ? html.replace(
          /^<\w+/,
          (tag) => tag + ` style="color:${env.inlineColor}!important"`,
        )
      : html;
  };
}
// Chinese punctuation can border emphasis without an ASCII space.
markdown.inline.ruler.before("emphasis", "cjk_strong", (state, silent) => {
  if (
    state.src.slice(state.pos, state.pos + 2) !== "**" ||
    state.src[state.pos + 2] === "*"
  )
    return false;
  const end = state.src.indexOf("**", state.pos + 2);
  if (end < 0 || state.src[end + 2] === "*") return false;
  if (!silent) {
    const token = state.push("cjk_strong", "strong", 0);
    token.content = state.src.slice(state.pos + 2, end);
  }
  state.pos = end + 2;
  return true;
});
markdown.renderer.rules.cjk_strong = (tokens, index, _options, env) =>
  "<strong>" + markdown.renderInline(tokens[index].content, env) + "</strong>";
markdown.inline.ruler.before("emphasis", "cjk_italic", (state, silent) => {
  if (state.src[state.pos] !== "*" || state.src[state.pos + 1] === "*")
    return false;
  const end = state.src.indexOf("*", state.pos + 1);
  if (end < 0 || state.src[end + 1] === "*") return false;
  if (!silent) {
    const token = state.push("cjk_italic", "em", 0);
    token.content = state.src.slice(state.pos + 1, end);
  }
  state.pos = end + 1;
  return true;
});
markdown.renderer.rules.cjk_italic = (tokens, index, _options, env) =>
  "<em>" + markdown.renderInline(tokens[index].content, env) + "</em>";
markdown.inline.ruler.before(
  "html_inline",
  "safe_underline",
  (state, silent) => {
    if (state.src.slice(state.pos, state.pos + 3) !== "<u>") return false;
    const end = state.src.indexOf("</u>", state.pos + 3);
    if (end < 0) return false;
    if (!silent) {
      const token = state.push("safe_underline", "u", 0);
      token.content = state.src.slice(state.pos + 3, end);
    }
    state.pos = end + 4;
    return true;
  },
);
markdown.renderer.rules.safe_underline = (tokens, index, _options, env) =>
  "<u>" + markdown.renderInline(tokens[index].content, env) + "</u>";
markdown.renderer.rules.link_open = (tokens, index, options, env, self) => {
  tokens[index].attrSet("target", "_blank");
  tokens[index].attrSet("rel", "noopener noreferrer");
  if (env?.inlineColor)
    tokens[index].attrSet("style", `color:${env.inlineColor}!important`);
  return self.renderToken(tokens, index, options);
};
const plainText = markdown.renderer.rules.text!;
markdown.renderer.rules.text = (tokens, i, options, env, self) => {
  if (!env?.latinRuns) return plainText(tokens, i, options, env, self);
  return tokens[i].content.split(/([A-Za-z0-9]+(?:[.,+/#_-][A-Za-z0-9]+)*%?)/g)
    .map((part, index) => index % 2 ? `<span class="latin-run">${part}</span>` : markdown.utils.escapeHtml(part))
    .join("");
};
const inlineCache = boundedCache<string>();
const latinCache = boundedCache<string>();
export function inline(s: string, latinRuns = false): string {
  const cache = latinRuns ? latinCache : inlineCache;
  const hit = cache.get(s);
  if (hit !== undefined) return hit;
  const html = markdown.renderInline(s, { latinRuns });
  cache.set(s, html, html.length);
  return html;
}
// Inspect only visible text, including boundaries across emphasis and links.
function mixedSpacing(html: string, compactNumbers = false) {
  const parts = html.split(/(<[^>]+>)/g);
  const visible = parts.filter((_, i) => i % 2 === 0).join("");
  let offset = 0;
  return parts.map((part, i) => {
    if (i % 2) return part;
    const start = offset;
    offset += part.length;
    const spaced = part.replace(/ +/g, (space, pos) => {
      const left = visible[start + pos - 1] || "";
      const right = visible[start + pos + space.length] || "";
      const other = /\p{Script=Han}/u.test(left) ? right : /\p{Script=Han}/u.test(right) ? left : "";
      if (!/[A-Za-z0-9%]/.test(other)) return space;
      const kind = /[0-9%]/.test(other) ? "numeric" : "alpha";
      return `<span class="mixed-gap ${kind}">${space}</span>`;
    });
    if (!compactNumbers) return spaced;
    if (part === " / " && visible[start - 1] === "%" && /\d/.test(visible[start + 3]))
      return '<span class="ratio-divider"> / </span>';
    if (parts[i - 1] === '<span class="latin-run">' && /^\d/.test(part))
      return `<span class="metric-value">${part}</span>`;
    return spaced;
  }).join("");
}
export function lineHtml(
  line: Line,
  text = line.text,
  _template: Template = "blue",
  entryIcon?: Picture,
  customCss = "",
) {
  const icon = entryIcon
    ? `<img data-entry-picture ${entryIcon.inlineLogo ? 'data-inline-logo=""' : ""} contenteditable="false" src="${escapeHtml(entryIcon.src)}" alt="${escapeHtml(entryIcon.label)}" draggable="false">`
    : "";
  if (line.kind === "entry" && text.includes(" | ")) {
    const fields = text.split(" | ");
    return fields
      .map(
        (s, i) =>
          `<span class="entry-cell" data-placeholder="${i === 0 ? "左侧内容" : i === fields.length - 1 ? "右侧内容" : "中间内容"}">${i === 0 ? icon : ""}${inline(s) || "<br>"}</span>`,
      )
      .join("");
  }
  const mixed = customCss.includes(".mixed-gap") &&
    (line.kind === "bullet" || (line.kind === "text" && text.startsWith("**产品背景")));
  const content = inline(text, mixed || (line.kind === "bullet" && customCss.includes(".latin-run")));
  const compact = customCss.includes(".metric-value");
  let body = mixed ? mixedSpacing(content, compact) : content;
  if (mixed && compact) {
    body = body.replace(/<span class="latin-run">(?:CTR|CVR|P95|P99)<\/span> [+-]?<span class="latin-run"><span class="metric-value">[\d.,]+(?:%|ms|s)?<\/span><\/span>/g,
      '<span class="metric-pair">$&</span>');
  }
  return `<span class="ink"${line.kind === "section" ? ` data-title="${escapeHtml(inline(text).replace(/<[^>]*>/g, ""))}"` : ""}>${icon}${body || "<br>"}</span>`;
}
export function domMarkdown(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE)
    return (node.textContent || "").replaceAll("\u00a0", " ");
  if (!(node instanceof HTMLElement)) return "";
  const icon = node.dataset.companyIcon;
  if (icon && isCompanyIcon(icon)) return `:${icon}:`;
  const content = Array.from(node.childNodes).map(domMarkdown).join("");
  const role = node.dataset.resumeRole;
  if (node.tagName === "SPAN" && (role === "lead" || role === "secondary" || role === "separator"))
    return `<span data-resume-role="${role}">${content}</span>`;
  const color = ["SPAN", "FONT"].includes(node.tagName)
    ? elementColor(node)
    : null;
  if (color) return colorOpen(color) + content + "</span>";
  switch (node.tagName) {
    case "BR":
      return "\n";
    case "B":
    case "STRONG":
      return "**" + content + "**";
    case "I":
    case "EM":
      return "*" + content + "*";
    case "U":
      return "<u>" + content + "</u>";
    case "S":
    case "STRIKE":
    case "DEL":
      return "~~" + content + "~~";
    case "CODE":
      return "`" + content + "`";
    case "A": {
      const href = node.getAttribute("href") || "";
      return /^(https?:\/\/|mailto:)/i.test(href)
        ? `[${content}](${href})`
        : content;
    }
    case "DIV":
    case "P":
      return content + "\n";
    default:
      return content;
  }
}
export function editableText(el: HTMLElement) {
  const cells = el.querySelectorAll(":scope > .entry-cell");
  return cells.length
    ? Array.from(cells)
        .map((c) =>
          Array.from(c.childNodes).map(domMarkdown).join("").replace(/\n$/, ""),
        )
        .join(" | ")
    : Array.from(el.childNodes).map(domMarkdown).join("").replace(/\n$/, "");
}
export const fonts = {
  sans: '"Noto Sans SC", sans-serif',
  serif: '"Noto Serif SC", serif',
  nunito: '"Nunito", "Noto Sans SC", sans-serif',
};
export function rowStyle(
  line: Line,
  s: Settings,
  continued = false,
  beforeHeading = false,
  contact = false,
) {
  const t = s.types[line.kind === "blank" ? "text" : line.kind];
  const body =
    line.kind === "text" || line.kind === "bullet" || line.kind === "ordered";
  const entryBar = line.kind === "entry" && s.entryBarRadius !== undefined;
  return {
    fontSize: t.size,
    paddingTop: continued ? 0 : (line.kind === "section" ? line.before : undefined) ?? t.before,
    paddingBottom: t.after + (beforeHeading ? s.bulletBeforeHeadingGap ?? 0 : 0),
    lineHeight: body && !contact ? s.bodyLineHeight ?? s.lineHeight : s.lineHeight,
    letterSpacing: body ? s.bodyLetterSpacing : line.kind === "blank" ? undefined : s.titleLetterSpacing,
    borderRadius: entryBar ? s.entryBarRadius : undefined,
  };
}
