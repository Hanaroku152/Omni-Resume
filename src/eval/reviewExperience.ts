import type { Resume } from "../flow";
import { hasPlaceholder } from "../placeholders";
import { hasStarterText } from "../starter";
import type { Session } from "./ReviewPanel";
import type { Note } from "./manuscript";
import { uniqueSpan } from "./anchors";

function lineIds(note: Note) {
  return [...new Set([...(note.targets ?? []).map(t => t.id), note.lineId])]
    .filter((id): id is string => !!id);
}

// The evidence can survive an edit elsewhere on the line. Drafts still require
// an exact match of the entire original before they can be applied.
export function noteChanged(note: Note, originals: Map<string,string>, lines: Map<string,string>) {
  return lineIds(note).some(id => {
    const before = originals.get(id), after = lines.get(id);
    if (after == null || before == null) return true;
    if (before === after) return false;
    if (note.margin || note.rule === "emphasis" || note.dimension === "视觉与排版") return true;
    const refs = note.targets?.filter(t => t.id === id);
    if (!refs?.length) return true;
    const plain = (text: string) => text.replace(/\*\*([^*\n]+)\*\*/g, "$1").replace(/[\s\u200b\u00ad]/g, "");
    const oldText = plain(before), newText = plain(after);
    return refs.some(t => t.kind !== "text" || !t.exact ||
      uniqueSpan(oldText, t) < 0 || uniqueSpan(newText, t) < 0);
  });
}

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

// A running task owns exact line IDs and image geometry. History labels may
// tolerate punctuation edits, but retries must always use the captured source.
export function sameReviewSource(a: Resume, b: Resume) {
  const keys = ["template", "lines", "settings", "templateStyle", "pictures", "freeform"] as const;
  return a === b || keys.every(k => a[k] === b[k] || JSON.stringify(a[k]) === JSON.stringify(b[k]));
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
  if (!session) return [];
  const lines = new Map(doc.lines.map((l) => [l.id, l.text]));
  return (session.notes || []).flatMap((note, index) => {
    const ids = lineIds(note);
    const remaining = ids.filter(id => lines.has(id));
    const changed = noteChanged(note, session.originals, lines);
    return remaining.length ? [{note, index, id: remaining[0], ids: remaining, changed}] : [];
  });
}
