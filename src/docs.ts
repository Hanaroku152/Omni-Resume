import {
  OLD_KEY,
  STORAGE_KEY,
  initialResume,
  parseMarkdown,
  readResume,
  uid,
} from "./flow";
import type { Resume, Template } from "./flow";
import { AGENT_TURNS_KEY, turnsKey } from "./agent";

// 多份简历存在同一个键里：避免每份简历各占一个 localStorage 键，
// 也方便一次性读写、避免切换时漏存。
export const DOCS_KEY = "diyjobresume.docs.v1";
export const RECOVERY_KEY = "diyjobresume.docs.recovery";

export interface DocEntry {
  id: string;
  name: string;
  updatedAt: number;
  doc: Resume;
  folder?: { name: string; version: string; dirty: boolean };
}
export interface DocLibrary {
  activeId: string;
  items: DocEntry[];
}

const now = () => Date.now();

export function makeEntry(doc: Resume, name = doc.name): DocEntry {
  return { id: uid(), name, updatedAt: now(), doc };
}

export function blankResume(template: Template, name: string): Resume {
  const doc = initialResume(template);
  return {
    ...doc,
    name,
    pictures: [],
    freeform: undefined,
    freeformArchive: undefined,
    freeformBaseline: undefined,
    // 只留姓名和联系方式，方便直接开始写
    lines:
      template === "blank"
        ? doc.lines
        : parseMarkdown("# 姓名\n手机 | 邮箱\n## 教育背景\n## 实习经历"),
  };
}

export function cloneResume(doc: Resume, name: string): Resume {
  const copy = JSON.parse(JSON.stringify(doc)) as Resume;
  return { ...copy, name };
}

export function uniqueName(taken: string[], base: string) {
  if (!taken.includes(base)) return base;
  let i = 2;
  while (taken.includes(`${base} ${i}`)) i++;
  return `${base} ${i}`;
}

export function normalizeEntry(raw: unknown): DocEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Partial<DocEntry>;
  if (!item.doc) return null;
  try {
    const doc = readResume(item.doc);
    return {
      id: String(item.id || uid()),
      name: String(item.name || doc.name || "未命名简历").slice(0, 60),
      updatedAt: Number(item.updatedAt) || now(),
      doc,
      ...(typeof item.folder?.name === "string" &&
      typeof item.folder.version === "string" &&
      /^[a-f0-9]{64}$/.test(item.folder.version)
        ? { folder: { ...item.folder, dirty: item.folder.dirty === true } }
        : {}),
    };
  } catch {
    return null;
  }
}

type RawTurn = {
  role?: unknown;
  text?: unknown;
  notes?: unknown;
  rejected?: unknown;
};

function parseTurns(raw: string): RawTurn[] | null {
  try {
    const list = JSON.parse(raw) as unknown;
    return Array.isArray(list) ? (list as RawTurn[]) : null;
  } catch {
    return null;
  }
}

// 只比较“对话内容”，忽略键顺序和空字段
const turnSig = (turn: RawTurn) =>
  JSON.stringify({
    role: turn.role,
    text: turn.text,
    notes: turn.notes ?? null,
    rejected: turn.rejected ?? null,
  });

// 判断 stored 是否以 legacy 开头；是的话返回多出来的部分（可能为空）
function stripLegacy(stored: RawTurn[], legacy: RawTurn[]) {
  if (stored.length < legacy.length) return null;
  for (let i = 0; i < legacy.length; i++)
    if (turnSig(stored[i]) !== turnSig(legacy[i])) return null;
  return stored.slice(legacy.length);
}

// 早期只有一条「公共」对话记录，而且会被读到就复制到当前简历里。
// 这里把旧对话交给最早的那份简历，并清掉其它简历里一模一样的副本，
// 免得新建的简历一打开助手就带着别人的对话。
export function settleLegacyTurns(items: DocEntry[]) {
  try {
    const legacyRaw = localStorage.getItem(AGENT_TURNS_KEY),
      legacy = legacyRaw ? parseTurns(legacyRaw) : null;
    if (!legacyRaw || !legacy?.length || !items.length) return;
    const oldest = [...items].sort((a, b) => a.updatedAt - b.updatedAt)[0];
    for (const item of items) {
      if (item.id === oldest.id) continue;
      const key = turnsKey(item.id),
        storedRaw = localStorage.getItem(key),
        stored = storedRaw ? parseTurns(storedRaw) : null;
      if (!stored) continue;
      const rest = stripLegacy(stored, legacy);
      // 这份简历的对话就是旧对话的副本（可能后面又聊了几句）
      if (rest === null) continue;
      if (rest.length) localStorage.setItem(key, JSON.stringify(rest));
      else localStorage.removeItem(key);
    }
    const oldestKey = turnsKey(oldest.id);
    if (!localStorage.getItem(oldestKey))
      localStorage.setItem(oldestKey, legacyRaw);
    localStorage.removeItem(AGENT_TURNS_KEY);
  } catch {
    /* 只是收拾旧数据，失败不影响使用 */
  }
}

let verifiedRaw: string | null = null;
function write(library: DocLibrary) {
  const raw = localStorage.getItem(DOCS_KEY);
  if (raw && raw !== verifiedRaw) {
    let damaged = false;
    try {
      const parsed = JSON.parse(raw);
      damaged =
        !Array.isArray(parsed.items) ||
        !parsed.items.length ||
        parsed.items.some((item: unknown) => !normalizeEntry(item));
    } catch {
      damaged = true;
    }
    if (damaged) {
      // Never replace a damaged library unless its original bytes are safely backed up.
      const key = localStorage.getItem(RECOVERY_KEY)
        ? `${RECOVERY_KEY}.${uid()}`
        : RECOVERY_KEY;
      localStorage.setItem(key, raw);
    }
  }
  const next = JSON.stringify(library);
  localStorage.setItem(DOCS_KEY, next);
  verifiedRaw = next;
  return next;
}

// 读取简历列表；老版本只有单份文档，这里自动装进列表，用户不会丢稿。
export function loadLibrary(initialize = true): { library: DocLibrary; notice: string; unreadable?: boolean } {
  let damaged = false;
  try {
    const raw = localStorage.getItem(DOCS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DocLibrary>;
      const items = Array.isArray(parsed.items)
        ? parsed.items.map(normalizeEntry).filter((x): x is DocEntry => !!x)
        : [];
      if (items.length) {
        const activeId = items.some((i) => i.id === parsed.activeId)
          ? String(parsed.activeId)
          : items[0].id;
        if (initialize) settleLegacyTurns(items);
        return {
          library: { activeId, items },
          notice:
            items.length === parsed.items?.length
              ? ""
              : "部分草稿无法读取，旧版原始列表仍保留。",
        };
      }
      damaged = true;
    }
  } catch {
    damaged = true;
    /* 损坏就尝试从旧键恢复，下面统一处理 */
  }
  let doc: Resume | null = null,
    notice = damaged
      ? "简历列表无法读取，原始数据仍保留；恢复旧稿或下载备份后再继续。"
      : "";
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) doc = readResume(JSON.parse(saved));
    else {
      const old = localStorage.getItem(OLD_KEY);
      if (old) {
        doc = readResume(JSON.parse(old));
        notice = "已迁移旧版文字与图片，原草稿仍保留。旧版自由色块不转入正文。";
      }
    }
  } catch {
    notice = "草稿读取失败，原始数据仍保留。请先导出旧稿或导入备份。";
  }
  const first = makeEntry(doc || initialResume());
  const library = { activeId: first.id, items: [first] };
  if (initialize && !damaged) {
    try {
      write(library);
    } catch {
      notice = "无法保存到本机，请下载备份；刷新前不要关闭页面。";
    }
  }
  if (initialize) settleLegacyTurns(library.items);
  return { library, notice, unreadable: !doc && (damaged || !!notice) };
}

export function saveLibrary(library: DocLibrary) {
  write(library);
}

export class DraftConflict extends Error {
  constructor() {
    super("另一标签页更新了简历。本页已暂停写入。");
  }
}

function latestLibrary(raw: string | null): DocLibrary {
  if (!raw) throw new DraftConflict();
  const data = JSON.parse(raw);
  if (!Array.isArray(data.items) || !data.items.length)
    throw new DraftConflict();
  const items = data.items.map((item: unknown) => {
    const entry = normalizeEntry(item);
    if (!entry) throw new DraftConflict();
    return entry;
  });
  return { activeId: data.activeId, items };
}

// A session belongs to one mounted editor. Never use verifiedRaw as its baseline:
// that value only tracks backups of damaged bytes, not this tab's edits.
export function openSession() {
  const boot = loadLibrary();
  let base = boot.library;
  let bytes: string | null = null;
  try {
    bytes = localStorage.getItem(DOCS_KEY);
  } catch {
    /* report at save */
  }
  function external() {
    const raw = localStorage.getItem(DOCS_KEY);
    if (raw === bytes) return null;
    return { raw, library: latestLibrary(raw) };
  }
  function commit(next: DocLibrary) {
    const other = external();
    if (other) {
      next = mergeDrafts(base, latestLibrary(bytes), next, other.library);
    }
    if (localStorage.getItem(DOCS_KEY) !== (other ? other.raw : bytes))
      throw new DraftConflict();
    bytes = write(next);
    base = next;
    return next.items;
  }
  function refresh(id: string, copy?: DocEntry) {
    const other = external();
    const latest = other?.library ?? base;
    const target =
      copy ?? latest.items.find((item) => item.id === id) ?? latest.items[0];
    const items = copy ? [copy, ...latest.items] : latest.items;
    if (localStorage.getItem(DOCS_KEY) !== (other ? other.raw : bytes))
      throw new DraftConflict();
    const next = { activeId: target.id, items };
    bytes = write(next);
    base = next;
    return { target, items };
  }
  return { ...boot, commit, refresh, external };
}

export function mergeDrafts(base: DocLibrary, baseline: DocLibrary, next: DocLibrary, remote: DocLibrary) {
  const previous = new Map(base.items.map((x) => [x.id, x]));
  const stored = new Map(baseline.items.map((x) => [x.id, x]));
  const wanted = new Map(next.items.map((x) => [x.id, x]));
  const latest = new Map(remote.items.map((x) => [x.id, x]));
  // A renamed or deleted remote draft must never be silently resurrected.
  for (const [id, old] of previous) {
    if (old === wanted.get(id) && id !== next.activeId) continue;
    if (JSON.stringify(stored.get(id)) !== JSON.stringify(latest.get(id)))
      throw new DraftConflict();
  }
  const items = next.items.flatMap((item) =>
    previous.get(item.id) !== item || item.id === next.activeId
      ? [item]
      : latest.has(item.id)
        ? [latest.get(item.id)!]
        : [],
  );
  for (const item of latest.values())
    if (!previous.has(item.id)) items.push(item);
  return { ...next, items };
}
