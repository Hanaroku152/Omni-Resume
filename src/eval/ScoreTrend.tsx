import { useLayoutEffect, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUpRight, TrendingUp, X } from "lucide-react";
import { historicalReport } from "./reportStore";
import { observeIndex, removeEvaluation, restoreTrend } from "./evaluationStore";
import { comparable, geometry, readScores, type Point } from "./scoreHistory";
import "./scoreHistory.css";

const date = new Intl.DateTimeFormat("zh-CN",{year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"});
function Delta({value}:{value:number}) {
  const n=Math.round(value*10)/10;
  return <span className={n>0?"sh-up":"sh-flat"}>{n>0?"+":""}{n.toFixed(1)}</span>;
}

function ScoreNumber({from,to}:{from?:number;to:number}) {
  const ref=useRef<HTMLElement>(null);
  useLayoutEffect(()=>{
    const el=ref.current;
    if (!el || from==null || from===to || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start=performance.now();
    let frame:number;
    function tick(now:number){
      const t=Math.min(1,Math.max(0,(now-start)/410));
      if(el) el.textContent=(to+(from!-to)*(1-t)**3).toFixed(1);
      if(t<1)frame=requestAnimationFrame(tick);
    }
    tick(start);
    return ()=>{cancelAnimationFrame(frame);el.textContent=to.toFixed(1)};
  },[from,to]);
  return <b ref={ref}>{to.toFixed(1)}</b>;
}

function Curve({points,select,index,grow,view}:{points:Point[];grow?:boolean; select?:(index:number)=>void;index?:number;view?:(point:Point)=>void}) {
  const grad=useId();
  const w=select?280:100, h=select?82:28;
  const coords=geometry(points,w,h);
  const path=coords.map(({x,y},i)=>(comparable(points[i],points[i-1])?"L":"M")+x+","+y).join(" ");
  const last=coords.length-1;
  const prior=coords[last-1],end=coords[last];
  const i=index!=null && coords[index]?index:last;
  function nearest(e:React.MouseEvent<SVGSVGElement>){
      const box=e.currentTarget.getBoundingClientRect();
      const scale=Math.min(box.width/w,box.height/h);
      const pos=((e.clientX-box.left-box.width/2)/scale+w/2-5)/(w-10);
      return Math.max(0,Math.min(last,Math.round(pos*last)));
  }
  return <svg width={w} height={h} viewBox={"0 0 "+w+" "+h} aria-hidden="true"
    onClick={view?e=>view(points[nearest(e)]):undefined}
    onPointerMove={select?e=>select(nearest(e)):undefined} onPointerLeave={()=>select?.(last)}>
    <defs><linearGradient id={grad} x2="0" y2="1">
      <stop stopColor="currentColor" stopOpacity=".12"/><stop offset="1" stopColor="currentColor" stopOpacity="0"/>
    </linearGradient></defs>
    {grow && <clipPath id={grad+"-cut"}>
      <rect width={prior.x} height={h}/>
      <rect className="sh-reveal" x={prior.x} width={w-prior.x} height={h}/>
    </clipPath>}
    <g clipPath={grow?"url(#"+grad+"-cut)":undefined}>
    {points.every(p=>comparable(p,points[0])) && <path d={path+"V"+h+"H5Z"} fill={"url(#"+grad+")"}/>}
    <path d={path} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/>
    {view && coords.map(({x,y},j)=>points[j].reportId && <circle key={j} cx={x} cy={y} r="2.7" fill="currentColor"/>)}
    </g>
    {i!==last && <circle {...{cx:coords[i].x,cy:coords[i].y}} r="3" fill="currentColor"/>}
    <g style={grow?{"--sh-x":prior.x-end.x+"px","--sh-y":prior.y-end.y+"px"} as React.CSSProperties:undefined} className={grow?"sh-travel":undefined}>
    <circle className="sh-tip" cx={coords[last].x} cy={coords[last].y} r="3.4" fill="#e9aa27"/>
    </g>
  </svg>;
}

export function ScoreHistory({id,busy,covered=false}:{id:string;busy:boolean;covered?:boolean}) {
  const [arrival,setArrival]=useState<number>();
  const [pendingHint,setPendingHint]=useState(false);
  const [hint,setHint]=useState(false);
  const [stored,setPoints]=useState(()=>readScores(id));
  const [resolved,setResolved]=useState<{source:Point[];points:Point[]}>();
  const points=resolved?.source===stored ? resolved.points : stored;
  const [mode,setMode]=useState<"closed"|"hover"|"pinned">("closed");
  const [confirm,setConfirm]=useState(false);
  const [error,setError]=useState("");
  const [clearing,setClearing]=useState(false);
  async function view(p:Point){
    if (!p.reportId) return setError("这次只保存了分数。");
    setError("");
    const tab=window.open("about:blank","_blank");
    if(!tab)return setError("请允许弹出窗口后再试。");
    tab.opener=null;
    try {
      const [report,{openReview}]=await Promise.all([historicalReport(id,p.reportId),import("./output")]);
      if(tab.closed)return;
      if(!report){tab.close();setError("此浏览器里没有这份报告。");return}
      openReview({...report,historicalAt:p.time},undefined,undefined,tab);
    } catch {
      tab.close();
      setError("报告读取失败，请稍后再试。");
    }
  }
  const [index,select]=useState<number>();
  const [position,setPosition]=useState({left:0,top:0});
  const root=useRef<HTMLDivElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  const open=mode!=="closed";
  useEffect(()=>{
    if(!open || resolved?.source===stored || !stored.some((p,i)=>i>0 && !comparable(p,stored[i-1]))) return;
    const controller=new AbortController();
    void restoreTrend(id,stored,controller.signal).then(points=>{
      if(!controller.signal.aborted) setResolved({source:stored,points});
    });
    return ()=>controller.abort();
  },[id,open,stored,resolved]);
  function close(){
    setMode("closed"); setConfirm(false); setError(""); select(undefined);
  }
  useEffect(() => observeIndex(id, ({scores}, arrival) => {
    setPoints(scores);
    if (arrival) {
      setPendingHint(!!scores.at(-1)?.reportId);
      setHint(false);
      setArrival(scores.at(-1)?.time);
      close();
    }
  }, true), [id]);
  // The report opens in another tab. Start the timer only back in the editor.
  useEffect(()=>{
    if(open){setPendingHint(false);setHint(false);return}
    if(!pendingHint || covered)return;
    let timer=0;
    const check=()=>{
      window.clearTimeout(timer);
      if(document.hidden || !document.hasFocus())return;
      timer=window.setTimeout(()=>{
        if(document.hidden || !document.hasFocus())return;
        setPendingHint(false);
        if(!document.querySelector("dialog[open]"))setHint(true);
      },350);
    };
    check();
    window.addEventListener("focus",check);
    document.addEventListener("visibilitychange",check);
    return ()=>{
      window.clearTimeout(timer);
      window.removeEventListener("focus",check);
      document.removeEventListener("visibilitychange",check);
    };
  },[pendingHint,covered,open]);
  useEffect(()=>{
    if(!hint)return;
    const dismiss=()=>setHint(false);
    const escape=(e:KeyboardEvent)=>{if(e.key==="Escape")dismiss()};
    const timer=window.setTimeout(dismiss,6000);
    window.addEventListener("keydown",escape);
    window.addEventListener("resize",dismiss);
    window.addEventListener("blur",dismiss);
    return ()=>{
      window.clearTimeout(timer);
      window.removeEventListener("keydown",escape);
      window.removeEventListener("resize",dismiss);
      window.removeEventListener("blur",dismiss);
    };
  },[hint]);
  useEffect(()=>{
    if(!open)return;
    const outside=(e:Event)=>{if(!root.current?.contains(e.target as Node))close()};
    const esc=(e:KeyboardEvent)=>{
      if(e.key==="Escape"){
        close();trigger.current?.focus();
      }
    };
    window.addEventListener("pointerdown",outside);
    window.addEventListener("focusin",outside);
    window.addEventListener("keydown",esc);
    window.addEventListener("resize",close);
    return ()=>{
      window.removeEventListener("pointerdown",outside);
      window.removeEventListener("focusin",outside);
      window.removeEventListener("keydown",esc);
      window.removeEventListener("resize",close);
    };
  },[open]);
  useEffect(()=>{
    if(covered || !arrival)return;
    const timer=window.setTimeout(()=>setArrival(undefined),600);
    return ()=>window.clearTimeout(timer);
  },[covered,arrival]);

  function show(next:"hover"|"pinned"){
    const button=trigger.current!;
    const anchor=button.closest("[data-compact=true]")?.querySelector(".review-menu-toggle") ?? button;
    const box=anchor.getBoundingClientRect();
    setPosition({left:Math.max(8,Math.min(window.innerWidth-328,box.left+box.width/2-160)),top:box.bottom+(anchor===button?-1:6)});
    setMode(next);
  }
  const n=points.length, last=points[n-1], point=points[index??n-1]??last;
  const grow=comparable(last,points[n-2]) && !covered && arrival===last.time;
  const cluster=trigger.current?.closest(".review-cluster");
  const menu=cluster?.querySelector<HTMLButtonElement>(".review-menu-toggle");
  const anchor=menu ?? trigger.current;
  const box=hint && anchor?.getBoundingClientRect();
  return <div className="sh-space">
    <div ref={root} className="sh-root" data-busy={busy} data-rise={grow && last.score>points[n-2].score} onPointerLeave={()=>{if(mode==="hover")close()}}>
      <button ref={trigger} className="sh-trigger" aria-expanded={open} aria-label={last ? "评测记录，最近 "+last.score.toFixed(1)+" 分" : "评分趋势，暂无评测记录"}
        onPointerEnter={e=>{if(e.pointerType==="mouse"&&!open&&!trigger.current?.closest("[data-compact=true]"))show("hover")}}
        onClick={()=>mode==="pinned"?close():show("pinned")}>
        <span className="trend-label">评分趋势</span>
        <TrendingUp size={18} aria-hidden="true" className={n<2?"sh-icon":undefined}/>
        {n>1 && <Curve grow={grow} points={points.slice(-12)}/>}
        {last && <ScoreNumber to={last.score} from={grow?points[n-2].score:undefined}/>}
        {comparable(last,points[n-2]) && <Delta value={last.score-points[n-2].score}/>}
      </button>
      {box && cluster && !open && !covered && createPortal(
        <div role="status" className="review-invite sh-invite" style={{left:box.left+box.width/2,top:box.bottom+11}}>
          <button onClick={()=>{
            if(menu?.getAttribute("aria-expanded")==="false")menu.click();
            show("pinned");
          }}>你的测评历史在这里哦</button>
          <button aria-label="关闭测评历史提示" onClick={()=>setHint(false)}><X size={14}/></button>
        </div>,cluster)}
      {open && <section className="sh-pop" style={{...position,maxHeight:"calc(100dvh - "+(position.top+10)+"px)"}} aria-label="评测记录"
        onPointerDown={()=>setMode("pinned")}>
        <header><strong>评测记录</strong><span>共 {n} 次</span></header>
        {n<2 && <p className="sh-hint">{n ? "再评测一次即可查看评分趋势。" : "这份简历还没有评测记录。完成两次评测后，这里会显示评分趋势。"}</p>}
        {n>1 && <>
          <div className="sh-focus"><time>{date.format(point.time)}</time><b>{point.score.toFixed(1)} 分</b></div>
          <Curve points={points} select={select} index={index} view={view}/>
        </>}
        {n>0 && <>{points.some(p=>p.reportId) && <p className="sh-hint">{points.some((p,i)=>i>0 && !comparable(p,points[i-1]))?"仅连接可确认评测条件一致的记录。":"点击分数，查看当时的报告。"}</p>}<ol>{points.map((_,j)=>{
          const i=n-1-j,p=points[i];
          return <li key={i} onPointerEnter={()=>select(i)} onPointerLeave={()=>select(undefined)}>
            <button className="sh-entry" disabled={!p.reportId} onClick={()=>view(p)} onFocus={()=>select(i)}
              aria-label={date.format(p.time)+" "+p.score.toFixed(1)+" 分，"+(p.reportId?"查看报告":"仅分数")}>
            <time>{date.format(p.time)}</time><b>{p.score.toFixed(1)}</b>
            {comparable(p,points[i-1])?<Delta value={p.score-points[i-1].score}/>:<span>—</span>}
            {p.reportId?<ArrowUpRight size={15}/>:<small>仅分数</small>}
            </button>
          </li>
        })}</ol>
        {error && <p role="alert">{error}</p>}
        {confirm && <p className="sh-hint">清空评分和历史报告？只保留最近一份报告。</p>}
        <footer>{!confirm && n>1 && points.every(p=>comparable(p,last))?<>较首次 <Delta value={last.score-points[0].score}/></>:null}
          {confirm && <button onClick={()=>setConfirm(false)}>取消</button>}
          <button disabled={clearing || busy} onClick={async()=>{
            if(!confirm){setConfirm(true);return}
            setClearing(true);
            try {
              await removeEvaluation(id,true);
            } catch { setError("清空失败，请稍后再试。"); }
            finally { setClearing(false); }
          }}>{confirm?"确认清空":"清空记录"}</button>
        </footer></>}
      </section>}
    </div>
  </div>;
}
