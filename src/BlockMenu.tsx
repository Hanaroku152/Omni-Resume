import { useLayoutEffect, useRef } from "react";
import {
  AlignLeft,
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  Heading5,
  Heading6,
  List,
  ListOrdered,
  Columns2,
  Columns3,
} from "lucide-react";
import { paragraphOptions } from "./SelectionTools";
import type { Kind } from "./flow";

const symbols = [
  AlignLeft,
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  Heading5,
  Heading6,
];
const choices = [
  ...paragraphOptions.map((item, index) => ({
    ...item,
    Icon: symbols[index],
    columns: 1,
  })),
  { kind: "bullet", label: "无序列表", Icon: List, columns: 1 },
  { kind: "ordered", label: "有序列表", Icon: ListOrdered, columns: 1 },
  { kind: "entry", label: "左右两栏", Icon: Columns2, columns: 2 },
  { kind: "entry", label: "左 · 中 · 右三栏", Icon: Columns3, columns: 3 },
] as const;

export function BlockMenu({
  x,
  y,
  choose,
  close,
}: {
  x: number;
  y: number;
  choose: (kind: Kind, columns: number) => void;
  close: () => void;
}) {
  const menu = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = menu.current!;
    const place = () => {
      el.style.left =
        Math.max(8, Math.min(x, innerWidth - el.offsetWidth - 8)) + "px";
      el.style.top =
        Math.max(8, Math.min(y, innerHeight - el.offsetHeight - 8)) + "px";
    };
    place();
    const trigger = document.activeElement;
    el.querySelector("button")?.focus({ preventScroll: true });
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("resize", place);
      if (trigger instanceof HTMLElement && el.contains(document.activeElement))
        trigger.focus({ preventScroll: true });
    };
  }, [x, y]);
  return (
    <>
      <div className="block-menu-dismiss" onPointerDown={close} />
      <div
        ref={menu}
        className="block-menu"
        role="menu"
        aria-label="添加内容菜单"
        onKeyDown={(e) => {
          const buttons = Array.from(
            e.currentTarget.querySelectorAll("button"),
          );
          const i = buttons.indexOf(e.target as HTMLButtonElement);
          const last = buttons.length - 1;
          const next: Record<string, number> = {
            Home: 0,
            End: last,
            ArrowDown: i === 0 ? 1 : Math.min(last, i + 2),
            ArrowUp: Math.max(0, i - 2),
            ArrowLeft: Math.max(0, i - 1),
            ArrowRight: Math.min(last, i + 1),
          };
          if (e.key === "Escape" || e.key === "Tab") {
            close();
            return;
          }
          if (Object.hasOwn(next, e.key)) {
            e.preventDefault();
            buttons[next[e.key]].focus();
          }
        }}
      >
        {choices.map(({ kind, label, Icon, columns }, index) => (
          <button
            key={label}
            role="menuitem"
            tabIndex={index === 0 ? 0 : -1}
            aria-label={label}
            onClick={() => choose(kind, columns)}
          >
            <Icon size={16} aria-hidden="true" />
            {columns === 3 ? "左中右三栏" : label}
          </button>
        ))}
      </div>
    </>
  );
}
