import { ToolButton, SelectField } from "./components/ui/ToolbarControls";
import {
  Undo2,
  Redo2,
  ImagePlus,
  GraduationCap,
  Code2,
  SlidersHorizontal,
  AlignJustify,
} from "lucide-react";
import { ColorControl } from "./ColorControl";
import { NumberField } from "./NumberField";
import type { Settings } from "./flow";
export function SourceToolbar({
  value,
  paperMode,
  onPaperModeChange,
  defaultAccent,
  canUndo,
  canRedo,
  onChange,
  onUndo,
  onRedo,
  onPhoto,
  onCrest,
  onCss,
  onTypes,
}: {
  value: Settings;
  paperMode: "a4" | "long";
  onPaperModeChange: (mode: "a4" | "long") => void;
  defaultAccent: string;
  canUndo: boolean;
  canRedo: boolean;
  onChange: (patch: Partial<Settings>) => void;
  onUndo: () => void;
  onRedo: () => void;
  onPhoto: () => void;
  onCrest: () => void;
  onCss: () => void;
  onTypes: () => void;
}) {
  return (
    <div
      className="format-toolbar source-toolbar"
      role="toolbar"
      aria-label="简历工具"
    >
      <ToolButton label="间距与字号" onClick={onTypes}>
        <SlidersHorizontal size={17} />
      </ToolButton>
      <ColorControl
        label="主题"
        value={value.accent}
        defaultValue={defaultAccent}
        presets
        onChange={(accent) => onChange({ accent })}
      />
      <ColorControl
        label="正文"
        value={value.color}
        defaultValue="#171717"
        onChange={(color) => onChange({ color })}
      />
      <i />
      <div className="toolbar-actions">
        <ToolButton
          label="撤销"
          shortcut="Ctrl+Z"
          disabled={!canUndo}
          onClick={onUndo}
        >
          <Undo2 size={17} />
        </ToolButton>
        <ToolButton
          label="重做"
          shortcut="Ctrl+Shift+Z"
          disabled={!canRedo}
          onClick={onRedo}
        >
          <Redo2 size={17} />
        </ToolButton>
      </div>
      <i />
      <div className="toolbar-media">
        <ToolButton label="上传证件照" onClick={onPhoto}>
          <ImagePlus size={17} />
        </ToolButton>
        <ToolButton label="上传校徽" onClick={onCrest}>
          <GraduationCap size={19} />
        </ToolButton>
        <ToolButton label="自定义 CSS" onClick={onCss}>
          <Code2 size={19} />
        </ToolButton>
        <ToolButton
          label="正文两端对齐"
          aria-pressed={!!value.justify}
          onClick={() => onChange({ justify: !value.justify })}
        >
          <AlignJustify size={17} />
        </ToolButton>
      </div>
      <i />
      <div className="toolbar-extras">
        <NumberField
          steppers
          label="上下"
          value={value.top}
          min={12}
          onChange={(n) => onChange({ top: n, bottom: n })}
        />
        <NumberField
          steppers
          label="左右"
          value={value.left}
          min={12}
          onChange={(n) => onChange({ left: n, right: n })}
        />
        <NumberField
          steppers
          label="行距"
          value={value.lineHeight}
          min={1}
          max={4}
          step={0.05}
          onChange={(lineHeight) => onChange({ lineHeight })}
        />
        <SelectField
          aria-label="简历字体"
          value={value.font}
          onChange={(event) =>
            onChange({ font: event.target.value as Settings["font"] })
          }
        >
          <option value="sans">思源黑体</option>
          <option value="serif">思源宋体</option>
          <option value="nunito">Nunito</option>
        </SelectField>
        <label className="paper-mode">
          纸张
          <SelectField
            aria-label="纸张模式"
            value={paperMode}
            onChange={(event) =>
              onPaperModeChange(event.target.value as "a4" | "long")
            }
          >
            <option value="a4">A4 分页</option>
            <option value="long">无限长纸</option>
          </SelectField>
        </label>
      </div>
    </div>
  );
}
