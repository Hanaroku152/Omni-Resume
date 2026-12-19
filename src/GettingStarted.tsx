import { useState } from "react";
import { ArrowRight, Plus, X } from "lucide-react";

const tips = [
  [
    "跟着预览编辑",
    "点击纸面上的文字，左侧会定位到对应内容。选中文字就能改颜色、加粗或添加链接。",
  ],
  [
    "整理经历",
    "长按标题拖动整段经历。将鼠标移到标题左边，点图形按钮可添加校徽或企业图标。",
  ],
  [
    "检查分页",
    "第二页只占一小部分时，点击「定位跨页内容」查看溢出的段落。导出前还能逐页检查。",
  ],
];
export function GettingStarted({ create }: { create: () => void }) {
  const [step, setStep] = useState(-1);
  const dismiss = () => setStep(-1);
  return (
    <>
      {step >= 0 && (
        <section className="quick-tour" aria-label="新手引导">
          <div>
            <strong>{tips[step][0]}</strong>
            <button aria-label="收起引导" onClick={dismiss}>
              <X size={14} />
            </button>
          </div>
          <p aria-live="polite">{tips[step][1]}</p>
          <div>
            <span>
              {step + 1} / {tips.length}
            </span>
            <button
              onClick={() =>
                step === tips.length - 1 ? dismiss() : setStep(step + 1)
              }
            >
              {step === tips.length - 1 ? "完成" : "下一步"}
              <ArrowRight size={13} />
            </button>
          </div>
        </section>
      )}
      <div className="starter-hint">
        {step < 0 ? (
          <button onClick={() => setStep(0)}>快速上手</button>
        ) : (
          <span>正在编辑示例</span>
        )}
        <button onClick={create}>
          <Plus size={14} />
          新建我的简历
        </button>
      </div>
    </>
  );
}
