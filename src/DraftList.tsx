import { useState } from "react";
import { Check, Search } from "lucide-react";
import type { DocEntry } from "./docs";

function Outline({ doc }: { doc: DocEntry["doc"] }) {
  const accent = doc.settings.accent;
  const page =
    doc.freeform?.base === "flow" && doc.lines.some((l) => l.text)
      ? undefined
      : doc.freeform?.pages[0];
  return (
    <svg className="draft-outline" aria-hidden="true" viewBox="0 0 40 56">
      {page
        ? page.canvas.objects
            .slice(0, 60)
            .map((o, i) => (
              <rect
                key={i}
                x={(Number(o.left ?? 0) * 40) / page.width}
                y={(Number(o.top ?? 0) * 56) / page.height}
                width={(Number(o.width ?? 0) * 40) / page.width}
                height={(Number(o.height ?? 0) * 56) / page.height}
                fill={i % 3 ? "#bcc0c6" : accent}
                opacity={0.65}
              />
            ))
        : doc.lines.slice(0, 16).map((l, i) => {
            if (!l.text) return null;
            const title = l.kind === "name",
              section = l.kind === "section";
            const width = title
              ? 12
              : section
                ? 32
                : Math.min(32, 4 + l.text.length * 0.75);
            return (
              <rect
                key={i}
                x={title ? 14 : 4}
                y={5 + i * 3}
                width={width}
                height={title ? 2 : 1.2}
                rx=".55"
                fill={
                  section
                    ? accent
                    : title || l.kind === "entry"
                      ? "#62676e"
                      : "#c7cbd0"
                }
              />
            );
          })}
    </svg>
  );
}

function edited(time: number) {
  const d = new Date(time);
  const clock = d.toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return "今天 " + clock;
  return (
    (d.getFullYear() === now.getFullYear() ? "" : d.getFullYear() + "/") +
    (d.getMonth() + 1) +
    "/" +
    d.getDate() +
    " " +
    clock
  );
}

export function DraftList({
  docs,
  activeId,
  open,
  close,
}: {
  docs: DocEntry[];
  activeId: string;
  open: (id: string) => void;
  close: () => void;
}) {
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const matches = docs
    .filter((d) => d.name.toLowerCase().includes(term))
    .sort((a, b) => b.updatedAt - a.updatedAt);
  return (
    <div
      className="draft-picker"
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === "Escape") {
          e.preventDefault();
          close();
          return;
        }
        if (e.target instanceof HTMLInputElement && e.key === "Enter") {
          e.preventDefault();
          if (matches.length) open(matches[0].id);
          return;
        }
        if (!["ArrowDown", "ArrowUp"].includes(e.key)) return;
        e.preventDefault();
        const nodes = Array.from(
          e.currentTarget.querySelectorAll<HTMLElement>("input,button"),
        );
        const index = nodes.indexOf(e.target as HTMLElement);
        nodes[
          (index + nodes.length + (e.key === "ArrowDown" ? 1 : -1)) %
            nodes.length
        ].focus();
      }}
    >
      <div className="doc-menu-head">
        <strong>我的简历</strong>
        <small>
          {term
            ? matches.length + " 份匹配"
            : "最近编辑 · " + docs.length + " 份"}
        </small>
      </div>
      <label className="draft-search">
        <Search size={15} />
        <input
          type="search"
          autoFocus
          aria-label="搜索简历名称"
          placeholder="搜索简历名称"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div className="doc-list" role="menu" aria-label="我的简历">
        {matches.map((item) => (
          <button
            key={item.id}
            role="menuitemradio"
            aria-label={item.name}
            aria-checked={item.id === activeId}
            className={item.id === activeId ? "active" : ""}
            title={item.name}
            onClick={() => open(item.id)}
          >
            <Outline doc={item.doc} />
            <span>
              <b>{item.name}</b>
              <small>
                {item.id === activeId ? "正在编辑 · " : ""}
                {edited(item.updatedAt)}
              </small>
            </span>
            {item.id === activeId && <Check size={15} />}
          </button>
        ))}
      </div>
      {!matches.length && <p role="status">没找到这份简历，试试只搜几个字</p>}
    </div>
  );
}
