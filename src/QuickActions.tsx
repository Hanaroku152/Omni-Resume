import { useEffect, type RefObject, useState } from "react";
import { LayoutTemplate, Paintbrush, Shapes, FileDown, X } from "lucide-react";
import type { Line, Resume } from "./flow";
import { MarkPicker } from "./MarkPicker";
import type { Selection } from "./marks";
import { companyIcons, inline } from "./render";
import { paintRow } from "./editingActions";

type Action =
  | { type: "brush"; from?: Line }
  | { type: "icon"; selection: Selection };
export function QuickActions({
  trigger,
  doc,
  selected,
  apply,
  fit,
  fitting,
  templatesOpen,
  onToggleTemplates,
  disabled,
}: {
  trigger: RefObject<((id: string) => void) | null>;
  doc: Resume;
  selected: string;
  apply: (doc: Resume) => void;
  fit: () => void;
  fitting: boolean;
  templatesOpen: boolean;
  onToggleTemplates: () => void;
  disabled: boolean;
}) {
  const [action, setAction] = useState<Action | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  useEffect(() => {
    trigger.current = (id) => {
      setAction(null);
      setTarget(id);
    };
    return () => {
      trigger.current = null;
    };
  }, [trigger]);
  const row = doc.lines.find((l) => l.id === target && l.kind !== "blank");
  function insert(line: Line, { key, src, title }: Selection) {
    const pictures = doc.pictures.filter(
      (p) =>
        !(p.anchor === line.id && (p.entryIcon || p.inlineLogo)) &&
        (!p.inlineLogo || doc.lines.some((l) => l.id === p.anchor)),
    );
    if (src) {
      if (pictures.filter((p) => p.inlineLogo).length >= 32) {
        window.alert("一份简历最多添加 32 个图片图标。");
        return;
      }
      pictures.push({
        id: crypto.randomUUID(),
        anchor: line.id,
        inlineLogo: true,
        src,
        label: "图标 · " + title,
        x: 0,
        y: 0,
        w: 16,
        h: 16,
        page: 0,
      });
    }

    const text = line.text.replace(/^:([a-z]+):/, (match, id) =>
      Object.hasOwn(companyIcons, id) ? "" : match,
    );
    apply({
      ...doc,
      pictures,
      lines: doc.lines.map((l) =>
        l.id === line.id
          ? { ...l, text: (key && !src ? ":" + key + ":" : "") + text }
          : l,
      ),
    });
  }
  function choose(selection: Selection) {
    setTarget(null);
    if (row) insert(row, selection);
    else setAction({ type: "icon", selection });
  }
  useEffect(() => {
    if (!action) return;
    if (disabled) {
      setAction(null);
      return;
    }
    const cancel = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAction(null);
    };
    const pick = (e: MouseEvent) => {
      const node = (e.target as Element).closest<HTMLElement>(
        "[data-simple],.paper-workspace [data-edit]",
      );
      if (!node) return;
      const line = doc.lines.find(
        (l) => l.id === (node.dataset.simple || node.dataset.edit),
      );
      if (!line || line.kind === "blank") return;
      e.preventDefault();
      e.stopPropagation();
      if (action.type === "icon") insert(line, action.selection);
      else if (!action.from) {
        setAction({ type: "brush", from: line });
        return;
      } else {
        apply(paintRow(doc, action.from, line));
        if (matchMedia("(prefers-reduced-motion: no-preference)").matches) {
          node.animate([{backgroundColor:"#ffda7766"}, {backgroundColor:"transparent"}], {duration:460});
        }
      }
      setAction(null);
    };
    document.addEventListener("click", pick, true);
    document.addEventListener("keydown", cancel);
    return () => {
      document.removeEventListener("click", pick, true);
      document.removeEventListener("keydown", cancel);
    };
  }, [action, doc, disabled, apply]);
  return (
    <div className="quick-actions">
      <button
        type="button"
        aria-label="格式刷"
        title="选中一行，点击格式刷，再点击目标行"
        disabled={disabled}
        aria-pressed={action?.type === "brush"}
        onClick={() =>
          setAction(
            action?.type === "brush"
              ? null
              : {
                  type: "brush",
                  from: doc.lines.find(
                    (l) => l.id === selected && l.kind !== "blank",
                  ),
                },
          )
        }
      >
        <Paintbrush style={action?.type==="brush" ? {color:doc.settings.accent} : undefined} />
        <span>格式刷</span>
      </button>
      <button
        type="button"
        aria-label="图标库"
        title="插入或替换行首图标"
        disabled={disabled}
        onClick={() => {
          setAction(null);
          setTarget(selected);
        }}
      >
        <Shapes />
        <span>图标库</span>
      </button>
      <button
        type="button"
        aria-label="优化至一页"
        title="预览一页排版"
        disabled={disabled}
        onClick={() => {
          setAction(null);
          fit();
        }}
      >
        <i className="merge-paper" data-fitting={fitting} aria-hidden="true"><FileDown /><FileDown /></i>
        <span>优化至一页</span>
      </button>
      <button
        type="button"
        className="template-toggle"
        aria-label="模板"
        aria-expanded={templatesOpen}
        title={templatesOpen ? "收起模板与内容" : "展开模板与内容"}
        disabled={disabled && !templatesOpen}
        onClick={() => {
          setAction(null);
          onToggleTemplates();
        }}
      >
        <LayoutTemplate />
        <span>模板</span>
      </button>
      {action && (
        <div role="status" className="action-tip">
          {action.type === "icon" ? (
            action.selection.src ? (
              <img src={action.selection.src} alt="" />
            ) : (
              <span
                aria-hidden
                dangerouslySetInnerHTML={{
                  __html: inline(":" + action.selection.key + ":"),
                }}
              />
            )
          ) : (
            <Paintbrush aria-hidden />
          )}
          <span className="action-instruction">
            {action.type === "icon"
              ? "点击要插入图标的行"
              : action.from
                ? "点击目标行套用格式"
                : "点击要复制格式的行"}
          </span>
          <kbd>Esc</kbd>
          <button aria-label="取消操作" onClick={() => setAction(null)}>
            <X />
          </button>
        </div>
      )}
      {target !== null && (
        <MarkPicker
          row={row}
          close={() => setTarget(null)}
          choose={choose}
          uploads={doc.pictures
            .filter((p) => p.inlineLogo && p.label === "图标 · 上传图片")
            .map((p) => ({
              id: p.id,
              src: p.src,
              title: "上传图片",
              terms: "上传图片",
              group: "上传",
            }))}
          removable={
            !!row &&
            (Object.hasOwn(
              companyIcons,
              /^:([a-z]+):/.exec(row.text)?.[1] ?? "",
            ) ||
              doc.pictures.some(
                (p) => (p.entryIcon || p.inlineLogo) && p.anchor === row.id,
              ))
          }
        />
      )}
    </div>
  );
}
