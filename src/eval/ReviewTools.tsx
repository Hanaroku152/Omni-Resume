import {CommentIcon, ReviewIcon} from "../design/MotionIcons";
import { ReviewEmblem } from "../ReviewEmblem";
import { createPortal } from "react-dom";
import { useRef, useSyncExternalStore, useImperativeHandle, useMemo, useState, useEffect, useLayoutEffect, type RefObject } from "react";
import {

  RotateCw,
  X,
  Check, Undo2, ChevronLeft, ChevronRight, LocateFixed, PencilLine,
  ScanSearch, WandSparkles, Star, CircleCheck, CircleMinus, FilePenLine,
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
  const view = !!session && !status;
  const label = preparing
    ? "准备评测…"
    : status || (view ? (changed ? "上次报告" : "查看报告") : "简历评测");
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
        <ReviewIcon/>
        <span>{label}</span>
        {status === "查看报告" && <i className="review-sparkles" aria-hidden="true" />}
        {bubble && <i aria-hidden>✦</i>}
      </button>
      {session && !status && (
        <button
          className="review-repeat"
          disabled={blocked}
          aria-label="简历评测 · 重新评测"
          title="重新评测"
          onClick={start}
        >
          <RotateCw size={18} />
          <span>重新评测</span>
        </button>
      )}
      {bubble && (
        <div className="review-invite" role="status">
          <button onClick={start}>
            {session
              ? "简历有更新，看看这次改得怎么样？"
              : "写得差不多了？一起看看哪里还能改"}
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

const noteIcons = {
  核对: ScanSearch, 修改: PencilLine, 优化: WandSparkles, 亮点: Star,
  已核对: CircleCheck, 已忽略: CircleMinus, 已修改: FilePenLine,
};

export function ReviewMarks({
  reassess,
  marksRef,
  onEdit,
  session,
  doc,
  workspace,
  locate,
  pages,
}: {
  reassess: () => void;
  marksRef: RefObject<import("../review").LocateReview | null>;
  onEdit: (id: string, note: NonNullable<Session["notes"]>[number], original: string, afterApply: () => void) => boolean;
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
  const { progress } = session;
  const decisions = useSyncExternalStore(progress.subscribe, progress.snapshot);
  type Item = typeof notes[number];
  const group = (item: Item) => item.note.type === "亮点" ? 2 :
    item.changed ? 3 : decisions[item.index] !== "pending" ? 1 : 0;
  const lists = [0,1,2,3].map(i => notes.filter(n => group(n) === i));
  const pending = lists[0].length;
  const handled = lists[1].length;
  const previous = useRef({progress, pending, handled, open});
  const [celebrate, setCelebrate] = useState(false);
  useEffect(() => {
    const last = previous.current;
    previous.current = {progress, pending, handled, open};
    if (open && last.open && last.progress === progress && last.pending > 0 &&
        pending === 0 && !lists[3].length && handled > last.handled) {
      setCelebrate(true);
      const timer = window.setTimeout(() => setCelebrate(false), 1800);
      return () => window.clearTimeout(timer);
    }
    setCelebrate(false);
  }, [progress, pending, handled, open]);
  const current = notes.find(n => n.note === selection?.note) ?? lists[0][0] ?? notes[0];
  const tab = current ? group(current) : 0;
  const visible = lists[tab];
  const listRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const container = listRef.current;
    const row = container?.querySelector<HTMLElement>("[data-active]");
    if (!container || !row) return;
    const reveal = () => {
      const bounds = row.getBoundingClientRect();
      const viewport = container.getBoundingClientRect();
      // In the compact drawer, start with the selected card instead of a clipped row.
      if (viewport.height < bounds.height + 80 || bounds.top < viewport.top || bounds.bottom > viewport.bottom)
        container.scrollTop += bounds.top - viewport.top - 6;
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(container);
    return () => observer.disconnect();
  }, [open, current?.note, tab]);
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
      const first = visible.findIndex((n) => n.ids.includes(el.dataset.line!));
      if (first < 0) return;
      el.dataset.reviewMark = visible[first].note.type;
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
      const clicked = (event.target as HTMLElement).closest<HTMLElement>(
        "[data-review-mark]",
      )?.dataset.line;
      if (!clicked || clicked === id) return;
      const next = visible.find(n => n.ids.includes(clicked));
      if (next) selectNote({note: next.note, id: clicked});
    };
    root.addEventListener("click", select, true);
    return () => {
      CSS.highlights?.delete("review-quote");
      root.removeEventListener("click", select, true);
      marked.forEach(el => { delete el.dataset.reviewMark; delete el.dataset.reviewCurrent; });
    };
  }, [notes, decisions, current, id, anchor, open, pages, workspace, tab]);
  // Advance only after an explicit confirmation, never during typing.
  const applied = useRef<number | null>(null);
  useLayoutEffect(() => {
    const index = applied.current;
    if (index == null) return;
    applied.current = null;
    const edited = notes.find(n => n.index === index);
    const next = edited?.changed ? lists[0].find(n => n.index > index) ?? lists[0][0] : undefined;
    if (next) {
      selectNote({note: next.note, id: next.id});
      locate(next.id);
    } else if (id) locate(id);
  }, [doc]);
  if (!current) return null;
  const currentText = doc.lines.find(line => line.id === id)?.text ?? "";
  const pick = (item: Item) => {
    selectNote({note: item.note, id: item.id});
    locate(item.id);
  };
  const position = visible.indexOf(current);
  const decide = (value: "verified" | "ignored" | "pending") => {
    progress.decide(current.index, value);
    if (value !== "pending" && visible.length > 1) pick(visible[(position + 1) % visible.length]);
  };
  const host = workspace.current?.parentElement;
  const canPreview = current.note.edit?.draft && current.note.edit.original === currentText;
  const label = (item: Item): keyof typeof noteIcons => item.changed ? "已修改" :
    decisions[item.index] === "verified" ? "已核对" : decisions[item.index] === "ignored" ? "已忽略" :
    item.note.type === "亮点" ? "亮点" : item.note.severity === "优先" ? "核对" :
    item.note.severity === "优化" ? "优化" : "修改";
  return (
    <div className="review-marks">
      <button
        aria-pressed={open}
        className={animate ? "review-hop" : undefined}
        title={open ? "隐藏批注" : "显示评测批注"}
        aria-label={"批注，" + pending + " 项待处理"}
        onClick={() => { if (!open) locate(id); setOpen(!open); }}
      >
        <CommentIcon done={!pending && !lists[3].length && lists[1].length>0}/>
        <span>批注</span>{pending > 0 && <b>{pending}</b>}
      </button>
      {open && host && createPortal(
        <aside className="review-card" aria-label="简历批注" onKeyDown={e => {
          if (e.key === "Escape") setOpen(false);
        }}>
          <header>
            <ReviewEmblem key={tab} kind={tab === 0 ? "edit" : tab === 1 ? "done" : "star"}/>
            <strong>简历批注</strong>
            {!pending && handled+lists[3].length > 0 && <small role="status">{lists[3].length>0
              ? <button onClick={()=>{setOpen(false);reassess();}}>重新评测</button>
              : lists[1].every(n=>decisions[n.index]==="ignored") ? "没有待处理的批注了" : "都处理好啦"}</small>}
            <button aria-label="关闭批注" onClick={() => setOpen(false)}><X size={17}/></button>
          </header>
          <div className="review-filters" role="group" aria-label="筛选批注">
            {["待处理","已处理","亮点",...(lists[3].length?["待复评"]:[])].map((name,i) => (
              <button key={name} disabled={!lists[i].length} aria-pressed={tab === i}
                onClick={() => pick(lists[i][0])}>{name} <b key={lists[i].length}>
                  {lists[i].length}
                  {i === 0 && celebrate && <svg className="review-clear" aria-hidden="true" viewBox="0 0 20 20">
                    <circle cx="10" cy="10" r="10" fill="#ffdc83"/>
                    <path d="M5 10l3.4 3.4L15 6.8" pathLength="1" fill="none" stroke="#1d304c" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    <g fill="var(--gold)">
                      <path d="M22 -6Q22 -1 27 -1Q22 -1 22 4Q22 -1 17 -1Q22 -1 22 -6"/>
                      <path d="M-2 13Q-2 17 2 17Q-2 17 -2 21Q-2 17 -6 17Q-2 17 -2 13"/>
                    </g>
                  </svg>}
                </b></button>
            ))}
          </div>
          <div className="review-queue" ref={listRef}>
            {visible.map(item => {
              const {note, index} = item;
              const active = current === item;
              const kind = label(item);
              const Icon = noteIcons[kind];
              return <article key={index} data-active={active ? "" : undefined} data-kind={kind}>
                <button className="review-row" aria-expanded={active} onClick={() => pick(item)}>
                  <span className="review-symbol" title={kind}><Icon size={19} aria-hidden="true"/></span>
                  <span className="review-kind">{kind}</span>
                  <strong>{note.title}</strong>
                  {!active && <ChevronRight size={15} aria-hidden="true"/>}
                </button>
                {active && <div className="review-reason">
                  {current.changed && <strong className="changed-note">这段你改过了，批注对应的是原稿</strong>}
                  {(note.targets?.length??0)>1 && <div className="review-references">
                    {note.targets?.map((ref,k)=>ref.id && item.ids.includes(ref.id) && <button key={k}
                      aria-pressed={anchor===ref} onClick={()=>{selectNote({note,id:ref.id!,target:k});locate(ref.id!);}}>
                      {ref.exact||"原文 "+(k+1)}
                    </button>)}
                  </div>}
                  {(note.targets?.length??0)<=1 && anchor?.exact && <blockquote><span>{anchor.exact}</span></blockquote>}
                  <p>{note.body}</p>
                  {note.edit?.action && !note.edit.draft && note.edit.action!==note.body && <p>{note.edit.action}</p>}
                  {note.alternatives?.map(option=><p key={option}>{option}</p>)}
                  {note.fill && <p>{note.fill}</p>}
                  {!!note.details?.length && <details>
                    <summary>补充意见 · {note.details.length}</summary>
                    {note.details.map((detail,i)=><p key={i}>{detail.body}</p>)}
                  </details>}
                  {!current.changed && tab !== 2 && <div className="review-actions">
                    <button className="review-revise" onClick={() => onEdit(id, note, currentText, () => { applied.current = index; })}>
                      <PencilLine size={14}/>{canPreview ? "预览改写" : "编辑原文"}
                    </button>
                    {tab === 0 ? <>
                      <button onClick={() => decide("verified")}><Check size={15}/>标为已核对</button>
                      <button onClick={() => decide("ignored")}>忽略</button>
                    </> : <button onClick={() => decide("pending")}><Undo2 size={14}/>恢复待处理</button>}
                  </div>}
                </div>}
              </article>;
            })}
          </div>
          <footer>
            <button disabled={!position} aria-label="上一条" onClick={() => pick(visible[position-1])}><ChevronLeft size={17}/></button>
            <span aria-live="polite">{position + 1} / {visible.length}</span>
            <button disabled={position === visible.length-1} aria-label="下一条" onClick={() => pick(visible[position+1])}><ChevronRight size={17}/></button>
            <button onClick={() => locate(id)}><LocateFixed size={15}/>定位原文</button>
          </footer>
        </aside>, host)}
    </div>
  );
}
