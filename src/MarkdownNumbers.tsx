import { memo, useLayoutEffect, useRef, type RefObject } from "react";

// Preserve the original characters and font metrics, including Markdown delimiters.
const SourceLine = memo(function SourceLine({ line }: { line: string }) {
  const heading = /^#{1,6}\s/.test(line);
  const parts = line.split(
    /(`[^`\n]+`|\*\*[^*\n]+\*\*|\[[^\[\]\n]*\]\([^\)\n]+\)|^\s*(?:#{1,6}|[-*+]|\d+\.)\s)/g,
  );
  return (
    <div className={heading ? "md-heading" : undefined}>
      {line
        ? parts.map((part, i) => {
            if (i % 2 === 0) return part;
            const kind = part.startsWith("`")
              ? "code"
              : part.startsWith("[")
                ? "link"
                : part.startsWith("**")
                  ? "strong"
                  : "marker";
            return (
              <mark key={i} className={"md-" + kind}>
                {part}
              </mark>
            );
          })
        : "\u200b"}
    </div>
  );
});

export function MarkdownNumbers({
  text,
  editor,
}: {
  text: string;
  editor: RefObject<HTMLTextAreaElement | null>;
}) {
  const inner = useRef<HTMLDivElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  const rows = text.split("\n");
  useLayoutEffect(() => {
    const el = editor.current,
      numbers = inner.current,
      layer = mirror.current;
    if (!el || !numbers || !layer) return;
    const pane = el.parentElement!;
    let current = -1;
    const locate = () => {
      const end =
        el.selectionDirection === "backward"
          ? el.selectionStart
          : el.selectionEnd;
      const row = el.value.slice(0, end).split("\n").length - 1;
      if (row === current) return;
      for (const group of [numbers, layer]) {
        group.children[current]?.removeAttribute("data-current");
        group.children[row]?.setAttribute("data-current", "");
      }
      current = row;
    };
    const scroll = () => {
      const shift = "translateY(" + -el.scrollTop + "px)";
      numbers.style.transform = shift;
      layer.style.transform = shift;
    };
    const measure = () => {
      if (!el.clientWidth) return;
      const css = getComputedStyle(el);
      layer.style.fontFamily = css.fontFamily;
      layer.style.fontSize = css.fontSize;
      layer.style.fontWeight = css.fontWeight;
      layer.style.lineHeight = css.lineHeight;
      layer.style.letterSpacing = css.letterSpacing;
      layer.style.padding = css.padding;
      layer.style.left = el.offsetLeft + "px";
      layer.style.width = el.clientWidth + "px";
      numbers.style.paddingTop = css.paddingTop;
      const heights = Array.from(
        layer.children,
        (row) => row.getBoundingClientRect().height,
      );
      heights.forEach((height, i) => {
        (numbers.children[i] as HTMLElement).style.height = height + "px";
      });
      // Keep the native text visible if the browser wraps the mirror differently.
      pane.toggleAttribute(
        "data-colored",
        Math.abs(
          Math.max(layer.offsetHeight, el.clientHeight) - el.scrollHeight,
        ) <= 1,
      );
      scroll();
    };
    const begin = () => pane.setAttribute("data-composing", "");
    const end = () => pane.removeAttribute("data-composing");
    const events = [
      "selectionchange",
      "input",
      "focus",
      "select",
      "keyup",
      "click",
    ];
    events.forEach((event) => el.addEventListener(event, locate));
    el.addEventListener("compositionstart", begin);
    el.addEventListener("compositionend", end);
    el.addEventListener("scroll", scroll);
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    document.fonts.addEventListener("loadingdone", measure);
    measure();
    locate();
    return () => {
      observer.disconnect();
      events.forEach((event) => el.removeEventListener(event, locate));
      el.removeEventListener("compositionstart", begin);
      el.removeEventListener("compositionend", end);
      el.removeEventListener("scroll", scroll);
      document.fonts.removeEventListener("loadingdone", measure);
      numbers.children[current]?.removeAttribute("data-current");
      layer.children[current]?.removeAttribute("data-current");
    };
  }, [editor, text]);
  return (
    <>
      <div className="markdown-numbers" aria-hidden="true">
        <div ref={inner}>
          {rows.map((_, i) => (
            <span key={i}>{i + 1}</span>
          ))}
        </div>
      </div>
      <div className="md-colors" ref={mirror} aria-hidden="true">
        {rows.map((line, i) => (
          <SourceLine key={i} line={line} />
        ))}
      </div>
    </>
  );
}
