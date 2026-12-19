import { fingerprint } from "./pipeline/fingerprint";
import { access, type Saved } from "./reportStore";
import {
  historyRange,
  indexKey,
  pendingEvaluation,
  readIndex,
  type EvaluationIndex,
} from "./evaluationStore";
import { validWall } from "./medalStore";
import type { Point } from "./scoreHistory";

// JSON would silently turn the map of original text into {}.
type Packed = Omit<Saved, "originals"> & { originals: [string, string][] };
export type ReportArchive = {
  latest?: string | Packed;
  records: [string, Packed][];
};
// The internal comparison key includes model endpoint URLs. Backups need
// only its digest to establish whether a later review used the same settings.
async function pack({ originals, last, ...data }: Saved): Promise<Packed> {
  const key = last.key.startsWith("scope:")
    ? last.key
    : "scope:" + (await fingerprint(last.key).catch(() => ""));
  return { ...data, last: { ...last, key }, originals: [...originals] };
}
const unpack = ({ originals, ...data }: Packed): Saved => ({
  ...data,
  originals: new Map(originals),
});

export async function exportEvaluation(id: string) {
  await pendingEvaluation(id);
  const snapshot = await access<{
    index?: EvaluationIndex;
    latest?: string | Saved;
    records: [string, Saved][];
  }>("readonly", (store, done) => {
    const result: {
      index?: EvaluationIndex;
      latest?: string | Saved;
      records: [string, Saved][];
    } = { records: [] };
    done(result);
    readIndex(store, id, (index) => {
      result.index = index;
    });
    const current = store.get(id);
    current.onsuccess = () => {
      result.latest = current.result;
    };
    const cursor = store.openCursor(historyRange(id));
    cursor.onsuccess = () => {
      const row = cursor.result;
      if (!row) return;
      result.records.push([(row.key as string[])[1], row.value]);
      row.continue();
    };
  });
  const { latest, records, index } = snapshot;
  const archive: ReportArchive = {
    latest: latest && typeof latest !== "string" ? await pack(latest) : latest,
    records: await Promise.all(
      records.map(
        async ([key, data]): Promise<[string, Packed]> => [
          key,
          await pack(data),
        ],
      ),
    ),
  };
  const ids = new Set(records.map(([key]) => key));
  // Some older backups already contain scores whose reports were never copied.
  const scores = index!.scores.map((p) =>
    p.reportId && !ids.has(p.reportId) ? scoreOnly(p) : p,
  );
  return { archive, scores, wall: index!.wall };
}

function scoreOnly(p: Point): Point {
  const { time, score, scope } = p;
  return { time, score, scope };
}

function verify(ok: unknown): asserts ok {
  if (!ok) throw Error("测评记录不完整，未恢复。");
}
function verifyRecord(data: Packed) {
  verify(
    data &&
      typeof data.stamp === "string" &&
      typeof data.mode === "string" &&
      typeof data.jd === "string" &&
      typeof data.last?.key === "string" &&
      /^scope:(?:[a-f0-9]{64})?$/.test(data.last.key) &&
      Array.isArray(data.last.results) &&
      Array.isArray(data.last.entries) &&
      Array.isArray(data.target?.roles) &&
      Array.isArray(data.target.needs) &&
      Array.isArray(data.originals) &&
      data.originals.every(
        (pair) =>
          Array.isArray(pair) &&
          pair.length === 2 &&
          pair.every((s) => typeof s === "string"),
      ),
  );
  verify(new Map(data.originals).size === data.originals.length);
  const report = data.report;
  verify(
    report &&
      Array.isArray(report.entries) &&
      (!report.notes || Array.isArray(report.notes)) &&
      (!report.sheets ||
        (Array.isArray(report.sheets) &&
          report.sheets.every(
            (s) =>
              typeof s?.image === "string" &&
              (!s.image ||
                /^data:image\/(png|jpeg|webp);base64,/i.test(s.image)),
          ))),
  );
  if (report.score)
    verify(
      report.evaluation &&
        Array.isArray(report.score.groups) &&
        (report.score.total == null || Number.isFinite(report.score.total)),
    );
}

// V1 backups contain no report bodies. Do not reconnect a copied score to a
// different document, even if that document happens to exist on this device.
export function validateEvaluation(
  archive: ReportArchive | undefined,
  data: Record<string, unknown>,
) {
  const ids = new Set<string>();
  if (archive !== undefined) {
    verify(archive && Array.isArray(archive.records));
    for (const row of archive.records) {
      verify(Array.isArray(row) && row.length === 2);
      const [key, record] = row;
      verify(typeof key === "string" && key && !ids.has(key));
      verifyRecord(record);
      ids.add(key);
    }
    if (typeof archive.latest === "string") verify(ids.has(archive.latest));
    else if (archive.latest !== undefined) verifyRecord(archive.latest);
  }
  if (data.medals !== undefined) verify(validWall(data.medals));
  if (data.scores !== undefined) {
    verify(Array.isArray(data.scores));
    data.scores = data.scores.map((p: Point) => {
      verify(
        Number.isFinite(p?.time) &&
          Number.isFinite(new Date(p.time).getTime()) &&
          Number.isFinite(p.score),
      );
      if (!archive) return scoreOnly(p);
      if (p.reportId !== undefined) verify(ids.has(p.reportId));
      return p;
    });
  }
}

type Copy = {
  id: string;
  reports?: ReportArchive;
  data: Record<string, unknown>;
};
export function stageEvaluations(copies: Copy[]) {
  return access<void>("readwrite", (store) => {
    for (const { id, reports, data } of copies) {
      const index: EvaluationIndex = {
        scores: (data.scores as Point[] | undefined) ?? [],
        wall: validWall(data.medals) ? data.medals : null,
      };
      store.add(index, indexKey(id));
      for (const [key, record] of reports?.records ?? [])
        store.add(unpack(record), [id, key]);
      const latest = reports?.latest;
      if (latest)
        store.add(typeof latest === "string" ? latest : unpack(latest), id);
    }
  });
}

export function rollbackEvaluations(ids: string[]) {
  return access<void>("readwrite", (store) => {
    for (const id of ids) {
      store.delete(indexKey(id));
      store.delete(historyRange(id));
      store.delete(id);
    }
  });
}
