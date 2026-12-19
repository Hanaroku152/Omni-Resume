import { blocksScore, fallbackNotice, fallbackReviews, type Task } from "./pipeline/task";
import { useEffect, useRef, useState } from "react";
import "./progress.css";

import { reviewCopy, type Tone } from "./reviewCopy";

type Props = {
  tone: Tone;
  kinds: string[];
  again: boolean;
  tasks: Task[];
  total: number;
  busy: boolean;
  summary: string;
  error: string;
  stale: boolean;
  refreshing?: boolean;
  onMinimize: () => void;
  onSkipSummary:()=>void;
  onStop: () => void;
  onRetry: () => void;
  onVisionRetry: () => void;
  onBack: () => void;
  onOpen: () => void;
};

export function reviewPercent(tasks: Task[], total: number) {
  const completed = tasks.filter(t=>["完成","复用","本地补充"].includes(t.state)).length;
  return Math.round(100 * completed / Math.max(total, tasks.length, 1));
}

function ProgressMeter({target}: {target:number}) {
  const [value,setValue] = useState(target);
  const current = useRef(target);
  useEffect(()=>{
    const from = current.current;
    if (from === target) return;
    if (target < from || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      current.current = target;
      setValue(target);
      return;
    }
    const start = performance.now();
    const duration = target === 100 ? 1050 : Math.min(950, 360 + (target-from)*12);
    let frame:number;
    const update = (now:number)=>{
      const t = Math.max(0,Math.min(1,(now-start)/duration));
      const eased = target === 100 ? t*t*(3-2*t) : 1-(1-t)**3;
      current.current = t === 1 ? target : from + (target-from)*eased;
      setValue(current.current);
      if (t<1) frame=requestAnimationFrame(update);
    };
    frame=requestAnimationFrame(update);
    return ()=>cancelAnimationFrame(frame);
  },[target]);
  const shown = value < 100 ? Math.min(99,Math.round(value)) : 100;
  const gold = Math.max(0,(value-80)/20);
  return <>
    <div className="oe-meter">
      <div className="oe-rail" role="progressbar" aria-label="评测进度" aria-valuenow={target}>
        <div className="oe-fill" data-complete={value===100} style={{width:value+"%"}}>
          <span className="oe-gold" style={{transform:`translateX(${80-100*gold}%)`}}/>
        </div>
      </div>
    </div>
    <span className="oe-count" aria-hidden="true"
      style={{color:`color-mix(in srgb, var(--meter-blue), light-dark(#946009,#ffcf62) ${gold*100}%)`}}>{shown}%</span>
  </>;
}

export function ReviewProgress({
  tone, kinds, again,
  tasks,
  total,
  busy,
  summary,
  error,
  onMinimize,
  onSkipSummary,
  stale,
  refreshing,
  onStop,
  onRetry,
  onVisionRetry,
  onBack,
  onOpen,
}: Props) {
  const failed = tasks.filter(blocksScore);
  const skipped = tasks.filter(t => !blocksScore(t) && ["失败","部分完成"].includes(t.state));
  const visual=skipped.find(t=>t.id==="M3");
  const fallbacks=fallbackReviews(tasks);
  const notice = [
    fallbackNotice(fallbacks),
    visual ? (visual.state==="部分完成"?"部分页面采用本地排版检查":"视觉审阅未完成，已使用本地排版检查") : "",
    skipped.some(t => t.id !== "M3" && !fallbacks.includes(t.id)) ? "部分批注未完成，已保留可核验的结果" : "",
  ].filter(Boolean).join("。");
  const partial = !busy && failed.length > 0;
  const done = !busy && !partial;
  const percent = done ? 100 : Math.min(99,reviewPercent(tasks,total));
  const active = tasks.find((t) => t.state === "执行中");
  const [slow,setSlow] = useState(false);
  useEffect(()=>{
    setSlow(false);
    if (!busy) return;
    const id = window.setTimeout(()=>setSlow(true),18000);
    return ()=>window.clearTimeout(id);
  },[busy,percent,active?.id]);
  const {title:label,phase,detail} = reviewCopy(tone,tasks,kinds,again,slow,done);
  const focus = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focus.current?.closest("dialog[open]")) focus.current.focus();
  }, [busy]);
  return (
    <section
      className="oe-progress"
      data-phase={busy ? "working" : partial ? "partial" : "ready"}
    >
      <svg
        className="oe-sheet" data-step={busy ? phase : undefined}
        viewBox="0 0 144 112"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="72" cy="56" r="50" fill="currentColor" opacity=".06" />
        <g className="oe-stack">
          <rect
            x="43"
            y="18"
            width="59"
            height="76"
            rx="8"
            transform="rotate(-13 72 56)"
            fill="currentColor"
            opacity=".18"
          />
          <rect
            x="43"
            y="17"
            width="59"
            height="76"
            rx="8"
            transform="rotate(10 72 56)"
            fill="currentColor"
            opacity=".28"
          />
          <rect
            x="42"
            y="15"
            width="60"
            height="78"
            rx="8"
            className="oe-page"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <path
            stroke="currentColor"
            strokeWidth="4"
            strokeLinecap="round"
            d="M54 30h20"
          />
          <path fill="var(--light)" d="M81 15h11v20l-5.5-4-5.5 4Z" />
          {[36,27,36,32,19].map((length,i)=>(
            <path key={i} className="oe-ink-line"
              stroke="currentColor" strokeWidth="3" strokeLinecap="round"
              opacity={percent >= (i+1)*20 ? .92 : .22}
              d={`M54 ${[42,50,62,70,78][i]}h${length}`} />
          ))}
        </g>
        <path
          className="oe-glint" style={{color:"var(--light)"}}
          d="M115 20q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9M24 62q1 5 6 6-5 1-6 6-1-5-6-6 5-1 6-6"
          fill="currentColor"
        />
        {busy && phase==="inspect" ? (
          <g className="oe-lens" stroke="currentColor" strokeWidth="3">
            <circle cx="83" cy="63" r="14" fill="var(--light)" fillOpacity=".26"/>
            <path d="M93 73l13 13" strokeWidth="5" strokeLinecap="round"/>
          </g>
        ) : busy && phase==="layout" ? (
          <>
            <path className="oe-guides" d="M49 25v60M96 25v60" stroke="currentColor" strokeDasharray="3 3"/>
            <g className="oe-pencil">
              <path className="oe-underline" d="M52 56q14-2 33 0" stroke="var(--light)" strokeWidth="3" strokeLinecap="round"/>
              <g className="oe-pencil-tip" transform="translate(85 56)">
                <g transform="rotate(34)" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.5">
                  <path fill="var(--light)" d="M-4-8v-27q0-2 2-2h4q2 0 2 2v27L0 0Z"/>
                  <path fill="var(--panel)" d="M-4-8h8L0 0Z"/>
                  <path d="M-4-30h8M0-3v3"/>
                </g>
              </g>
            </g>
          </>
        ) : busy && phase==="summary" ? null : busy ? (
          <g className="oe-scan">
            <rect
              x="32"
              y="44"
              width="80"
              height="14"
              rx="7"
              fill="currentColor"
              opacity=".12"
            />
            <path
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              d="M34 51h76"
            />
          </g>
        ) : (
          <g className="oe-seal">
            <circle cx="96" cy="81" r="16" fill="currentColor" />
            <path
              d={partial ? "M96 73v9m0 6v.1" : "m89 81 5 5 9-10"}
              stroke="white"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}
      </svg>
      <h2 ref={focus} tabIndex={-1} id="oe-heading" aria-live="polite">
        <span key={busy ? label : "result"}>
          {busy ? label : partial ? "部分审阅未完成" : label}
        </span>
      </h2>
      <ProgressMeter target={percent}/>
      {busy && detail && <p className="oe-detail">{detail}</p>}
      {stale && <p role="status">简历已更新，本次报告对应评测开始时的版本。</p>}
      {!busy && !stale && (
        <p>
          {partial
            ? (failed.find(t => t.reason)?.reason ?? "部分评分依据缺失") + "。已保留通过校验的结果，重试后再生成总分。"
            : [summary, tasks.some(t=>t.id==="synthesis" && t.state==="本地补充") && "综合解读由本地生成", notice].filter(Boolean).join(" · ")}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="oe-progress-actions">
        {busy ? (
          <>
            {active?.id==="synthesis" ? <button onClick={onSkipSummary}>跳过综合解读</button> : <button onClick={onStop}>停止请求</button>}
            <button className="oe-background" onClick={onMinimize}>
              后台运行
            </button>
          </>
        ) : (
          <>
            {!stale && <button onClick={onBack}>返回设置</button>}
            {!partial && visual && !stale && !!visual.visualCheck?.pages && visual.reason!=="缺少原稿截图" &&
              <button onClick={onVisionRetry} title="只发送未完成的页面，可能计费">重试视觉审阅</button>}
            <button className={partial || stale ? "" : "oe-main"} onClick={onOpen}>
              查看报告
            </button>
            {!partial && !stale && fallbacks.length>0 && <button onClick={onRetry} title="复用已完成的审阅，补充请求可能计费">补充审阅</button>}
            {stale && <button className="oe-main" disabled={refreshing} onClick={onBack}>
              {refreshing ? "准备原稿…" : "评测最新简历"}
            </button>}
            {partial && !stale && (
              <button className="oe-main" onClick={onRetry}>
                仅重试未完成任务
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
}
