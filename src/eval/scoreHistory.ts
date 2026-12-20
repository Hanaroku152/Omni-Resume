export type Point = { time: number; score: number; reportId?: string; scope?:string };
export const historyKey = (id:string) => "omni.score." + id;

export function readScores(id:string): Point[] {
  try {
    const data:unknown = JSON.parse(localStorage.getItem(historyKey(id)) ?? "[]");
    return Array.isArray(data) ? data.filter(p=>Number.isFinite(p?.score) && Number.isFinite(new Date(p.time).getTime()) && typeof p.time==="number") : [];
  } catch { return []; }
}

export function writeScores(id:string, scores: Point[]) {
  const key = historyKey(id);
  try {
    if (scores.length) localStorage.setItem(key,JSON.stringify(scores));
    else localStorage.removeItem(key);
    window.dispatchEvent(new CustomEvent("omni-score",{detail:id}));
    return true;
  } catch { return false; }
}

export function geometry(points: Point[], width:number, height:number) {
  const low=points.reduce((n,p)=>Math.min(n,p.score),Infinity);
  const high=points.reduce((n,p)=>Math.max(n,p.score),-Infinity);
  // Keep a tenth of a point from looking like a full-height jump.
  const range=Math.max(10,high-low);
  return points.map(({score},i)=>({
    x:points.length===1 ? width/2 : 5+i*(width-10)/(points.length-1),
    y:height/2+((low+high)/2-score)*(height-10)/range,
  }));
}

export function chronological(points: Point[]) {
  return points.slice().sort((a,b)=>a.time-b.time);
}
