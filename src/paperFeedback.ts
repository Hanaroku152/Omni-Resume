import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";

const motion = () => matchMedia("(prefers-reduced-motion: no-preference)").matches;

export function turnHistoryIcon(action: "undo" | "redo") {
  if (!motion()) return;
  const icon = document.querySelector(".source-toolbar .lucide-" + action + "-2");
  icon?.animate([{rotate:"0deg"}, {rotate:action==="undo"?"-28deg":"28deg"}, {rotate:"0deg"}],
    {duration:290, easing:"ease-out"});
}

export function usePaperFeedback(
  workspace: RefObject<HTMLDivElement | null>, id: string, template: string,
  pages: unknown, count: number, enabled: boolean, committed: boolean,
) {
  const [fit, setFit] = useState("");
  const previous = useRef({ id, count: 0 });
  useEffect(() => {
    if (!enabled || !count) {
      previous.current = { id, count: 0 };
      setFit("");
      return;
    }
    if (!committed) return;
    // A preview can be accepted immediately after typing or pasting a second page.
    if (count > 1 && previous.current.id === id) {
      previous.current = { id, count };
      setFit("");
      return;
    }
    // Let pagination settle before comparing two committed layouts.
    const timer = setTimeout(() => {
      const last = previous.current;
      previous.current = { id, count };
      if (last.id === id && last.count > 1 && count === 1) setFit(id);
      else if (count > 1) setFit("");
    }, 250);
    return () => clearTimeout(timer);
  }, [id, count, enabled, committed]);
  useEffect(() => {
    if (!fit) return;
    const timer = setTimeout(() => setFit(""), 2600);
    return () => clearTimeout(timer);
  }, [fit]);

  // Animate only the preview wrapper, never the measurement or print nodes.
  const last = useRef({ id, template, pages });
  const starts = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const from = last.current;
    last.current = { id, template, pages };
    const root = workspace.current;
    const offsets = starts.current;
    if (!root || !enabled || id !== from.id || !motion()) {
      offsets.clear();
      return;
    }
    const switching = from.template !== template;
    if (!switching && !offsets.size) return;
    if (switching) offsets.clear();
    const rows = root.querySelectorAll<HTMLElement>(".resume-paper .paper-row > [data-edit]");
    if (switching && from.pages === pages) {
      rows.forEach(row => offsets.set(row.dataset.edit!, row.parentElement!.offsetTop));
      return;
    }
    rows.forEach(row => {
      const wrap = row.parentElement!;
      const start = offsets.get(row.dataset.edit!);
      const shift = start == null ? 0 : Math.max(-16, Math.min(16, start - wrap.offsetTop));
      if (shift) wrap.animate([{translate:"0 "+shift+"px"}, {translate:"0 0"}],
        {duration:240, easing:"cubic-bezier(.2,.8,.2,1)"});
    });
    offsets.clear();
  }, [workspace, id, template, pages, enabled]);
  return enabled && committed && fit === id && count === 1;
}
