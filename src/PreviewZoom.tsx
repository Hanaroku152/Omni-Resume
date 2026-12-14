import type { CSSProperties, ReactNode } from "react";
import { Minus, Plus, MoveHorizontal } from "lucide-react";

export function PreviewZoom({
  value,
  onChange,
  onFit,
  autoFit,
  children,
}: {
  value: number;
  onChange: (value: number) => void;
  onFit: () => void;
  autoFit?: boolean;
  children?: ReactNode;
}) {
  const percent = Math.round(value * 100);
  return (
    <div className="zoom-control" role="group" aria-label="预览缩放控制">
      <div className="preview-actions">
        {children ?? <span className="zoom-caption">文稿预览</span>}
      </div>
      <div className="zoom-tools">
        <button
          type="button"
          aria-label="缩小预览"
          disabled={percent <= 20}
          onClick={() => onChange(Math.max(0.2, (percent - 10) / 100))}
        >
          <Minus size={15} />
        </button>
        <div className="zoom-track">
          <input
            type="range"
            aria-label="预览缩放"
            aria-valuetext={`${percent}%`}
            min="20"
            max="200"
            value={percent}
            style={
              {
                "--zoom-fill": `${((percent - 20) / 180) * 100}%`,
              } as CSSProperties
            }
            onChange={(event) => onChange(Number(event.target.value) / 100)}
          />
        </div>
        <button
          type="button"
          aria-label="放大预览"
          disabled={percent >= 200}
          onClick={() => onChange(Math.min(2, (percent + 10) / 100))}
        >
          <Plus size={15} />
        </button>
        <button
          type="button"
          className="zoom-value"
          data-auto-fit={autoFit}
          title={autoFit ? "正在自动适应窗口宽度" : "点击适应窗口宽度"}
          aria-label={`当前缩放 ${percent}%，点击适应窗口`}
          onClick={onFit}
        >
          {autoFit !== undefined && (
            <MoveHorizontal size={14} aria-hidden="true" />
          )}
          {percent}%
        </button>
      </div>
    </div>
  );
}
