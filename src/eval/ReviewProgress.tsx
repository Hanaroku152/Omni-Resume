import type { Task } from "./scheduler";
import { useEffect, useRef } from "react";
import "./progress.css";

type Props = {
  tasks: Task[];
  total: number;
  busy: boolean;
  summary: string;
  error: string;
  stale: boolean;
  onMinimize: () => void;
  onStop: () => void;
  onRetry: () => void;
  onBack: () => void;
  onOpen: () => void;
};

export function ReviewProgress({
  tasks,
  total,
  busy,
  summary,
  error,
  onMinimize,
  stale,
  onStop,
  onRetry,
  onBack,
  onOpen,
}: Props) {
  const failed = tasks.filter(
    (t) => t.state === "失败" || t.state === "部分完成",
  );
  const partial = !busy && failed.length > 0;
  const done = !busy && !partial;
  const completed = tasks.filter(
    (t) => t.state === "完成" || t.state === "复用",
  ).length;
  const percent = done
    ? 100
    : Math.min(100, Math.round((100 * completed) / Math.max(1, total)));
  const active = tasks.find((t) => t.state === "执行中");
  const label =
    active?.id === "JD"
      ? "正在阅读岗位要求"
      : active?.id === "synthesis"
        ? "正在整理报告"
        : active?.id.startsWith("P:") ? active.title : active?.id === "M3"
          ? "正在检查版面与可读性"
          : active?.id === "M5"
            ? "正在比对岗位要求"
            : active?.id === "M2"
              ? "正在核对项目成果"
              : "正在审阅简历";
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
        className="oe-sheet"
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
          <path
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            opacity=".35"
            d="M54 42h36M54 50h27M54 62h36M54 70h32M54 78h19"
          />
        </g>
        <path
          className="oe-glint"
          d="M115 20q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9M24 62q1 5 6 6-5 1-6 6-1-5-6-6 5-1 6-6"
          fill="currentColor"
        />
        {busy ? (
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
          {busy ? label : partial ? "部分审阅未完成" : "报告已就绪"}
        </span>
      </h2>
      <div className="oe-meter">
        <div
          className="oe-rail"
          role="progressbar"
          aria-label="评测进度"
          aria-valuenow={busy && !percent ? undefined : percent}
        >
          <div style={{ width: percent + "%" }} />
        </div>
      </div>
      {busy && total > 1 && (
        <p>
          已完成 {completed} / {total} 组审阅
        </p>
      )}
      {stale && <p role="status">简历已更新，本次报告对应评测开始时的版本。</p>}
      {!busy && (
        <p>
          {partial
            ? failed.every((t) => t.id === "M3")
              ? "视觉审阅未完成，已用本地排版检查。可查看报告或重试。"
              : failed.every(t=>t.id.startsWith("P:") || t.id==="M3") ? "部分批注未完成，评分已保留。可查看报告或重试。" : failed.find((t) => t.reason)?.reason ||
                "可重试或先查看不含总分的报告。"
            : summary}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="oe-progress-actions">
        {busy ? (
          <>
            <button onClick={onStop}>停止请求</button>
            <button className="oe-background" onClick={onMinimize}>
              后台运行
            </button>
          </>
        ) : (
          <>
            <button onClick={onBack}>返回设置</button>
            <button className={partial ? "" : "oe-main"} onClick={onOpen}>
              查看报告
            </button>
            {partial && (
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
