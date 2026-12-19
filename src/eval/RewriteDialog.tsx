import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Check, FileCheck2, FileWarning, LocateFixed, PencilLine, Repeat2, X } from "lucide-react";
import { ReviewEmblem } from "../ReviewEmblem";
import { incompleteDraft } from "./proofReading";
import { rewriteDiff } from "./rewriteDiff";
import "./rewrite.css";

export type TrialLayout = {
  draft: string;
  rows: string;
  height: string;
  pages?: [number, number];
};

type Props = {
  stale?: boolean;
  nearby?: string[];
  original: string;
  draft: string;
  title: string;
  message: string;
  context: string;
  layout: TrialLayout | null;
  sampleRef: RefObject<HTMLDivElement | null>;
  onChange: (draft: string) => void;
  onApply: () => void;
  onLocate: () => void;
  onClose: () => void;
};

function Comparison({parts, before}: {parts: ReturnType<typeof rewriteDiff>["before"]; before?: boolean}) {
  return <div className="rewrite-copy">{parts.map((part,i) => {
    const Tag = !part.changed ? "span" : before ? "del" : "ins";
    return <Tag key={i}>{part.bold ? <strong>{part.text}</strong> : part.text}</Tag>;
  })}</div>;
}

export function RewriteDialog({ stale, nearby, original, draft, title, message, context, layout, sampleRef,
  onChange, onApply, onLocate, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [editing, setEditing] = useState(original === draft);
  const { before, after } = useMemo(() => rewriteDiff(original, draft), [original, draft]);
  const changed = draft.trim() !== "" && original !== draft;
  const incomplete = incompleteDraft(draft);
  const pending = layout?.draft !== draft;
  const pages = layout?.pages;
  const overflow = pages && pages[1] > pages[0];
  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog ref={dialog} className="oe-dialog rewrite-dialog" aria-labelledby="rewrite-title" onCancel={onClose}>
      <div className="oe-head">
        <ReviewEmblem kind="edit"/>
        <div><h2 id="rewrite-title">预览改写</h2><p>{context}</p>{nearby?.map((text,i)=>text && <small key={i}>{i?"下文":"上文"} · {text.slice(0,70)}</small>)}</div>
        <button aria-label="关闭改写" onClick={onClose}><X size={18}/></button>
      </div>
      <div className="oe-body">
        <div className="rewrite-advice">
          <strong><PencilLine size={16}/>{title}</strong><p>{message}</p>
        </div>
        <h3>当前原文</h3>
        <Comparison parts={before} before/>
        <div className="rewrite-heading">
          <h3>修改稿</h3>
          <button onClick={() => setEditing(!editing)}><Repeat2 size={15}/>{editing ? "查看对比" : "编辑 Markdown"}</button>
        </div>
        {editing ? <textarea autoFocus aria-label="修改稿" value={draft} onChange={e => onChange(e.target.value)}/>
          : <div className="rewrite-result"><Comparison parts={after}/></div>}
        {stale && <p role="alert">原文已变化，请重新定位后再改写。</p>}
        {incomplete && <p role="alert">请先填写或删除待补充的内容。</p>}
        <div className="rewrite-layout" hidden={!changed}>
          <strong role="status" data-warning={!pending && overflow || undefined}>
            {overflow && !pending ? <FileWarning size={17}/> : <FileCheck2 size={17}/>}
            {pending ? "正在试排…" : !pages ? "长纸排版" : pages[0] === pages[1] ?
              "仍为 " + pages[1] + " 页" : "全文 " + pages[0] + " → " + pages[1] + " 页"}
          </strong>
          <details>
            <summary>查看试排数据</summary>
            <div className="rewrite-metrics" aria-busy={pending}>
              <p>按当前版式试排 · {layout?.rows}{layout?.height}</p>
              <div className="trialSample" role="group" aria-label="修改后排版" ref={sampleRef}/>
            </div>
          </details>
        </div>
      </div>
      <div className="oe-foot">
        <button onClick={onLocate}><LocateFixed size={16}/>定位原文</button>
        <small>应用后可撤销</small>
        <button className="oe-main" disabled={stale || !changed || incomplete || pending} onClick={onApply}><Check size={16}/>确认应用</button>
      </div>
    </dialog>
  );
}
