import { parseJD, type Need } from "../profiles";

const key = (s: string) => s.replace(/\s/g, "").toLowerCase();

// User-edited chips own all locally recognised terms. Additional verbatim
// clauses affect fit only when explicitly identified as job responsibilities.
export function mergeRequirements(
  jd: string,
  confirmed: Need[],
  extracted: Need[],
): Need[] {
  const needs: Need[] = [];
  const known = parseJD(jd)
    .flatMap((n) => n.label.split(" 或 "))
    .map(key);
  for (const n of confirmed) {
    if (!needs.some((item) => key(item.label) === key(n.label)))
      needs.push({ ...n });
  }
  for (const n of [...extracted].sort((a,b)=>Number(!!b.duty)-Number(!!a.duty)||b.label.length-a.label.length)) {
    const label = n.label.trim(),
      k = key(label);
    // A generic family word alone can hide the actual task. Refine it only
    // when the original chip is still required and no alternative was removed.
    const terms=known.filter(term=>k.includes(term));
    const index=needs.findIndex(item=>!item.bonus && key(item.label)===terms[0]);
    if(n.duty && !n.bonus && terms.length===1 && index>=0 &&
       /^(分布式|高并发|数据库|缓存|微服务|大模型|模型训练|机器学习|深度学习|性能优化)$/.test(terms[0]) &&
       k.length>=terms[0].length+3 && jd.includes(label) && !label.includes("[隐藏]")){
      needs[index]={label,bonus:false,semantic:true,duty:true};
      continue;
    }
    if (
      k.length < 2 ||
      !jd.includes(label) ||
      label.includes("[隐藏]") ||
      known.some((term) => k.includes(term)) ||
      needs.some(
        (item) => key(item.label).includes(k) || k.includes(key(item.label)),
      )
    )
      continue;
    needs.push({ label, bonus: n.bonus, semantic: true, ...(n.duty ? {duty:true} : {}) });
  }
  return needs;
}
