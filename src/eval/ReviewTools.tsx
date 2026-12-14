import { useImperativeHandle, useMemo, useState, useEffect, useLayoutEffect, type RefObject } from "react";
import {
  ClipboardCheck,
  RotateCw,
  FileText,
  X,
  MessageSquareText,
} from "lucide-react";
import type { Resume } from "../flow";
import type { Session } from "./ReviewPanel";
import { liveNotes, reviewReady } from "./reviewExperience";
import { quoteRange } from "./anchors";
import "./reviewTools.css";

const prompted = new Set<string>();
function seen(id: string) {
  try {
    return prompted.has(id) || localStorage.getItem(id) === "1";
  } catch {
    return prompted.has(id);
  }
}
export function ReviewTrigger({
  doc,
  id,
  session,
  changed,
  blocked,
  quiet,
  preparing,
  status,
  start,
  reopen,
}: {
  doc: Resume;
  id: string;
  session?: Session;
  changed: boolean;
  blocked: boolean;
  quiet: boolean;
  preparing: boolean;
  status: string;
  start: () => void;
  reopen: () => void;
}) {
  const [bubble, setBubble] = useState(false);
  const token = "omni:review-cue:" + id + (session ? ":again" : ":first");
  const eligible = !blocked && !quiet && !status && (!session || changed);
  useEffect(() => {
    if (!eligible || seen(token)) return;
    let hide = 0;
    const timer = window.setTimeout(() => {
      if (
        document.hidden ||
        document.querySelector("dialog[open]") ||
        !reviewReady(doc)
      )
        return;
      prompted.add(token);
      try {
        localStorage.setItem(token, "1");
      } catch {}
      setBubble(true);
      hide = window.setTimeout(() => setBubble(false), 6500);
    }, 4500);
    return () => {
      clearTimeout(timer);
      clearTimeout(hide);
      setBubble(false);
    };
  }, [doc, eligible, token]);
  const view = !!session && !changed && !status;
  const label = preparing
    ? "准备评测…"
    : status || (view ? "查看报告" : session ? "重新评测" : "简历评测");
  return (
    <div className="review-dock">
      <button
        type="button"
        className={"review-trigger" + (bubble ? " review-hop" : "")}
        disabled={blocked}
        aria-label={
          view
            ? label
            : "简历评测" + (label === "简历评测" ? "" : " · " + label)
        }
        title={label}
        aria-busy={preparing || status.startsWith("评测中")}
        onClick={() => {
          setBubble(false);
          view ? reopen() : start();
        }}
      >
        <ClipboardCheck size={17} />
        <span>{label}</span>
        {status === "查看报告" && <i className="review-sparkles" aria-hidden="true" />}
        {bubble && <i aria-hidden>✦</i>}
      </button>
      {session && !status && (
        <button
          className="review-repeat"
          disabled={blocked}
          aria-label={view ? "简历评测 · 重新评测" : "回到报告"}
          title={view ? "重新评测" : "回到报告（修改前）"}
          onClick={view ? start : reopen}
        >
          {view ? <RotateCw size={18} /> : <FileText size={19} />}
          <span>{view ? "重新评测" : "回到报告"}</span>
        </button>
      )}
      {bubble && (
        <div className="review-invite" role="status">
          <button onClick={start}>
            {session
              ? "简历有更新，看看这次改得怎么样？"
              : "完成得差不多了？让我来评审一下你的简历吧~"}
          </button>
          <button aria-label="关闭评测提示" onClick={() => setBubble(false)}>
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
}

const announced = new WeakSet<Session>();
export function ReviewMarks({
  marksRef,
  onEdit,
  session,
  doc,
  workspace,
  locate,
  pages,
}: {
  marksRef: RefObject<import("../review").LocateReview | null>;
  onEdit: (id: string, note: NonNullable<Session["notes"]>[number], original: string) => boolean;
  session: Session;
  doc: Resume;
  workspace: RefObject<HTMLDivElement | null>;
  locate: (id: string) => void;
  pages: unknown;
}) {
  const [open, setOpen] = useState(false);
  const [animate] = useState(() => !announced.has(session));
  useEffect(() => { announced.add(session); }, [session]);
  const notes = useMemo(() => liveNotes(session, doc), [session, doc]);
  const [selection, selectNote] = useState<{note: typeof notes[number]["note"]; id: string; target?: number}>();
  const current = notes.find(n => n.note === selection?.note) ?? notes[0];
  const id = current?.ids.find(i => i === selection?.id) ?? current?.id;
  const anchor = current?.note.targets?.[selection?.target ?? -1] ?? current?.note.targets?.find(t => t.id === id);
  useImperativeHandle(marksRef, () => (line, note, target) => {
    const item = notes.find(n => n.note === note && n.ids.includes(line));
    if (!item) return "deleted";
    selectNote({note, id: line, target});
    setOpen(true);
    locate(line);
    return item.changed ? "changed" : "ok";
  });
  useLayoutEffect(() => {
    const root = workspace.current;
    if (!open || !root || !notes.length) return;
    const marked: HTMLElement[] = [];
    root.querySelectorAll<HTMLElement>("[data-line]").forEach((el) => {
      const first = notes.findIndex((n) => n.ids.includes(el.dataset.line!));
      if (first < 0) return;
      el.dataset.reviewMark = notes[first].note.type;
      if (el.dataset.line === id) {
        el.dataset.reviewCurrent = "";
        el.dataset.reviewMark = current.note.type;
      }
      marked.push(el);
    });
    if (anchor?.exact && !current.changed && CSS.highlights && typeof Highlight !== "undefined") {
      const range = quoteRange(marked.filter(el => el.dataset.line === id), anchor);
      if (range) CSS.highlights.set("review-quote", new Highlight(range));
    }
    const select = (event: MouseEvent) => {
      const id = (event.target as HTMLElement).closest<HTMLElement>(
        "[data-review-mark]",
      )?.dataset.line;
      if (!id) return;
      const next = notes.find(n => n.ids.includes(id));
      if (next) selectNote({note: next.note, id});
    };
    root.addEventListener("click", select, true);
    return () => {
      CSS.highlights?.delete("review-quote");
      root.removeEventListener("click", select, true);
      marked.forEach(el => { delete el.dataset.reviewMark; delete el.dataset.reviewCurrent; });
    };
  }, [notes, current, id, anchor, open, pages, workspace]);
  if (!current) return null;
  const move = (offset: number) => {
    const next =
      (notes.indexOf(current) + offset + notes.length) % notes.length;
    selectNote(notes[next]);
    locate(notes[next].id);
  };
  return (
    <div className="review-marks">
      <button
        aria-pressed={open}
        className={animate ? "review-hop" : undefined}
        title={open ? "隐藏批注" : "显示评测批注"}
        aria-label={"批注 " + notes.length}
        onClick={() => { if (!open) locate(id); setOpen(!open); }}
      >
        <MessageSquareText size={15} />
        <span>批注</span><b>{notes.length}</b>
      </button>
      {open && (
        <aside
          className="review-card"
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
          }}
        >
          <header>
            <strong>{current.note.title}</strong>
            <button aria-label="关闭批注" onClick={() => setOpen(false)}>
              <X size={15} />
            </button>
          </header>
          {current.changed && <strong className="changed-note">原文已修改，批注仅供参考</strong>}
          {anchor?.exact && <blockquote>{anchor.exact}</blockquote>}
          <p>{current.note.body}</p>
          {current.note.alternatives?.map(option=><p key={option}>{option}</p>)}
          {current.note.fill && <p>{current.note.fill}</p>}
          {!current.changed && <button onClick={() => onEdit(id, current.note, session.originals.get(id) ?? "")}>
            {current.note.edit?.draft && current.note.edit.original === session.originals.get(id) ? "预览改写并确认" : "编辑原文"}
          </button>}
          <footer>
            <button onClick={() => move(-1)}>上一条</button>
            {notes.indexOf(current) + 1}/{notes.length}
            <button onClick={() => move(1)}>下一条</button>
            <button onClick={() => locate(id)}>定位原文</button>
          </footer>
        </aside>
      )}
    </div>
  );
}
