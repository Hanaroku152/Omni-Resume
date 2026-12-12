import { useEffect, type RefObject } from "react";
import type { Line } from "./flow";

type Point = [number, number];

// The same paragraph can wrap to very different heights in the two panes.
// Pair its first visible paper fragment with its first Markdown line.
function anchors(
  editor: HTMLTextAreaElement,
  paper: HTMLElement,
  lines: Line[],
) {
  const points: Point[] = [[0, 0]];
  const source = editor.parentElement?.querySelector(".md-colors")?.children;
  const maxX = editor.scrollHeight - editor.clientHeight;
  const maxY = paper.scrollHeight - paper.clientHeight;
  if (!source || maxX <= 0 || maxY <= 0) return [];
  const rows = new Map<string, HTMLElement>();
  paper.querySelectorAll<HTMLElement>("[data-line]").forEach((row) => {
    const id = row.dataset.line;
    if (id && !rows.has(id)) rows.set(id, row);
  });
  const origin = paper.getBoundingClientRect().top - paper.scrollTop;
  let index = 0;
  for (const line of lines) {
    const row = rows.get(line.id),
      code = source[index] as HTMLElement | undefined;
    index += line.text.split("\n").length;
    if (!row || !code) continue;
    const x = code.offsetTop - editor.clientHeight * 0.35;
    const y =
      row.getBoundingClientRect().top - origin - paper.clientHeight * 0.35;
    const prev = points[points.length - 1];
    if (x > prev[0] && y > prev[1] && x < maxX && y < maxY) points.push([x, y]);
  }
  points.push([maxX, maxY]);
  return points;
}

export function useMarkdownScroll(
  enabled: boolean,
  source: RefObject<HTMLTextAreaElement | null>,
  preview: RefObject<HTMLDivElement | null>,
  lines: Line[],
) {
  useEffect(() => {
    const editor = source.current,
      paper = preview.current;
    if (!enabled || !editor || !paper) return;
    let points: Point[] = [];
    let driver: HTMLElement | null = null;
    let timer = 0;
    const idle = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        driver = null;
        points = [];
      }, 240);
    };
    const invalidate = () => {
      points = [];
    };
    const observer = new ResizeObserver(invalidate);
    observer.observe(editor);
    observer.observe(paper);
    const watch = (el: HTMLElement, other: HTMLElement, axis: 0 | 1) => {
      const start = () => {
        driver = el;
        idle();
      };
      const pointer = (e: PointerEvent) => {
        if (e.target === el && e.offsetX >= el.clientWidth) start();
      };
      const scroll = () => {
        if (driver !== el || window.innerWidth <= 900) return;
        idle();
        if (!points.length) points = anchors(editor, paper, lines);
        if (points.length < 2) return;
        const pos = Math.max(0, el.scrollTop);
        const i = points.findIndex((p, i) => i > 0 && p[axis] >= pos);
        const dest = 1 - axis;
        if (i < 0) {
          other.scrollTop = points[points.length - 1][dest];
          return;
        }
        const a = points[i - 1],
          b = points[i];
        const weight = (pos - a[axis]) / (b[axis] - a[axis]);
        other.scrollTo({
          top: a[dest] + weight * (b[dest] - a[dest]),
          behavior: "instant",
        });
      };
      el.addEventListener("wheel", start, { passive: true });
      el.addEventListener("touchmove", start, { passive: true });
      el.addEventListener("pointerdown", pointer);
      el.addEventListener("scroll", scroll);
      return () => {
        el.removeEventListener("wheel", start);
        el.removeEventListener("touchmove", start);
        el.removeEventListener("pointerdown", pointer);
        el.removeEventListener("scroll", scroll);
      };
    };
    const stopEditor = watch(editor, paper, 0),
      stopPaper = watch(paper, editor, 1);
    return () => {
      stopEditor();
      stopPaper();
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [enabled, source, preview, lines]);
}
