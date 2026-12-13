import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  TriangleAlert,
  Printer,
  X,
  FileText,
} from "lucide-react";
import { PAGE } from "./flow";
import type { ExportIssue } from "./productTools";

export function ExportReview({
  issues, onReview,
  onClose,
  onLocate,
  onContinue,
  width,
  height,
  count,
  renderPage,
  name,
  long,
}: {
  issues: ExportIssue[]; onReview?:()=>void;
  onClose: () => void;
  onLocate: (issue: ExportIssue) => void;
  onContinue: () => void;
  width: number;
  height: number;
  count: number;
  name: string;
  long: boolean;
  renderPage: (index: number) => ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const [wide, setWide] = useState(false);
  const [scale, setScale] = useState(0);
  useLayoutEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    return () => panel.close();
  }, []);
  useLayoutEffect(() => {
    const area = stage.current!;
    const resize = () =>
      setScale(
        Math.max(
          0.01,
          Math.min(
            (area.clientWidth - 32) / width,
            wide ? Infinity : (area.clientHeight - 32) / height,
          ),
        ),
      );
    const observer = new ResizeObserver(resize);
    observer.observe(area);
    resize();
    area.scrollTop = 0;
    return () => observer.disconnect();
  }, [page, width, height, wide]);
  const size = long
    ? "长纸"
    : width === PAGE.width && height === PAGE.height
      ? "A4"
      : "自定义纸张";
  const move = (n: number) =>
    setPage((p) => Math.max(0, Math.min(count - 1, p + n)));
  return (
    <dialog
      className="pdf-review"
      ref={dialog}
      aria-labelledby="export-review-title"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") move(-1);
        if (e.key === "ArrowRight") move(1);
      }}
    >
      <div className="pdf-shell">
        <header>
          <FileText size={19} />
          <h2 id="export-review-title">PDF 导出预览</h2>
          <span>{name}</span>
          <button aria-label="关闭导出预览" onClick={onClose}>
            <X size={17} />
          </button>
        </header>
        <div className="pdf-body">
          <div className="pdf-view">
            <div className="pdf-stage" ref={stage}>
              <div
                className="pdf-page"
                inert
                key={page}
                style={{ width: width * scale, height: height * scale }}
              >
                <div
                  style={{
                    width,
                    height,
                    transform: "scale(" + scale + ")",
                    transformOrigin: "top left",
                  }}
                >
                  {renderPage(page)}
                </div>
              </div>
            </div>
            <nav aria-label="预览翻页">
              <button
                aria-label="上一页"
                aria-disabled={!page}
                onClick={() => move(-1)}
              >
                <ChevronLeft size={16} />
              </button>
              <span aria-live="polite">
                第 {page + 1} 页 / 共 {count} 页
              </span>
              <button
                aria-label="下一页"
                aria-disabled={page >= count - 1}
                onClick={() => move(1)}
              >
                <ChevronRight size={16} />
              </button>
              <button aria-pressed={wide} onClick={() => setWide(!wide)}>
                {wide ? "查看整页" : "适应宽度"}
              </button>
            </nav>
          </div>
          <aside>
            <h3>纸张与分页</h3>
            <p>
              {size} · {Math.round((width * 25.4) / 96)} ×{" "}
              {Math.round((height * 25.4) / 96)} mm · {count} 页
            </p>
            <h3 className={issues.length ? "pdf-warn" : "pdf-ok"}>
              {issues.length ? (
                <TriangleAlert size={17} />
              ) : (
                <CircleCheck size={17} />
              )}
              {issues.length
                ? "有 " + issues.length + " 项需要核对"
                : "未发现明显排版问题"}
            </h3>
            {issues.length > 0 && (
              <ul>
                {issues.map((issue, i) => (
                  <li key={i}>
                    {issue.message}
                    {(issue.lineId || issue.page !== undefined) && (
                      <button onClick={() => onLocate(issue)}>查看位置</button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {onReview && <button className="export-eval" onClick={onReview}>✦ 投递前，要不要让我帮你看看？ 简历评测 →</button>}
            <h3>保存为 PDF</h3>
            <p>
              在打印窗口中选择「另存为 PDF」，缩放设为
              100%，关闭页眉和页脚，勾选背景图形。
            </p>
            {size !== "A4" && (
              <p>请核对打印窗口中的纸张尺寸，避免分页或裁切。</p>
            )}
            <small>最终分页以浏览器打印预览为准。</small>
          </aside>
        </div>
        <footer>
          <button onClick={onClose}>返回修改</button>
          <button className="primary" onClick={onContinue}>
            <Printer size={16} />
            {issues.length ? "仍然导出 PDF" : "继续打印 / 保存 PDF"}
          </button>
        </footer>
      </div>
    </dialog>
  );
}
