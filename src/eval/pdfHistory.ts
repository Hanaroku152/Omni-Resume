import { fingerprint } from "./pipeline/fingerprint";
import type { Session } from "./ReviewPanel";
import { access } from "./reportStore";
import { createReviewState, clearDecisions } from "./reviewState";
import { nextWall } from "./medalStore";
import { indexKey, publishIndex, readIndex, type EvaluationIndex } from "./evaluationStore";
import type { PdfPage } from "../pdfLayout";
import type { Kind } from "../flow";
export type PdfSource = {
  pages: PdfPage[];
  texts?: Record<string,string>;
  groups?: Record<string, string>;
  corrections: Record<string, Kind>;
};
export type RecordInfo = {
  id: string;
  family: string;
  name: string;
  time: number;
  score: number | null;
  comparison?: string;
};
type Stored = {
  originals: Session["originals"];
  source: PdfSource;
  session: Omit<
    Session,
    "progress" | "originals" | "notes" | "cache" | "synthesis"
  >;
};
const index = "pdf-index-v1",
  key = "pdf-record-v1";
const range = () => IDBKeyRange.bound([index], [index, []]);
export const pdfHistory = () =>
  access<RecordInfo[]>("readonly", (db, done) => {
    const req = db.getAll(range());
    req.onsuccess = () => done(req.result.sort((a, b) => b.time - a.time));
  });
export async function storePDF(
  info: RecordInfo,
  source: PdfSource,
  s: Session,
) {
  const { report, mode, target, jd, last, score, scorePending, planning } = s;
  if (scorePending || score==null || info.score!==score) return;
  info = {...info, comparison:await fingerprint(last.key)};
  const pages = source.pages.map((p, i) => ({
    ...p,
    image: report.sheets?.[i]?.image === p.image ? "" : p.image,
  }));
  const record: Stored = {
    originals: s.originals,
    source: { ...source, pages },
    session: { report, mode, target, jd, last, score, scorePending, planning },
  };
  const savedIndex = await access<EvaluationIndex | undefined>("readwrite", (db, done) => {
    db.put(info, [index, info.id]);
    db.put(record, [key, info.id]);
    if (info.score != null) readIndex(db, info.family, prior => {
      const next = { ...prior, wall: nextWall(prior.wall, report.score?.extra?.lines ?? [], false) };
      db.put(next, indexKey(info.family));
      done(next);
    });
  });
  if (savedIndex) publishIndex(info.family, savedIndex, false);
}
export async function restorePDF(info: RecordInfo) {
  const record = await access<Stored>("readonly", (db, done) => {
    const req = db.get([key, info.id]);
    req.onsuccess = () => done(req.result);
  });
  if (!record) throw Error("这份记录已被删除");
  const { source, session } = record;
  const { report, target, jd, mode } = session;
  const notes = report.notes ?? [];
  const originals = record.originals;
  source.pages.forEach((p, i) => {
    p.image ||= report.sheets?.[i]?.image ?? "";
  });
  const progress = createReviewState(info.id, notes, originals, [
    target,
    jd,
    mode,
  ]);
  await progress.ready;
  return { source, session: { ...session, progress, notes, originals } };
}
export async function forgetPDF(family: string) {
  const ids = await access<string[]>("readwrite", (db, done) => {
    const req = db.getAll(range());
    req.onsuccess = () => {
      const items: RecordInfo[] = req.result.filter(
        (r: RecordInfo) => r.family === family,
      );
      for (const { id } of items) {
        db.delete([index, id]);
        db.delete([key, id]);
      }
      db.delete(indexKey(family));
      done(items.map((r) => r.id));
    };
  });
  ids.forEach(clearDecisions);
  publishIndex(family, { scores: [], wall: null }, false);
}
export function samePerson(
  before: Map<string, string>,
  after: Map<string, string>,
  name?: string,
  next?: string,
) {
  const head = (m: Map<string, string>) =>
    [...m.values()].slice(0, 5).join(" ").toLowerCase();
  const a = head(before),
    b = head(after);
  const normalize = (s?: string) => s?.replace(/\s/g, "").toLowerCase();
  if (name && next && normalize(name) !== normalize(next)) return false;
  let matched = false;
  for (const re of [/[\w.+-]+@[\w.-]+\.[a-z]+/i, /1[3-9]\d{9}/]) {
    const left = a.match(re)?.[0],
      right = b.match(re)?.[0];
    if (left && right) {
      if (left !== right) return false;
      matched = true;
    }
  }
  if (matched) return true;
  if (!name || !next) return false;
  // A shared display name alone (including generic OCR titles) is insufficient.
  const passages=(m:Map<string,string>)=>[...m.values()].map(s=>normalize(s)!)
    .filter(s=>s.length>=12 && s!==normalize(name));
  const original=new Set(passages(before));
  return passages(after).some(s=>original.has(s));
}
