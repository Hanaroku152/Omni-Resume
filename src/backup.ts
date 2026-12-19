import { exportEvaluation, validateEvaluation, stageEvaluations, rollbackEvaluations, type ReportArchive } from "./eval/evaluationArchive";
import {medalKey} from "./eval/medalStore";
import { readResume, uid } from "./flow";
import { normalizeEntry, uniqueName, type DocEntry } from "./docs";
import { addVersions, clearSnapshots, limit, listSnapshots, type Snapshot } from "./snapshots";
import { MAKER_DRAFT_KEY, TEMPLATES_KEY, readUserTemplate, type UserTemplate } from "./templateLibrary";
import { turnsKey } from "./agent";
import { historyKey } from "./eval/scoreHistory";
import { VIEW_KEY } from "./viewPrefs";

export const format = "omni-resume.workspace";
const fields = {
  turns: turnsKey,
  summary: (id:string) => "diyjobresume.agent.summary.v1." + id,
  scores: historyKey,
  medals: medalKey,
  decisions: (id:string) => "omni.review.decisions.v1." + id,
  preferences: (id:string) => "omni.preferences." + id,
};
const globals = {
  view: VIEW_KEY, appearance: "diyjobresume.appearance",
  marks: "resume.recentMarks.v1", maker: MAKER_DRAFT_KEY,
};
type Data = Record<string, unknown>;
type Backup = {
  format: typeof format; version: 1 | 2; createdAt: number; activeId: string;
  items: {entry:DocEntry; history:Snapshot[]; reports?: ReportArchive; data:Data}[];
  templates: UserTemplate[]; settings: Data;
};

function check(ok: unknown): asserts ok {
  if (!ok) throw new Error("备份内容不完整或版本不支持，未恢复。");
}
function object(value:unknown): value is Data {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function read(key:string) {
  const raw = localStorage.getItem(key);
  return raw === null ? undefined : JSON.parse(raw);
}

export async function createBackup(entries: DocEntry[], activeId:string): Promise<Backup> {
  const settings:Data = {};
  for (const [name,key] of Object.entries(globals))
    settings[name] = name === "appearance" ? localStorage.getItem(key) ?? undefined : read(key);
  const items = await Promise.all(entries.map(async entry => {
    const data:Data = {};
    for (const [name,key] of Object.entries(fields))
      if (name !== "medals" && name !== "scores") data[name] = read(key(entry.id));
    const {archive:reports,scores,wall} = await exportEvaluation(entry.id);
    if (scores.length) data.scores = scores;
    if (wall) data.medals = wall;
    return {entry:{...entry,folder:undefined}, data, reports, history:await listSnapshots(entry.id)};
  }));
  return {format, version:2, createdAt:Date.now(), activeId, items, templates:read(TEMPLATES_KEY) ?? [], settings};
}

// Only recognized fields are mapped to storage. A file never chooses a destination key.
export function parseBackup(raw:unknown): Backup {
  check(object(raw) && raw.format === format && (raw.version === 1 || raw.version === 2));
  const b = raw as unknown as Backup;
  check(Array.isArray(b.items) && b.items.length && Array.isArray(b.templates) && object(b.settings));
  const ids = new Set<string>();
  const items = b.items.map(({entry,history,data,reports}) => {
    check(typeof entry?.id === "string" && entry.id && !ids.has(entry.id));
    ids.add(entry.id);
    const clean = normalizeEntry(entry);
    check(clean && Array.isArray(history) && history.length <= limit && object(data));
    for (const name of Object.keys(fields)) {
      const value = data[name];
      if (value !== undefined)
        check(name === "turns" || name === "scores" ? Array.isArray(value) : object(value));
    }
    check(b.version === 2 ? !!reports : reports === undefined);
    validateEvaluation(reports, data);
    return {entry:clean, data, reports, history:history.map(row => {
      check(row.docId === entry.id && Number.isFinite(row.time) &&
        ["手动","自动","冲突保护","更新前"].includes(row.kind));
      return {id:row.id, docId:entry.id, time:row.time, kind:row.kind, doc:readResume(row.doc)};
    })};
  });
  check(ids.has(b.activeId));
  const {appearance,marks,view,maker} = b.settings;
  if (appearance !== undefined) check(appearance === "dark" || appearance === "light");
  if (marks !== undefined) check(Array.isArray(marks));
  if (view !== undefined) check(object(view));
  if (maker !== undefined) {
    check(object(maker));
    maker.doc = readResume(maker.doc);
  }
  return {...b,items,templates:b.templates.map(readUserTemplate)};
}

function copyName(names:string[], name:string) {
  const copy = uniqueName(names,name.slice(0,44) + " · 恢复副本");
  names.push(copy);
  return copy;
}

// Stage auxiliary data under new IDs first. Publish the copies in one library transaction last.
export async function restoreBackup(b:Backup, existing:DocEntry[], publish:(copies:DocEntry[])=>Promise<void>) {
  const versions:Snapshot[] = [];
  const changes = new Map<string,string>();
  const names = existing.map(x=>x.name);
  const templateIds = new Map<string,string>();
  let skipped = 0;
  if (b.templates.length) {
    const current = read(TEMPLATES_KEY) ?? [];
    check(Array.isArray(current));
    const taken = current.map(t=>t?.name);
    const added = b.templates.map(t=>{
      const id = uid();
      check(!templateIds.has(t.id));
      templateIds.set(t.id,id);
      return {...t,id,name:copyName(taken,t.name)};
    });
    changes.set(TEMPLATES_KEY,JSON.stringify([...current,...added]));
  }
  for (const [name,key] of Object.entries(globals)) {
    const value = b.settings[name];
    if (value === undefined) continue;
    if (localStorage.getItem(key) !== null) { skipped++; continue; }
    if (name === "maker" && object(value)) value.id = uid();
    changes.set(key,name === "appearance" ? String(value) : JSON.stringify(value));
  }
  const copies = b.items.map(({entry,history,data})=>{
    const id = uid(), name = copyName(names,entry.name);
    const doc = {...entry.doc,name};
    const style = doc.templateStyle;
    if (style && templateIds.has(style.id)) doc.templateStyle = {...style,id:templateIds.get(style.id)!};
    for (const row of history) versions.push({...row,id:uid(),docId:id});
    for (const [field,key] of Object.entries(fields)) {
      if (data[field] === undefined) continue;
      check(localStorage.getItem(key(id)) === null);
      changes.set(key(id),JSON.stringify(data[field]));
    }
    return {id,name,doc,updatedAt:Date.now()};
  });
  const previous = new Map<string,string|null>();
  let staged = false;
  try {
    for (const [key,value] of changes) {
      const old = localStorage.getItem(key);
      localStorage.setItem(key,value);
      previous.set(key,old);
    }
    await stageEvaluations(copies.map(({id},i) => ({id, reports:b.items[i].reports, data:b.items[i].data})));
    staged = true;
    await addVersions(versions);
    await publish(copies);
    return skipped;
  } catch (error) {
    if (staged) await rollbackEvaluations(copies.map(item=>item.id));
    for (const [key,old] of previous) {
      if (localStorage.getItem(key) !== changes.get(key)) continue;
      if (old === null) localStorage.removeItem(key);
      else localStorage.setItem(key,old);
    }
    await Promise.allSettled(copies.map(item=>clearSnapshots(item.id)));
    throw error;
  }
}
