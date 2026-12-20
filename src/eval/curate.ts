import type { Note } from "./manuscript";
import { issueCode } from "./proofAdvice";
import { contradictsBaseline } from "./structure";

const generic =
  /^(?:建议|请|可以)?(?:进一步)?(?:量化成果|补充技术细节|使用STAR法则|突出个人贡献|补充数据|优化表达|精简内容|已有对照数据|保留负载规模|前后对比清楚)[。！]?$/i;
const repeated = new Set([
  "writing.length",
  "writing.bold",
  "metric.conditions",
  "metric.baseline",
  "metric.window",
  "metric.sample",
  "implementation.list",
  "ownership.scope",
]);
function protectedNote(n: Note) {
  return (
    n.type !== "亮点" &&
    (n.type === "核对" ||
      n.severity === "优先" ||
      n.impact === "critical" ||
      (n.impact==null && /数据泄漏|数据泄露/.test(n.title)) ||
      ["case", "wording", "dates", "change", "cachePromise"].includes(
        n.rule ?? "",
      ))
  );
}

// Select existing objects only. Keep the original anchors, edit and review state together.
export function curate(notes: Note[], _roles: string[], pages = 1, originals?:ReadonlyMap<string,string>, funnel?:number[]) {
  const chosen = new Set<Note>();
  const seen = new Set<string>();
  const themes = new Set<string>();
  const occupied = new Set<string>();
  const entries = new Set<number>();
  const budget = 5 + Math.min(4, Math.max(0, pages - 1) * 2);
  const line = (n: Note) => n.lineId || n.targets?.[0]?.id;
  // Legacy reports can lack a summary verdict. Prefer an exact named measurement
  // over an unrelated highlight on the same line. Never merge by number alone.
  const anchors = (n:Note):string[] => n.quote?.match(/(?:[\u4e00-\u9fff]{1,5}(?:率|准确性|耗时|延迟)|P\d{2,3}|[A-Z]{2,})/g) ?? [];
  function displaced(n:Note, peer:Note) {
    if (!n.quote || !peer.quote || n.impact || protectedNote(n) || protectedNote(peer) ||
      !line(n) || line(n)!==line(peer) || n.dimension!==peer.dimension ||
      n.type!=="AI" || peer.type!=="AI") return false;
    const scope = /样本|评测集|统计口径|统计方式/;
    if(!scope.test(n.body) || !scope.test(peer.body)) return false;
    const target = anchors(peer);
    if(!target.length || anchors(n).some(x=>n.body.includes(x))) return false;
    if(target.some(x=>n.body.includes(x))) return true;
    // A numeric reference is usable only when it occurs in a single anchor.
    const value = peer.quote.match(/\d+(?:\.\d+)?%/)?.[0];
    return !!value && n.body.includes(value) && !n.quote.includes(value) &&
      peer.body.includes(value) && !anchors(n).some(x=>target.includes(x));
  }
  const rows = notes.filter(n=>{
    if (n.impact || n.type==="亮点" || n.type==="核对" || n.severity==="优先") return true;
    const source = originals?.get(line(n) ?? "") || n.quote;
    return !source || !contradictsBaseline(n.body,source,n.quote);
  }).map(n => {
    const topic = issueCode(n);
    const id = line(n);
    const rank =
      (n.impact ? (n.impact==="core" ? 15 : n.impact==="minor" ? -4 : 20)
        : 0) +
      (n.edit?.draft ? 4 : n.edit ? 1 : 0) +
      (n.rule === "L2" && n.targets?.some(t=>t.boxes.length) ? 5 : 0) +
      (n.rule==="M4" && n.quote && /拆|前置|先写|合并|删/.test(n.body) ? 3 : 0) -
      (n.edit && !n.edit.draft && /^(?:将|把)[“「"][^”」"]{1,5}[”」"]改为/.test(n.body) ? 4 : 0) +
      (n.quote ? 2 : 0) +
      (id ? 1 : 0) +
      (n.type === "亮点" && (n.rule==="decision" || n.rule==="proof") ? 4 : 0) -
      (n.severity === "参考" || n.severity === "优化" ? 2 : 0);
    return { n, topic, id, rank };
  });
  // Compare the original span, even when one producer has no entry index.
  const compact = (s:string) => s.replace(/[\s，,。；;：:]/g,"");
  let duplicates=0;
  function redundant(a:Note,b:Note) {
    if (!line(a) || line(a)!==line(b) || !a.quote || !b.quote ||
        a.type==="核对" || b.type==="核对" || a.type==="亮点" || b.type==="亮点") return false;
    if(displaced(a,b)) return true;
    // Two reviewers may quote the full sentence and the metric respectively.
    if (a.rule!==b.rule && [a.rule,b.rule].includes("proof") &&
        [a,b].every(n=>/样本|评测集|统计口径|统计方式/.test(n.body))) {
      const shorter = a.quote.length<b.quote.length ? a.quote : b.quote;
      const metric = shorter.match(/[\u4e00-\u9fff]{1,10}(?:率|准确性)(?:达|为)?\s*(\d+(?:\.\d+)?%)/);
      if (metric && a.quote.includes(shorter) && b.quote.includes(shorter) &&
          a.body.includes(metric[1]) && b.body.includes(metric[1])) return true;
    }
    const x=compact(a.quote), y=compact(b.quote);
    if (Math.min(x.length,y.length)<6 || !(x.includes(y)||y.includes(x))) return false;
    // A batch finding may expand a shorter note with a second quotation.
    if (a.dimension && a.dimension === b.dimension && a.rule !== b.rule &&
        (a.rule === "proof" || b.rule === "proof")) {
      const clauses = (s:string) => s.split(/[，,。；;！？]/).map(compact).filter(c=>c.length>=8);
      const shared = new Set(clauses(a.body));
      if (clauses(b.body).some(c => shared.has(c))) return true;
    }
    const one=a.title+a.body, two=b.title+b.body;
    return a.title===b.title || [
      /一致率|一致性.{0,8}(?:效果|准确率)/,
      /各环节|分别证明|各自贡献|共用.{0,5}结果|拆分.{0,6}收益/,
      /(?:测试|评测|压测)(?:环境|条件|口径)/,
      /基线|对照组|对照版本/,
      /成功判定|成功标准|判定标准/,
    ].some(re=>re.test(one)&&re.test(two));
  }
  for(const row of rows) if(rows.some(peer=>displaced(row.n,peer.n))) row.rank-=20;
  rows.sort((a,b)=>Number(b.n.severity==="优先")-Number(a.n.severity==="优先") || b.rank-a.rank);
  function take({ n, topic, id }: (typeof rows)[number]) {
    const key = JSON.stringify([
      n.type,
      id,
      n.entry,
      n.page,
      n.quote,
      n.title,
      n.body,
      n.targets,
      n.edit,
    ]);
    if (seen.has(key) || [...chosen].some(o=>redundant(n,o))) return;
    seen.add(key);
    chosen.add(n);
    if (id) occupied.add(id);
    if (topic && repeated.has(topic)) themes.add(topic);
    if (n.entry != null) entries.add(n.entry);
  }
  for (const row of rows) if (protectedNote(row.n) || row.n.impact==="core") take(row);
  const room = Math.max(0, budget - chosen.size);
  for (const positive of [false, true]) {
    const represented = new Set<number>();
    const counts=new Map<number,number>();
    const pending = rows.filter(
      ({ n }) =>
        (n.type === "亮点") === positive &&
        !chosen.has(n) && !protectedNote(n) &&
        (n.edit || !generic.test(n.body.replace(/\s/g, ""))),
    );
    const weight = ({ n, rank }: (typeof rows)[number]) =>
      rank - (!positive && n.dimension && n.impact!=="core" ? 4*[...chosen].filter(o=>o.dimension===n.dimension).length : 0) - (!positive && n.entry != null && entries.has(n.entry) ? 3 : 0);
    let left = positive ? 2 : room;
    while (pending.length && left) {
      pending.sort((a, b) => weight(b) - weight(a));
      const row = pending.shift()!;
      const { n, id, topic } = row;
      if ([...chosen].some(o=>redundant(n,o))) { duplicates++; continue; }
      if (id && occupied.has(id)) {
        const peers = [...chosen].filter((o) => line(o) === id);
        if (
          (positive && (n.rule !== "C1" || peers.some(o=>
            o.type==="核对" || o.severity==="优先" || o.type==="亮点" || !o.quote ||
            !n.quote || o.quote.includes(n.quote) || n.quote.includes(o.quote) ||
            o.targets?.some(t=>t.kind==="block") || n.targets?.some(t=>t.kind==="block")
          ))) ||
          peers.length >= 2 ||
          !n.quote ||
          peers.some(
            (o) =>
              !o.quote ||
              (o.quote===n.quote && (o.title === n.title || (topic && issueCode(o) === topic))),
          )
        )
          continue;
      }
      if (positive && n.entry != null && represented.has(n.entry)) continue;
      const same=[...chosen].find(o=>o.type===n.type && o.body===n.body && o.title===n.title &&
        !n.edit && !o.edit && !n.alternatives && !o.alternatives && !n.details && !o.details);
      if(same && n.targets?.length && same.targets?.length && !positive && !protectedNote(same)){
        const merged={...same,targets:[...same.targets,...n.targets]};
        if(same.entry!==n.entry)delete merged.entry;
        delete merged.quote;
        chosen.delete(same);
        chosen.add(merged);
        if(id)occupied.add(id);
        continue;
      }
      if(same && !n.targets?.length && !same.targets?.length)continue;
      if (!positive && !(id && occupied.has(id)) && topic && themes.has(topic) && n.impact!=="core" && !n.edit?.draft) continue;
      // Reserve attention for other experiences. Critical findings are already
      // in chosen, and independent high-impact or actionable edits may still pass.
      if(!positive && n.entry!=null){
        const count=counts.get(n.entry)??0;
        if(count>=2 && !n.edit?.draft && n.impact!=="core")continue;
        counts.set(n.entry,count+1);
      }
      take(row);
      if (n.entry != null) represented.add(n.entry);
      left--;
    }
  }
  // OCR and offline replay can only anchor a whole paragraph. Keep one card
  // when the line gives a useful workload but a separate change lacks a baseline.
  funnel?.push(notes.length,rows.length,duplicates,chosen.size);
  return [...chosen].map(n=>{
    if (n.rule !== "C2" || !n.quote || !n.lineId || n.type==="核对" || n.severity==="优先") return n;
    const mark=notes.find(p=>p.rule==="C1" && p.type==="亮点" && p.lineId===n.lineId &&
      p.title==="保留负载规模" && !chosen.has(p) && p.quote && p.quote.length<=32 &&
      !p.quote.includes(n.quote!) && !n.quote!.includes(p.quote) && !n.body.includes(p.quote));
    return mark ? {...n, body:"保留「"+mark.quote+"」这组规模数据。"+n.body} : n;
  });
}
