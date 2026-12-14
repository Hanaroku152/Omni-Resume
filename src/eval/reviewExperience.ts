import type { Resume } from "../flow";
import { hasPlaceholder } from "../placeholders";
import { hasStarterText } from "../starter";
import type { Session } from "./ReviewPanel";

export function reviewReady(doc: Resume) {
  const lines = doc.lines;
  if (hasStarterText(doc) || lines.some((l) => hasPlaceholder(l.text)))
    return false;
  const header = lines
    .slice(
      0,
      lines.findIndex((l) => l.kind === "section"),
    )
    .map((l) => l.text)
    .join(" ");
  if (
    !lines.some((l) => l.kind === "name" && l.text.trim()) ||
    !/@|\d(?:[\s-]?\d){7}/.test(header)
  )
    return false;
  let section = "",
    education = false,
    content = 0;
  for (const line of lines) {
    if (line.kind === "section") {
      section = line.text;
      continue;
    }
    if (!line.text.trim()) continue;
    if (/教育|学历|education/i.test(section)) education = true;
    if (
      /实习|工作|项目|科研|实践|开源|experience|projects|research/i.test(
        section,
      ) &&
      line.kind !== "entry"
    )
      content += line.text.replace(/<[^>]*>|\s/g, "").length;
  }
  return education && content >= 100;
}

export function reviewStamp(doc: Resume) {
  // Keep decimal points, language names such as C++ and inline emphasis.
  const content = doc.lines
    .filter((l) => l.kind !== "blank")
    .map((l) => [
      l.kind,
      l.text
        .replace(/\s+/g, " ")
        .trim()
        .replace(/[，。；、！？,!?;]+$/, ""),
      l.depth,
      l.before,
    ]);
  return JSON.stringify([content, doc.template, doc.settings]);
}

export function liveNotes(session: Session | undefined, doc: Resume) {
  const lines = new Map(doc.lines.map((l) => [l.id, l.text]));
  return (session?.notes || []).flatMap((note) => {
    const ids = [
      ...new Set([...(note.targets || []).map((t) => t.id), note.lineId]),
    ].filter((id): id is string => !!id);
    const remaining = ids.filter(id => lines.has(id));
    const changed = ids.some(id => !lines.has(id) || lines.get(id) !== session?.originals.get(id));
    return remaining.length ? [{note, id: remaining[0], ids: remaining, changed}] : [];
  });
}
