import { access, type Live, type Saved } from "./reportStore";
import {
  medalKey,
  nextWall,
  readMedals,
  update as mirrorWall,
  type Wall,
} from "./medalStore";
import {
  historyKey,
  readScores,
  writeScores,
  type Point,
} from "./scoreHistory";
import { fingerprint } from "./pipeline/fingerprint";
import type { Medal } from "./medals";

export type EvaluationIndex = { scores: Point[]; wall: Wall | null };
export type Completion = { score: number; medals: Medal[] };
// Numeric namespace cannot collide with existing [documentId, reportId] or PDF keys.
export const indexKey = (id: string) => [1, id];
export const historyRange = (id: string) => IDBKeyRange.bound([id], [id, []]);

// Serialize a document's writes even while the score fingerprint is being computed.
// Across tabs the read/modify/write is serialized by the IDB transaction itself.
const pending = new Map<string, Promise<void>>();
function enqueue(id: string, write: () => Promise<void>) {
  const next = (pending.get(id) ?? Promise.resolve())
    .catch(() => {})
    .then(write);
  pending.set(id, next);
  const release = () => {
    if (pending.get(id) === next) pending.delete(id);
  };
  next.then(release, release);
  return next;
}
export const pendingEvaluation = (id: string) => pending.get(id);

export function readIndex(
  store: IDBObjectStore,
  id: string,
  done: (index: EvaluationIndex) => void,
) {
  const req = store.get(indexKey(id));
  req.onsuccess = () =>
    done(req.result ?? { scores: readScores(id), wall: readMedals(id) });
}

// Old keys remain best-effort mirrors for existing installations. New readers
// always consult the transactional index, including when localStorage is full.
export function publishIndex(
  id: string,
  index: EvaluationIndex,
  scores = true,
) {
  if (scores) writeScores(id, index.scores);
  mirrorWall(id, index.wall);
  window.dispatchEvent(
    new CustomEvent("evaluation-index", { detail: { id, scores, index } }),
  );
  if (typeof BroadcastChannel !== "undefined") {
    try {
      const channel = new BroadcastChannel("omni.evaluation");
      channel.postMessage({ id, scores });
      channel.close();
    } catch {
      /* Storage events still reach tabs with available localStorage. */
    }
  }
}

export function observeIndex(
  id: string,
  apply: (index: EvaluationIndex, arrival: boolean) => void,
  scores = false,
) {
  let generation = 0;
  const reload = () => {
    const current = ++generation;
    void access<EvaluationIndex>("readonly", (store, done) =>
      readIndex(store, id, done),
    )
      .then((index) => {
        if (generation === current) apply(index, false);
      })
      .catch(() => {
        /* Keep the initial localStorage mirror if IDB is unavailable. */
      });
  };
  const local = (e: Event) => {
    const change = (e as CustomEvent).detail;
    if (change.id === id && (!scores || change.scores)) {
      generation++;
      apply(change.index, true);
    }
  };
  const storage = (e: StorageEvent) => {
    if (!e.key || e.key === (scores ? historyKey : medalKey)(id)) reload();
  };
  let channel: BroadcastChannel | undefined;
  try {
    channel = new BroadcastChannel("omni.evaluation");
    channel.onmessage = (e) => {
      if (e.data?.id === id && (!scores || e.data.scores)) reload();
    };
  } catch {
    /* Older browsers use storage events. */
  }
  window.addEventListener("evaluation-index", local);
  window.addEventListener("storage", storage);
  reload();
  return () => {
    generation++;
    channel?.close();
    window.removeEventListener("evaluation-index", local);
    window.removeEventListener("storage", storage);
  };
}

// The review cache includes generated JD requirements. Trend comparisons use
// the supplied JD, keeping the model, rubric and fallback boundaries intact.
export async function trendScope(data: Saved) {
  const key=data.last?.key;
  if (!key || key.startsWith("scope:")) return;
  const e=data.report?.evaluation;
  if (!e?.target || !e.version || !e.weights) return fingerprint(key);
  const prefix=JSON.stringify([e.version,{...e.target,tone:undefined},e.weights]);
  if (!key.startsWith(prefix) || key===prefix) return fingerprint(key);
  let settings;
  try { settings=JSON.parse(key.slice(prefix.length)); }
  catch { return fingerprint(key); }
  if (!Array.isArray(settings) || settings[7]!=="deep-evidence-v2" || typeof settings[5]!=="string")
    return fingerprint(key);
  const [text,url,vision,visionUrl,privacy,jd,,version,...fallbacks]=settings;
  const {stage,roles,school,needs}=e.target;
  return fingerprint([e.version,e.weights,stage,roles,school,data.mode,text,url,vision,visionUrl,
    privacy,jd.trim(),jd.trim()?undefined:needs,version,fallbacks]);
}

// Resolve old records only when the history is opened. Never rewrite archives.
export async function restoreTrend(id:string, points:Point[], signal:AbortSignal) {
  const result=points.slice();
  for(const [i,p] of points.entries()){
    if(signal.aborted) return points;
    if(!p.reportId) continue;
    const reportId=p.reportId;
    const scope=await access<Saved|undefined>("readonly",(store,done)=>{
      const req=store.get([id,reportId]);
      req.onsuccess=()=>done(req.result);
    }).then(data=>data && data.score===p.score ? trendScope(data) : undefined).catch(()=>undefined);
    if(scope && scope!==p.scope) result[i]={...p,scope};
  }
  return result;
}

export function saveEvaluation(
  id: string,
  session: Live,
  sample: boolean,
  completed: Completion,
) {
  if (session.scorePending || session.score == null || session.score !== completed.score)
    return Promise.resolve();
  const {
    report,
    originals,
    mode,
    target,
    jd,
    last,
    score,
    scorePending,
    stamp,
    planning,
  } = session;
  const data: Saved = {
    report,
    originals,
    mode,
    target,
    jd,
    last,
    score,
    scorePending,
    stamp,
    planning,
  };
  const time = Date.now();
  return enqueue(id, async () => {
    const scope = await trendScope(data).catch(() => undefined);
    const reportId = Array.from(
      crypto.getRandomValues(new Uint32Array(4)),
    ).join("-");
    const index = await access<EvaluationIndex>("readwrite", (store, done) => {
      readIndex(store, id, (prior) => {
        const next = {
          scores: [
            ...prior.scores,
            { time, scope, score: completed.score, reportId },
          ],
          wall: nextWall(prior.wall, completed.medals, sample),
        };
        store.add(data, [id, reportId]);
        store.put(reportId, id);
        store.put(next, indexKey(id));
        done(next);
      });
    });
    publishIndex(id, index);
  });
}

export function acknowledgeMedals(id: string, seen: Wall) {
  return enqueue(id, async () => {
    const index = await access<EvaluationIndex | undefined>(
      "readwrite",
      (store, done) => {
        readIndex(store, id, (current) => {
          if (current.wall?.time !== seen.time || !current.wall.unread.length)
            return;
          current.wall.unread = [];
          store.put(current, indexKey(id));
          done(current);
        });
      },
    );
    if (index) publishIndex(id, index, false);
  });
}

export function removeEvaluation(id: string, keepLatest = false) {
  return enqueue(id, async () => {
    const index = await access<EvaluationIndex>("readwrite", (store, done) => {
      if (!keepLatest) {
        store.delete(historyRange(id));
        store.delete(id);
        store.delete(indexKey(id));
        done({ scores: [], wall: null });
        return;
      }
      readIndex(store, id, (prior) => {
        const next = { scores: [], wall: prior.wall };
        store.put(next, indexKey(id));
        const req = store.get(id);
        req.onsuccess = () => {
          if (typeof req.result !== "string") {
            store.delete(historyRange(id));
            return;
          }
          const latest = store.get([id, req.result]);
          latest.onsuccess = () => {
            if (latest.result) store.put(latest.result, id);
            else store.delete(id);
            store.delete(historyRange(id));
          };
        };
        done(next);
      });
    });
    publishIndex(id, index);
  });
}
