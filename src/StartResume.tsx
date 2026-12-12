import { useLayoutEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import { templates, type Template } from "./flow";
import { TemplatePreview } from "./TemplatePreview";

export function StartResume({
  initial,
  close,
  create,
}: {
  initial: Template;
  close: () => void;
  create: (template: Template, name: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [choice, select] = useState(initial);
  const [name, setName] = useState("");
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="start-resume"
      aria-labelledby="start-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          create(choice, name);
        }}
      >
        <header>
          <h2 id="start-title">新建我的简历</h2>
          <button type="button" aria-label="关闭新建窗口" onClick={close}>
            <X size={16} />
          </button>
        </header>
        <label>
          简历名称
          <input
            placeholder="例如  后端开发实习"
            maxLength={48}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <div className="start-grid" role="group" aria-label="选择简历模板">
          {templates.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={choice === t.id}
              onClick={() => select(t.id)}
            >
              <TemplatePreview template={t} />
              <span>{t.name}</span>
              {choice === t.id && <Check size={16} />}
            </button>
          ))}
        </div>
        <footer>
          <p>
            {choice === "blank"
              ? "从一张空白 A4 开始。"
              : "从姓名、联系方式、教育背景和实习经历开始。"}
            原稿会保留。
          </p>
          <button className="primary">创建简历</button>
        </footer>
      </form>
    </dialog>
  );
}
