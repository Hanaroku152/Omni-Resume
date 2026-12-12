import { ChevronUp, ChevronDown } from "lucide-react";
import { NumericInput } from "./interaction";
export function NumberField({
  label,
  value,
  onChange,
  min = 0,
  max = 150,
  step = 1,
  steppers = false,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  step?: number;
  steppers?: boolean;
}) {
  const field = (
    <label className="number-label">
      <span>{label}</span>
      <NumericInput
        label={label}
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={onChange}
      />
    </label>
  );
  if (!steppers) return field;
  function adjust(direction: number) {
    const next = Number((value + direction * step).toFixed(6));
    onChange(Math.min(max, Math.max(min, next)));
  }
  return (
    <div className="step-field">
      {field}
      <div className="step-buttons">
        <button
          type="button"
          aria-label={"增加" + label}
          disabled={value >= max}
          onClick={() => adjust(1)}
        >
          <ChevronUp />
        </button>
        <button
          type="button"
          aria-label={"减少" + label}
          disabled={value <= min}
          onClick={() => adjust(-1)}
        >
          <ChevronDown />
        </button>
      </div>
    </div>
  );
}
