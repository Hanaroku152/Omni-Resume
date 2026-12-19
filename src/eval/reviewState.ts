import type { Note } from "./manuscript";
import { noteChanged } from "./reviewExperience";
import { fingerprint } from "./pipeline/fingerprint";

export type DecisionState = "pending" | "verified" | "ignored";
const key = (id: string) => "omni.review.decisions.v1." + id;

export function clearDecisions(id: string) {
  try { localStorage.removeItem(key(id)); } catch { /* Storage may be disabled. */ }
}

// One instance belongs to one report. Neither the report nor its source text
// is stored in localStorage. Restore only an identical, ordered issue set.
export function createReviewState(id: string, notes: Note[], originals: Map<string,string>, context: unknown, persist=true) {
  const listeners = new Set<() => void>();
  let decisions: DecisionState[] = notes.map(() => "pending");
  let changed: number[] = [];
  let digest = "";
  let retired = false;
  const touched = new Set<number>();
  function emit() { listeners.forEach(listener => listener()); }
  function save() {
    if (!persist || !digest || retired) return;
    try {
      localStorage.setItem(key(id), JSON.stringify({ digest, decisions }));
    } catch { /* Keep the live session usable without storage. */ }
  }
  function valid(index: number, value: unknown): value is DecisionState {
    return Number.isInteger(index) && !!notes[index] && notes[index].type !== "亮点" &&
      (value === "verified" || value === "ignored" || value === "pending");
  }
  const ready = fingerprint([context, [...originals], notes.map(n => [
    n.type, n.rule, n.title, n.body, n.lineId, n.targets?.map(t => [t.id,t.exact,t.prefix,t.suffix]),
  ])]).then(hash => {
    digest = hash;
    if (retired || !persist) return;
    try {
      const saved = JSON.parse(localStorage.getItem(key(id)) ?? "null");
      if (saved?.digest === digest && Array.isArray(saved.decisions)) {
        decisions = decisions.map((v,i) =>
          !touched.has(i) && valid(i,saved.decisions[i]) ? saved.decisions[i] : v);
        emit();
      }
    } catch { /* Ignore invalid local data. */ }
    if (touched.size) save();
  }).catch(() => { /* No Web Crypto on insecure origins. */ });
  return {
    ready,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    snapshot: () => decisions,
    message: () => ({ decisions, changed }),
    decide(index: number, value: unknown) {
      if (retired || !valid(index,value) || changed.includes(index)) return;
      touched.add(index);
      decisions = decisions.map((v,i) => i === index ? value : v);
      save();
      emit();
    },
    update(lines: Map<string,string>) {
      const next = notes.flatMap((n,i) => noteChanged(n,originals,lines) ? [i] : []);
      if (next.join() === changed.join()) return;
      changed = next;
      emit();
    },
    keep() { persist=true; void ready.then(save); },
    retire() { retired = true; },
  };
}
export type ReviewState = ReturnType<typeof createReviewState>;
