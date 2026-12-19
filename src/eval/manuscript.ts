import { resultMark } from "./editorial";
import { entryEvidence } from "./practice";
import { windowCheck } from "./proofContext";
import { proofIssues, sourceOrder, type Finding } from "./proofIssues";
import { placeholderMatches } from "../placeholders";
import { ambiguousLatency, cachePromise } from "./proofAdvice";
import { asserted, comparisonEvidence } from "./claims";
import { effectPhrase, longPoint } from "./engine";
import { dimensionFor } from "./rubric";
import {
  metrics,
  resolveAnchor,
  type EvidenceMark,
  type Anchor,
  type Box,
} from "./anchors";
import type { Evaluation } from "./engine";
import type { Comment } from "./judge";

export interface Region {
  id: string;
  kind: string;
  text: string;
  page: number;
  x: number;
  y: number;
  w: number;
  h: number;
}
export type Sheet = {
  image: string;
  privateBoxes?: Box[];
  width: number;
  height: number;
  regions: Region[];
};
export type Note = {
  impact?:import("./proofReview").Impact;
  reviewId?:string;
  margin?: "精简" | "拆分" | "去重";
  fill?: string;
  alternatives?: string[];
  details?: { dimension?: string; body: string }[];
  edit?: { original: string; draft?: string; action: string; order: number };
  title: string;
  review?: string;
  targets?: EvidenceMark[];
  severity?: "优先" | "建议" | "参考" | "优化";
  rule?: string;
  dimension?: string;
  dimensions?: string[];
  entry?: number;
  body: string;
  lineId?: string;
  page?: number;
  quote?: string;
  type: "建议" | "核对" | "AI" | "亮点";
};

export function annotate(
  sheets: Sheet[],
  r: Evaluation,
  comments: Comment[],
  findings: {
    lineId?: string;
    page?: number;
    message: string;
    placeholderLines?: number;
    location: string;
  }[],
  entries: Parameters<typeof proofIssues>[0],
  findingsAI: Finding[] = [],
  originals?: Map<string,string>,
  skills = "",
) {
  const lines = sheets.flatMap((s) => s.regions);
  const notes: Note[] = [];
  function attach(n: Note, anchors?: Anchor[]) {
    const refs = anchors?.length
      ? anchors
      : n.lineId
        ? [{ id: n.lineId, exact: n.quote }]
        : [];
    const targets = refs.map((ref) => resolveAnchor(lines, ref));
    if (
      n.rule === "proof" &&
      sheets.length &&
      targets.some((t) => !t.boxes.length)
    )
      return;
    const first = targets.find((t) => t.boxes.length);
    notes.push({
      ...n,
      dimension: n.dimension ?? dimensionFor(n.rule),
      targets,
      lineId: first?.id ?? n.lineId ?? refs[0]?.id,
      page: first?.boxes[0].page ?? n.page,
      severity:
        n.severity ??
        (n.type === "亮点" ? "参考" : n.type === "核对" ? "优先" : "建议"),
      quote:
        n.quote ??
        targets
          .map((t) => t.exact)
          .filter(Boolean)
          .join(" · "),
    });
  }
  const placeholders = findings.filter(
    (item) =>
      item.placeholderLines ||
      /可能含示例日期|请填写|尚未填写/.test(item.message),
  );
  if (placeholders.length) {
    const samples = lines.flatMap((l) =>
      Array.from(placeholderMatches(l.text), (m) => ({
        id: l.id,
        exact: m[0],
        prefix: l.text.slice(0, m.index),
        suffix: l.text.slice(m.index! + m[0].length),
      })),
    );
    const groups = new Map<string,typeof samples>();
    for(const ref of samples){
      const key = /@|123/.test(ref.exact) ? "联系方式" : /^20/.test(ref.exact) ? "日期" : ref.id;
      const group = groups.get(key) ?? [];
      group.push(ref);
      groups.set(key,group);
    }
    for(const [key,refs] of groups) {
      const [title,body] = key==="联系方式" ? ["核对示例联系方式","换成能收到面试通知的电话和邮箱。"] :
        key==="日期" ? ["补全起止年月","把标出的年份和月份换成实际时间。"] :
        ["替换示例内容","请用真实内容替换占位文字，无相关内容时可删去。"];
      attach({title,body,type:"核对",rule:"A2"},refs);
    }
    if (!samples.length)
      attach({
        title: "投递前替换示例信息",
        rule: "A2",
        lineId: placeholders[0].lineId,
        type: "核对",
        body: "请核对示例年份、联系方式和填写提示。",
      });
  }
  for (const item of findings.filter((x) => !placeholders.includes(x)))
    attach(
      {
        title: item.location,
        rule:
          item.page != null || /超出|页面|分页|页尾|图片/.test(item.message)
            ? "L1"
            : "A4",
        body: item.message,
        lineId: item.lineId,
        page: item.page,
        type: "核对",
      },
      item.lineId
        ? [
            { id: item.lineId, frame: true },
            ...(/单独留在页尾/.test(item.message)
              ? [
                  {
                    id: sheets[(item.page ?? 0) + 1]?.regions[0]?.id,
                    frame: true,
                  },
                ]
              : []),
          ]
        : item.page != null && /没有可见内容/.test(item.message)
          ? [{ area: { page: item.page, x: 0.05, y: 0.04, w: 0.9, h: 0.92 } }]
          : [],
    );
  function locate(entry: number | undefined, quote?: string) {
    if (entry == null) return;
    const e = entries[entry];
    if (!e) return;
    if (!quote) return e.id;
    const ids = e.pointIds?.filter((_, i) => e.points[i].includes(quote)) ?? [];
    return ids.length === 1 ? ids[0] : undefined;
  }
  // Keep generic checks for local/partial reviews. Once the same aspect has
  // been read in this entry, do not present its lexical fallback as a second opinion.
  const reviewed = new Set(r.checks.filter(c=>c.entry!=null && /^M[126]$/.test(c.id) &&
    (c.state==="pass" || (c.state==="partial"||c.state==="fail") && c.comments?.length))
    .map(c=>c.entry+"."+c.id));
  const fallbackFor:Record<string,string>={B1:"M6",B2:"M1",B3:"M1",C1:"M2"};
  for (const [checkIndex,c] of r.checks.entries()) {
    if(!c.comments?.length && c.entry!=null && reviewed.has(c.entry+"."+fallbackFor[c.id]))continue;
    if(c.id==="C3" && c.entry!=null && r.checks.some(v=>v.id==="M2" && v.state==="pass" &&
        v.entry===c.entry && !!c.quote && v.comments?.some(m=>m.refs.some(t=> t.point!=null &&
          entries[c.entry!]?.points[t.point]?.includes(c.quote!)))))continue;
    if (
      (c.state !== "fail" && c.state !== "partial") ||
      ["A2", "L1"].includes(c.id)
    )
      continue;
    if (c.comments?.length) {
      for (const [commentIndex,comment] of c.comments.entries()) {
        const refs = comment.refs.map((v) => ({
          id:
            v.id ??
            (v.point != null && c.entry != null
              ? entries[v.source ?? c.entry]?.pointIds?.[v.point]
              : undefined),
          exact: v.exact,
          prefix: v.prefix,
          suffix: v.suffix,
          frame: v.frame,
        }));
        attach(
          {
            title: c.title,
            entry: c.entry,
            rule: c.id,
            reviewId:"m"+checkIndex+"."+commentIndex,
            body: comment.note,
            type: "AI",
            // A low dimension score alone does not establish a factual error.
            severity: "建议",
          },
          refs,
        );
      }
      continue;
    }
    if (c.id === "L2") {
      for (const e of entries)
        e.points.forEach((point, j) => {
          if (!longPoint(e, j)) return;
          const rows = e.pointRows?.[j],
            id = e.pointIds?.[j];
          const subject = point.match(/^([^：:，。；]{2,20})[：:]/)?.[1];
          const split = /[。；][^。；]{6,}/.test(point);
          attach(
            {
              title: rows
                ? "这条描述占了 " + rows + " 行，建议精简"
                : "这条描述较长，请检查换行",
              rule: "L2",
              dimension: "视觉与排版",
              severity: "优化",
              type: "建议",
              lineId: id,
              body:
                (subject ? "「" + subject + "」" : "") +
                (split
                  ? "可以另起一条写验证结果，保留前面的关键做法。"
                  : "优先删去重复背景，保留关键动作和结果。"),
            },
            id ? [{ id }] : [],
          );
        });
      continue;
    }
    // A missing keyword in the scoring rubric alone is insufficient for a correction.
    if (c.id === "B1" && c.entry != null) {
      const e = entries[c.entry];
      if (
        e &&
        (/个人项目|独立开发|个人开源/.test(e.heading ?? "") ||
          e.points.some((p) =>
            /(?:为|给|对).{1,24}(?:增加|接入|加入|补充|改造).{2,}|(?:增加|加入|补充).{0,12}(?:重试|幂等|用例|告警|校验)/.test(
              asserted(p),
            ),
          ))
      )
        continue;
    }
    const fallback = c.id === "A1" ? lines[0] : undefined;
    const id = c.lineId ?? locate(c.entry, c.quote) ?? fallback?.id;
    const focus =
      c.id === "C4"
        ? effectPhrase(c.quote ?? "")
        : c.id === "W1"
          ? c.quote?.match(/显著提升|大幅改善|极大提高|效果良好|赋能业务/)?.[0]
          : c.id === "C2"
            ? c.quote?.match(
                /(?:提升|提高|降低|减少|缩短|下降|增长).{0,10}\d+(?:\.\d+)?\s*[%％]/,
              )?.[0]
            : undefined;
    let refs: Anchor[] = [];
    if (c.id === "W2" && c.entry != null)
      refs =
        entries[c.entry].pointIds?.flatMap((pid, j) =>
          entries[c.entry!].points[j] === c.quote
            ? [{ id: pid, exact: c.quote }]
            : [],
        ) ?? [];
    if (c.id === "L3" && c.page != null) {
      const page = c.page - 1;
      const regions = sheets[page]?.regions;
      if (regions) {
        const y = Math.max(0, ...regions.map((b) => b.y + b.h)) + 0.015;
        if (y < 0.95)
          refs = [{ area: { page, x: 0.05, y, w: 0.9, h: 0.95 - y } }];
      }
    }
    attach(
      {
        title:
          c.id === "C2" && focus
            ? "「" + focus + "」和什么相比？"
            : c.id === "W1" && focus
              ? "「" + focus + "」具体改善了什么？"
              : c.id === "W2"
                ? "同一段经历重复写了这句话"
                : c.id === "C3"
                  ? c.note.includes("测试负载和运行环境") ? "补充压测环境和负载" : c.note.includes("运行环境") ? "这组数据在哪个环境下测得？" : "这组数据对应多大负载？"
                  : ((
                      {
                        B1: "这段经历中你具体做了什么？",
                        B2: "这项工作解决了什么问题？",
                        B3: "关键步骤是怎么实现的？",
                        B4: "遇到异常时怎样恢复？",
                      } as Record<string, string>
                    )[c.id] ?? c.title),
        entry: c.entry,
        severity:
          c.id === "L3" || (c.state === "fail" && c.id.startsWith("A"))
            ? "优先"
            : /^(W|D)/.test(c.id)
              ? "优化"
              : "建议",
        rule: c.id,
        body: c.note,
        lineId: id,
        quote: focus ?? c.quote,
        type: c.id.startsWith("M") ? "AI" : "建议",
      },
      refs,
    );
  }
  for (const c of comments)
    if (c.state !== "unknown")
      attach({
        rule: c.rule ?? "M4",
        title:
          c.state === "pass"
            ? "值得保留的写法"
            : "核对「" + c.quote.slice(0, 16) + "」的表述",
        type: c.state === "pass" ? "亮点" : "AI",
        lineId: locate(c.entry, c.quote),
        quote: c.quote,
        body: c.note,
      });
  for (const [i] of entries.entries()) {
    const delta = (p: string) => comparisonEvidence(p).pair && /(?:由|从)\s*\d|→|->/.test(asserted(p));
    const point = entries[i].points.find(delta);
    if (point) {
      const result = point
        .split(/[。，；]/)
        .find(delta);
      attach({
        title: /命中|召回/.test(result ?? "")
          ? "检索效果有对照"
          : /传输量|流量|加载/.test(result ?? "")
            ? "性能收益有数据支撑"
            : "保留这组前后对照",
        type: "亮点",
        rule: "C1",
        entry:i,
        quote: result ?? point,
        lineId: locate(i, point),
        body: /命中/.test(result ?? "") && comparisonEvidence(point).corpus
          ? "同一题集上的命中数能直接对比，保留题集规模和命中标准。"
          : /传输量/.test(result ?? "") && /冷启动/.test(point) && comparisonEvidence(point).size
            ? "保留冷启动条件和图片数量，读者能看出传输量是在什么场景下降的。"
            : "保留指标名称和前后数值，方便读者判断改进幅度。",
      });
    }
    const e = entries[i];
    const task = entryEvidence(e,r.target?.roles?.[0]).best;
    if(task?.leakage) {
      const quote=e.points[task.index];
      attach({rule:"dataLeakage",entry:i,lineId:e.pointIds?.[task.index]??locate(i,quote),quote,type:"核对",dimension:"成果说服力",
        title:"核对评测数据的独立性",body:"文中提到数据重叠风险。说明怎样隔离训练与评测样本，确认前先限定结论的适用范围。"});
    }
    if (task?.track && !task.leakage && !task.verified && task.trade && !/预计|尚未|计划/.test(task.text)) {
      const quote = e.points[task.index];
      const lineId = e.pointIds?.[task.index] ?? locate(i,quote);
      if(lineId && !notes.some(n=>n.lineId===lineId && n.type!=="亮点"))
        attach({rule:"technicalProof",entry:i,lineId,quote,type:"建议",dimension:"成果说服力",
          title:"说明怎样验证这项改动",body:task.track.question+" "+task.track.trial});
    }
    e.points.forEach((text,j)=>{
      const lineId = e.pointIds?.[j] ?? locate(i,text);
      if (!lineId) return;
      const quote = ambiguousLatency(text);
      if (quote && !r.checks.some(c=>c.entry===i && c.id==="C3" && c.state==="partial" && c.quote===text)) {
        const refs = metrics(text).map(exact=>({id:lineId,exact}));
        attach({
          rule:"timing", entry:i, lineId, quote, type:"建议", severity:"优化", dimension:"成果说服力",
          title:"说明延迟的测量范围",
          body:"这段时间只算服务端处理，还是一直算到客户端收到消息？",
          alternatives:["端到端 "+quote,"服务端处理 "+quote],
        }, refs);
      }
      const claim = cachePromise(text,e.points);
      if (claim) attach({
        rule:"cachePromise", entry:i, lineId, quote:claim, type:"建议", dimension:"成果说服力",
        title:"“最终一致”说得太绝对",
        body:"异步更新只说明了同步方式。若未验证失败后能恢复，建议删去这句承诺。",
      });
    });
  }
  for (const a of r.abilities) {
    if (a.level >= 0.75 || !a.sources.includes("JD 要求")) continue;
    // Unanchored JD gaps already appear in the direction analysis.
    const lineId = locate(a.entry, a.quote);
    if (!lineId || !a.quote) continue;
    attach({
      rule: "coverage",
      title: a.name + " · 岗位要求",
      type: "建议",
      lineId,
      quote: a.quote,
      body:
        a.label === "可迁移实践"
          ? "这段经验与岗位有关。若也在目标场景中做过，补上你亲自处理的任务。"
          : a.label === "正文提及"
          ? "对照岗位要求，检查这段经历是否写清了你负责的环节和验证过程。"
          : "核对这段经历与岗位要求的关系。若确实用过，写明具体任务。",
    });
  }
  proofIssues(entries, findingsAI, attach);
  for(const [entry,e] of entries.entries()){
    const indices=windowCheck(e.points);
    if(!indices || !e.pointIds || notes.some(n=>n.entry===entry &&
      (n.rule==="dataLeakage" || /(?:截止|截至|预测时|曝光前|未来数据|未来记录|特征.{0,20}(?:穿越|泄漏|泄露|验证期)|(?:验证期|未来信息).{0,18}(?:特征|统计))/.test(n.body) &&
        indices.some(index=>e.pointIds?.[index]===n.lineId || n.targets?.some(t=>t.id===e.pointIds?.[index])))))continue;
    const anchors=indices.map(i=>({id:e.pointIds![i],exact:e.points[i]}));
    if(anchors.every(a=>a.id))attach({rule:"featureWindow",entry,type:"建议",impact:"core",dimension:"成果说服力",
      title:"核对特征的统计截止时间",body:"如果统计窗口包含预测时还看不到的记录，离线结果可能偏高。核对每条样本用了哪个时间点之前的数据，再决定是否需要重测。"},anchors);
  }
  // Compare explicit skill claims with experience locally.
  if(skills){
    const evidence = entries.flatMap(e=>e.points.map(asserted)).join(" ");
    const skillLines=lines.filter(line=>line.text && skills.includes(line.text));
    for(const line of skillLines){
      const claim=line.text.match(/(?:精通|深入掌握|熟练掌握)\s*(Redis|MySQL|JavaScript|TypeScript|Java|Go|Python|Kafka|Kubernetes|Docker|React|Vue)\b/i);
      if(!claim || new RegExp("\\b"+claim[1]+"\\b","i").test(evidence)) continue;
      attach({rule:"skillEvidence",dimension:"内容价值",type:"建议",severity:"优化",lineId:line.id,quote:claim[0],
        title:claim[1]+" 的熟练度缺少例子",
        body:"在相关经历中点明用它解决了什么问题，或按实际使用程度调整措辞。"});
    }
  }
  // Surface a concrete engineering decision even without a numeric result.
  for(const [entryIndex,entry] of entries.entries()){
    if(notes.some(n=>n.type==="亮点" && n.rule==="proof" && entry.pointIds?.includes(n.lineId??"")))continue;
    for(const [i,point] of entry.points.entries()){
      const lineId=entry.pointIds?.[i];
      if(!lineId || notes.some(n=>n.lineId===lineId || n.targets?.some(t=>t.id===lineId)))continue;
      const text=asserted(point);
      const proof: [string,string,RegExp] | null = /(?:时间戳|时间相同)/.test(text) && /漏读|漏同步/.test(text) && /变更序号|递增序号/.test(text)
        ? ["分页漏读的原因讲清楚了","时间戳相同解释了为什么会漏读，也让人看懂了改用递增序号的原因。",/[^，。；]*递增[^，。；]*/]
        : /(?:模拟|注入).{0,15}(?:超时|故障|失败)/.test(text) && /(?:验证|确认).{0,25}(?:复用|仅重试|只重试)/.test(text)
          ? ["失败重试有验证","保留模拟故障和重新执行的结果，能看出重试机制如何避免重复工作。",/(?:模拟|注入)[^。；]+/]
          : /(?:引用|答案).{0,18}(?:错位|跳错)/.test(text) && /(?:绑定|关联).{0,16}版本/.test(text)
            ? ["版本设计有具体场景","旧答案跳错页解释了为什么引用要关联版本，保留这层因果。",/[^，。；]*(?:绑定|关联)[^，。；]*版本[^，。；]*/]
            : null;
      if(!proof)continue;
      const [title,body,re]=proof;
      const quote=text.match(re)?.[0];
      if(!quote || !point.includes(quote))continue;
      attach({rule:"decision",entry:entryIndex,dimension:"技术合理性",title,body,lineId,quote,type:"亮点"});
      break;
    }
  }
  // Multiple emphases alone are fine. Flag sustained emphasis across a multi-line point.
  if (originals) for (const entry of entries) entry.pointIds?.forEach((id,i)=>{
    const text = originals.get(id);
    if (!text || (entry.pointRows?.[i] ?? 0)<3 || notes.some(n=>n.lineId===id && /加粗|粗体/.test(n.body))) return;
    const spans = [...text.matchAll(/\*\*([^*\n]+)\*\*/g)];
    const count = spans.reduce((sum,m)=>sum+m[1].length,0);
    if (spans.length<4 || count<entry.points[i].length*0.4) return;
    const exact=spans.slice(1).map(m=>m[1]).find(s=>s.length>=3 && !/\d/.test(s) && text.split(s).length===2);
    if (!exact || !resolveAnchor(lines,{id,exact}).boxes.length) return;
    attach({rule:"emphasis",dimension:"视觉与排版",title:"加粗太多，反而没有重点",type:"建议",severity:"优化",
      body:"这段有 "+spans.length+" 处加粗，重点过多。建议只保留任务名和关键结果的加粗。"},[{id,exact}]);
  });
  for(const [entry,e] of entries.entries()){
    if(e.pointIds?.some(id=>notes.some(n=>n.lineId===id && n.type==="亮点"))) continue;
    for(const [i,p] of e.points.entries()){
      const lineId=e.pointIds?.[i];
      const mark=resultMark(p);
      if(!lineId || !mark || !lines.some(l=>l.id===lineId)) continue;
      if(!resolveAnchor(lines,{id:lineId,exact:mark.quote}).boxes.length) continue;
      if(notes.some(n=>n.lineId===lineId && (n.type==="核对" || n.severity==="优先" || n.rule==="change" ||
        (n.quote && (n.quote.includes(mark.quote)||mark.quote.includes(n.quote)) && !/已有|有前后对照|有对照|条件清楚/.test(n.body))))) continue;
      attach({...mark,lineId,entry,type:"亮点",dimension:"成果说服力",rule:"C1"});
      break;
    }
  }
  // Keep independent issues on different lines separate, even when the text matches.
  const distinct = new Map<string, Note>();
  for (const n of notes) {
    if (n.type === "亮点" && n.rule === "proof" && n.lineId && notes.some(other =>
      other !== n && other.lineId === n.lineId &&
      (other.type === "核对" || (other.type === "亮点" && other.rule !== "proof" &&
        other.quote && n.quote && (other.quote.includes(n.quote) || n.quote.includes(other.quote))))
    )) continue;
    if (
      n.type === "亮点" &&
      n.lineId &&
      notes.some(
        (other) => other.rule === "change" && other.lineId === n.lineId,
      )
    )
      continue;
    if (
      n.rule === "proof" &&
      notes.some(
        (other) =>
          other.rule !== "proof" &&
          other.type !== "亮点" &&
          other.lineId === n.lineId &&
          other.rule === "change" && n.dimension === "前后一致性",
      )
    )
      continue;
    const key = JSON.stringify([
          n.targets?.map((t) => [t.id, t.prefix, t.boxes[0]?.y]),
          n.dimension, n.title, n.body, n.severity, n.quote || "",
        ]);
    const prior = distinct.get(key);
    if (!prior) distinct.set(key, n);
    else {
      for (const t of n.targets ?? []) {
        if (
          !prior.targets?.some(
            (x) =>
              x.id === t.id &&
              x.exact === t.exact &&
              x.boxes[0]?.page === t.boxes[0]?.page,
          )
        )
          prior.targets?.push(t);
      }
    }
  }
  return sourceOrder([...distinct.values()]);
}

/** Only carry a review status forward for a unique surviving text reference.
 * All actual drawing coordinates come from this run. No old text is exported. */
export function recheckNotes(
  previous: Note[],
  current: Note[],
  sheets: Sheet[],
) {
  const lines = sheets.flatMap((s) => s.regions);
  for (const n of current) {
    const candidates = previous.filter(
      (p) => p.rule === n.rule && p.title === n.title && p.type === n.type,
    );
    if (!candidates.length) {
      n.review = "新增";
      continue;
    }
    const refs = n.targets?.filter((t) => t.kind === "text" && t.exact) ?? [];
    if (!refs.length) continue;
    const matches = candidates.filter(
      (p) =>
        p.targets?.length === refs.length &&
        p.targets.every((old, j) => {
          const ref = refs[j];
          if (
            !old.exact ||
            !ref.boxes.length ||
            old.id !== ref.id ||
            old.exact !== ref.exact
          )
            return false;
          return (
            JSON.stringify(resolveAnchor(lines, old).boxes) ===
            JSON.stringify(ref.boxes)
          );
        }),
    );
    n.review = matches.length === 1 ? "原文仍在" : "需重新核对";
  }
}
