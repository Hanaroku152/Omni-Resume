import type { ComponentPropsWithoutRef } from "react";
import { ChevronDown } from "lucide-react";

type ToolButtonProps = ComponentPropsWithoutRef<"button"> & {
  label: string;
  shortcut?: string;
};

export function ToolButton({ label, shortcut, ...props }: ToolButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      data-hint={shortcut ? label + " " + shortcut : label}
      {...props}
    />
  );
}

export function SelectField(props: ComponentPropsWithoutRef<"select">) {
  return (
    <span className="select-shell">
      <select {...props} />
      <ChevronDown size={13} aria-hidden="true" />
    </span>
  );
}
