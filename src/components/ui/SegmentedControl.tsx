import { useLayoutEffect, useRef } from "react";

type Props<T extends string> = {
  className: string;
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
};

export function SegmentedControl<T extends string>({
  className,
  label,
  options,
  value,
  onChange,
  disabled,
}: Props<T>) {
  const group = useRef<HTMLDivElement>(null);
  const previous = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    const from = previous.current;
    const to = group.current?.querySelector<HTMLButtonElement>(
      '[aria-selected="true"]',
    );
    previous.current = to ?? null;
    if (
      !from ||
      !to ||
      from === to ||
      !from.isConnected ||
      from.offsetTop !== to.offsetTop ||
      !to.offsetWidth
    )
      return;
    // Measure only on selection changes. The highlight uses the button's own
    // dimensions at rest, including when the panel is resized or fonts load.
    const mark = to.querySelector<HTMLElement>(".segment-mark");
    if (!mark) return;
    mark.style.setProperty("--shift", from.offsetLeft - to.offsetLeft + "px");
    mark.style.setProperty(
      "--stretch",
      String(from.offsetWidth / to.offsetWidth),
    );
    mark.classList.add("from-neighbour");
  }, [value]);

  return (
    <div
      ref={group}
      className={className + " segments"}
      role="tablist"
      aria-label={label}
    >
      {options.map(([id, name], index) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={id === value}
          tabIndex={id === value ? 0 : -1}
          disabled={disabled}
          onClick={() => onChange(id)}
          onKeyDown={(event) => {
            if (event.altKey || event.metaKey || event.ctrlKey) return;
            const count = options.length;
            const next = {
              ArrowRight: (index + 1) % count,
              ArrowLeft: (index + count - 1) % count,
              Home: 0,
              End: count - 1,
            }[event.key];
            if (next === undefined) return;
            event.preventDefault();
            group.current?.querySelectorAll("button")[next]?.focus();
            onChange(options[next][0]);
          }}
        >
          {id === value && <i aria-hidden="true" className="segment-mark" />}
          {name}
        </button>
      ))}
    </div>
  );
}
