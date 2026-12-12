import { memo, type CSSProperties } from "react";
import sample from "./sample-layout.json";
import { PAGE, type Template } from "./flow";
import { STARTER_PAGE } from "./starter";

// Keep the rail independent of the document being typed into.
const rows = sample.lines
  .filter((line) => line.kind !== "blank")
  .map((line) => ({
    ...line,
    text: line.text
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/<[^>]*>|\*\*|`/g, "")
      .trim(),
  }));

export const TemplatePreview = memo(function TemplatePreview({
  template: { id, color },
}: {
  template: { id: Template; color: string };
}) {
  const page = id === "blank" ? PAGE : STARTER_PAGE;
  return (
    <div
      className={`mini-paper mini-${id} sample-sheet sheet-${id}`}
      aria-hidden="true"
      style={
        {
          "--sheet-ratio": page.width + "/" + page.height,
          color,
        } as CSSProperties
      }
    >
      {id !== "blank" && (
        <div className="sample-body">
          {rows.map(({ id: key, text, kind }, index) => (
            <div
              key={key}
              className={`sample-${index === 1 ? "contact" : kind}`}
            >
              {kind === "entry"
                ? text
                    .split(" | ")
                    .map((cell, i) => <div key={i}>{cell.trim()}</div>)
                : text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
});
