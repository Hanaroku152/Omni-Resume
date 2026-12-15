import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { ReviewIcon } from "./design/MotionIcons";

export function ReviewCluster({children,busy}:{children:ReactNode;busy:boolean}) {
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [open,setOpen] = useState(false);
  const [compact,setCompact] = useState(()=>matchMedia("(max-width:760px)").matches);

  useLayoutEffect(()=>{
    const mobile = matchMedia("(max-width:760px)");
    const update = () => { setCompact(mobile.matches); setOpen(false); };
    mobile.addEventListener("change",update);
    return ()=>mobile.removeEventListener("change",update);
  },[]);

  useLayoutEffect(()=>{
    if (compact) return;
    const group = root.current!;
    const space = group.closest(".app-header")!.querySelector(".header-space")!;
    const trend = group.querySelector(".sh-trigger")!;
    // Adding back the trigger width keeps the budget stable across presentation changes.
    const measure = () => {
      const room = space.getBoundingClientRect().width + trend.getBoundingClientRect().width;
      const size = room >= 265 ? "curve" : room >= 72 ? "score" : "icon";
      if (group.dataset.trend !== size) group.dataset.trend = size;
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(space);
    observer.observe(trend);
    return ()=>observer.disconnect();
  },[compact]);

  useEffect(()=>{
    if (!open) return;
    const outside = (event:Event)=>{
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event:KeyboardEvent)=>{
      if (event.key !== "Escape" || root.current?.querySelector(".sh-pop")) return;
      setOpen(false);
      toggle.current?.focus();
    };
    document.addEventListener("pointerdown",outside);
    document.addEventListener("focusin",outside);
    document.addEventListener("keydown",escape);
    return ()=>{
      document.removeEventListener("pointerdown",outside);
      document.removeEventListener("focusin",outside);
      document.removeEventListener("keydown",escape);
    };
  },[open]);

  return <div className="review-cluster" ref={root} data-compact={compact}>
    {compact && <button className="review-menu-toggle" ref={toggle} aria-expanded={open}
      aria-label={busy ? "评测中，打开评测菜单" : "简历评测菜单"} aria-controls="header-review-actions" onClick={()=>setOpen(!open)}>
      <ReviewIcon/>{busy?"评测中":"简历评测"}<ChevronDown size={12}/>
    </button>}
    <div className="header-review-actions" id="header-review-actions" hidden={compact&&!open}
      onClick={event=>{
        if (compact && (event.target as Element).closest(".review-dock button,.mw-trigger")) setOpen(false);
      }}>
      {children}
    </div>
  </div>;
}
