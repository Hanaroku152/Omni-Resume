import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Search, Upload, X } from "lucide-react";
import { inline } from "./render";
import {
  builtins,
  findMarks,
  loadMarks,
  normalize,
  snapshotMark,
  type Mark,
  type Selection,
} from "./marks";
import type { Line } from "./flow";

const storage = "resume.recentMarks.v1";
function recentIds(): string[] {
  try {
    const data = JSON.parse(localStorage.getItem(storage) || "[]");
    return Array.isArray(data)
      ? data.filter((v) => typeof v === "string").slice(0, 18)
      : [];
  } catch {
    return [];
  }
}
let cache: ReturnType<typeof loadMarks> | undefined;

export function MarkPicker({
  row,
  removable,
  choose,
  close,
  uploads,
}: {
  row?: Line;
  removable: boolean;
  choose: (selection: Selection) => void;
  close: () => void;
  uploads: Mark[];
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    grid = useRef<HTMLDivElement>(null),
    search = useRef<HTMLInputElement>(null),
    upload = useRef<HTMLInputElement>(null);
  const [marks, setMarks] = useState(builtins),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [query, setQuery] = useState(""),
    [group, setGroup] = useState("全部"),
    [mono, setMono] = useState(false),
    [page, setPage] = useState(0);
  const [recent] = useState(recentIds);
  useEffect(() => {
    dialog.current?.showModal();
    search.current?.focus();
    (cache ??= loadMarks()).then(setMarks).catch(() => {
      cache = undefined;
      setError("扩展图标暂时无法读取，可使用内置图标或上传图片。");
    });
  }, []);
  const results = useMemo(
    () =>
      findMarks([...marks, ...uploads], query, group, recent, row?.text || ""),
    [marks, uploads, query, group, recent, row],
  );
  const [directory, setDirectory] = useState<string[][]>([]);
  useEffect(() => {
    if (!query || results.length || directory.length) return;
    fetch(import.meta.env.BASE_URL + "crests/directory.json")
      .then((r) => r.json())
      .then(setDirectory)
      .catch(() => {});
  }, [query, results.length, directory.length]);
  const missing =
    !results.length &&
    (group === "全部" || group === "高校") &&
    normalize(query) &&
    directory.find(
      ([title, terms]) =>
        title.includes(normalize(query)) || terms.includes(normalize(query)),
    );
  const count = 30;
  useEffect(() => {
    grid.current?.scrollTo(0, 0);
  }, [query, group, page]);
  function resetSearch(all = false) {
    setQuery("");
    if (all) setGroup("全部");
    setPage(0);
    setError("");
    search.current?.focus();
  }

  function moveFocus(event: React.KeyboardEvent<HTMLDivElement>) {
    const root = grid.current;
    if (!root || event.altKey || event.ctrlKey || event.metaKey) return;
    const buttons = Array.from(root.querySelectorAll("button"));
    const index = buttons.indexOf(event.target as HTMLButtonElement);
    if (index < 0) return;
    const columns =
      getComputedStyle(root).gridTemplateColumns.split(" ").length;
    const offsets: Record<string, number> = {
      ArrowRight: 1,
      ArrowLeft: -1,
      ArrowDown: columns,
      ArrowUp: -columns,
      Home: -index,
      End: buttons.length - index - 1,
    };
    if (!Object.hasOwn(offsets, event.key)) return;
    event.preventDefault();
    const next = index + offsets[event.key];
    if (next < 0 && event.key === "ArrowUp") search.current?.focus();
    else buttons[next]?.focus();
  }

  async function select(m: Mark) {
    if (busy) return;
    setBusy(true);
    try {
      let src = m.src;
      if (mono && !src) {
        const el = document.createElement("div");
        el.innerHTML = inline(":" + m.id + ":");
        const vector = el.querySelector("svg");
        if (vector) {
          vector.setAttribute("xmlns", "http://www.w3.org/2000/svg");
          vector.setAttribute("width", "192");
          vector.setAttribute("height", "192");
          src = "data:image/svg+xml," + encodeURIComponent(vector.outerHTML);
        } else src = el.querySelector("img")?.src;
      }
      const picture = src
        ? await snapshotMark(src, mono, m.id === "unicfau")
        : undefined;
      if (!dialog.current?.open) return;
      if (m.group !== "上传") {
        try {
          localStorage.setItem(
            storage,
            JSON.stringify(
              [m.id, ...recent.filter((v) => v !== m.id)].slice(0, 18),
            ),
          );
        } catch {
          /* Storage may be disabled. */
        }
      }
      choose({ key: m.id, src: picture, title: m.title });
    } catch {
      setError("无法读取这张图片，请换一张。");
    } finally {
      setBusy(false);
    }
  }
  async function local(file?: File) {
    if (!file) return;
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
      file.size > 1500000
    ) {
      setError("请上传 1.5 MB 以内的 PNG、JPG 或 WebP 图片。");
      return;
    }
    const src = URL.createObjectURL(file);
    try {
      await select({
        id: "upload",
        title: "上传图片",
        group: "上传",
        terms: "",
        src,
      });
    } finally {
      URL.revokeObjectURL(src);
    }
  }
  return (
    <dialog
      className="icon-picker"
      ref={dialog}
      aria-label="选择行首图标"
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div>
        <header>
          <strong>图标库</strong>
          <span className="mark-count" role="status">{busy ? "正在插入…" : results.length.toLocaleString("zh-CN") + " 个图标"}</span>
          <button aria-label="关闭图标库" onClick={close}>
            <X />
          </button>
        </header>
        <p>
          {row
            ? "选择图标添加到当前行，保留原有文字和链接。"
            : "选好图标后，点击简历中的目标行。"}
        </p>
        <div className="mark-search">
          <Search aria-hidden />
          <input
            ref={search}
            aria-label="搜索图标"
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.keyCode === 229 || busy)
                return;
              if (e.key === "ArrowDown") {
                e.preventDefault();
                grid.current?.querySelector("button")?.focus();
              } else if (
                e.key === "Enter" &&
                query.trim() &&
                results.length === 1
              ) {
                e.preventDefault();
                void select(results[0]);
              }
            }}
            placeholder="搜索高校、品牌或技术名称"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
              setError("");
            }}
          />
          {query && (
            <button
              type="button"
              aria-label="清空搜索"
              onClick={() => resetSearch()}
            >
              <X size={14} />
            </button>
          )}
        </div>
        <nav aria-label="图标分类">
          {[
            "全部",
            "最近",
            "高校",
            "品牌",
            "AI",
            "技术",
            ...(uploads.length ? ["上传"] : []),
          ].map((g) => (
            <button
              key={g}
              aria-pressed={g === group}
              onClick={() => {
                setGroup(g);
                setPage(0);
                setError("");
              }}
            >
              {g}
            </button>
          ))}
        </nav>
        <div
          ref={grid}
          onKeyDown={moveFocus}
          className={"icon-grid" + (mono ? " is-gray" : "")}
          aria-busy={busy}
        >
          {results.slice(page * count, (page + 1) * count).map((m) => (
            <button
              type="button"
              key={m.id}
              title={m.title.length > 8 ? m.title : undefined}
              aria-label={m.title}
              disabled={busy}
              onClick={() => void select(m)}
            >
              {m.src ? (
                <span>
                  <img
                    style={
                      m.id === "unicfau"
                        ? { objectFit: "cover", objectPosition: "left" }
                        : undefined
                    }
                    src={m.src}
                    loading="lazy"
                    alt=""
                  />
                </span>
              ) : (
                <span
                  aria-hidden
                  dangerouslySetInnerHTML={{ __html: inline(":" + m.id + ":") }}
                />
              )}
              <small>{m.title}</small>
            </button>
          ))}
          {!results.length && (
            <p className="mark-empty">
              <Search size={23} aria-hidden />
              {missing
                ? missing[0] + " 尚未收录校徽，可上传本地图片。"
                : group === "最近" && !query
                  ? "选用过的图标会出现在这里。"
                  : "没有匹配的图标，试试其他名称或上传图片。"}
              {(query || group !== "全部") && (
                <button onClick={() => resetSearch(true)}>查看全部图标</button>
              )}
            </p>
          )}
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="mark-tools">
          <input
            hidden
            type="file"
            ref={upload}
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              void local(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <button onClick={() => upload.current?.click()}>
            <Upload size={16} aria-hidden />
            上传
          </button>
          <button aria-pressed={mono} onClick={() => setMono(!mono)}>
            <i className="mark-switch" aria-hidden />灰度
          </button>
          {removable && (
            <button
              aria-label="移除行首图标"
              onClick={() => choose({ key: "" })}
            >
              移除<span>行首图标</span>
            </button>
          )}

          {results.length > count && (
            <div className="mark-pages">
              <button
                disabled={!page}
                onClick={() => setPage(page - 1)}
                aria-label="上一页"
              >
                <ChevronLeft size={15} />
              </button>
              <span aria-live="polite">{page + 1} / {Math.ceil(results.length / count)}</span>
              <button
                disabled={(page + 1) * count >= results.length}
                onClick={() => setPage(page + 1)}
                aria-label="下一页"
              >
                <ChevronRight size={15} />
              </button>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
