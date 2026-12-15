import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ScanSearch, LocateFixed,
  Printer,
  X,
  FileText,
} from "lucide-react";
import { ReviewEmblem } from "./ReviewEmblem";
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
  const [focus, setFocus] = useState<ExportIssue | null>(null);
  const move = (n: number) => {
    setFocus(null);
    setPage((p) => Math.max(0, Math.min(count - 1, p + n)));
  };
  useLayoutEffect(() => {
    if (!focus?.lineId || !stage.current) return;
    const area = stage.current;
    const row = area.querySelector<HTMLElement>(`[data-line="${CSS.escape(focus.lineId)}"]`);
    if (!row) return;
    row.dataset.pdfFocus = "";
    const bounds = row.getBoundingClientRect();
    area.scrollTop += bounds.top - area.getBoundingClientRect().top - (area.clientHeight - bounds.height) / 2;
    return () => { delete row.dataset.pdfFocus; };
  }, [focus, scale]);
  const locateIssue = (issue: ExportIssue) => {
    if (!issue.lineId || issue.page == null || issue.page >= count || focus === issue) {
      onLocate(issue);
      return;
    }
    setFocus(issue);
    setPage(issue.page);
  };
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
            <div className="pdf-summary">
              <ReviewEmblem kind={issues.length ? "warning" : "done"}/>
              <div>
                <h3>{issues.length ? "导出前还有 " + issues.length + " 项待核对" : "未发现明显排版问题"}</h3>
                <p>{size} · {Math.round((width * 25.4) / 96)} × {Math.round((height * 25.4) / 96)} mm · {count} 页</p>
              </div>
            </div>
            {issues.length > 0 && (
              <ul>
                {issues.map((issue, i) => (
                  <li key={i}>
                    <ScanSearch size={18} aria-hidden="true"/>
                    <div>
                      {issue.placeholderLines && issue.page != null && <strong>第 {issue.page + 1} 页 · 示例信息</strong>}
                      <p>{issue.message}</p>
                      {(issue.lineId || issue.page !== undefined) && (
                        <button onClick={() => locateIssue(issue)}>
                          <LocateFixed size={14}/>{focus === issue ? "去修改" : "查看位置"}
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {onReview && <button className="export-eval" onClick={onReview}>✦ 投递前，要不要让我帮你看看？ 简历评测 →</button>}
            <details open className="pdf-settings">
              <summary>打印窗口推荐设置</summary>
              <p>选择「另存为 PDF」，缩放 100%。</p>
              <p>关闭页眉和页脚，勾选背景图形。</p>
              {size !== "A4" && <p>请核对打印窗口中的纸张尺寸，避免分页或裁切。</p>}
              <small>最终分页以浏览器打印预览为准。</small>
            </details>
          </aside>
        </div>
        <footer>
          <button onClick={() => focus ? onLocate(focus) : onClose}>返回修改</button>
          <button className="primary" onClick={onContinue}>
            <Printer size={16} />
            {issues.length ? "仍然导出 PDF" : "继续打印 / 保存 PDF"}
          </button>
        </footer>
      </div>
    </dialog>
  );
}
