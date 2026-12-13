// 设计参考实现。输入已按声明、条目归并的规则值，范围 0..1；null 表示已验证的 NA。
// 缺失键或 "unknown" 保留在覆盖率分母中。页面不稳定等情况由上游显式标记。
export function score(r, hasJD=false) {
  const group = (pairs) => {
    let total=0, known=0, sum=0;
    for(const [id,w] of pairs){
      const v=r[id];
      if(v===null) continue;
      total+=w;
      if(v===undefined || v==="unknown") continue;
      if(!Number.isFinite(v)||v<0||v>1) throw Error("Invalid rule: "+id);
      known+=w; sum+=v*w;
    }
    return {value:known ? 100*sum/known : null, coverage:total?known/total:null};
  };
  const spec={A:[4,15],B:[5,35],C:[4,35],D:[3,15]};
  const dimensions={}, weights=[];
  for(const [key,[n,w]] of Object.entries(spec)){
    const g=group(Array.from({length:n},(_,i)=>[key+"0"+(i+1),1]));
    dimensions[key]=g; weights.push([g,w]);
  }
  const active=weights.filter(([g])=>g.coverage!==null);
  const denom=active.reduce((s,[,w])=>s+w,0);
  const coverage=denom?active.reduce((s,[g,w])=>s+g.coverage*w,0)/denom:0;
  const ready=coverage>=.9 && weights.every(([g])=>g.coverage!==null&&g.coverage>=.75)
    && [r.A01,r.A02,r.C01,r.D01].every(Number.isFinite);
  const raw=ready?weights.reduce((s,[g,w])=>s+g.value*w/100,0):null;
  const capped=ready&&dimensions.C.value<40&&dimensions.C.coverage===1;
  const quality=raw===null?null:Math.round(Math.min(raw,capped?65:100));
  let match=null,matchCoverage=null;
  if(hasJD){
    const m=group([["E01",60],["E02",40]]);
    matchCoverage=m.coverage;
    if(m.coverage===1 && m.value!==null){
      const bonus=Number.isFinite(r.E03)?5*group([["E03",1]]).value/100:0;
      match=Math.round(Math.min(Number.isFinite(r.E01)&&r.E01<.4?65:100,m.value+bonus));
    }
  }
  const blocks=["A01","A02","D01","D04"].filter(k=>r[k]===0);
  const pending=["A01","A02","D01","D02","D03","D04"].filter(k=>!Number.isFinite(r[k]));
  const warnings=["A02","A03","A04","D01","D02","D03","D04"].filter(k=>Number.isFinite(r[k])&&r[k]<1&&!blocks.includes(k));
  return {quality,raw,capped,dimensions,coverage,match,matchCoverage,blocks,pending,warnings};
}
