import { originalQuote } from "./anchors";
import {pointGuide} from "./proofReview";
import { projectExample, projectGuide, projectReview } from "./projectReview";
import { entryEvidence } from "./practice";
import { groups, reviewer } from "./skills";
import { validateGroup, type evidence } from "./deep";
import { prioritizeFindings, verifiedFindings, type Finding } from "./proofIssues";
import { pointRole } from "./structure";
import type { Decision } from "./engine";

type Data = ReturnType<typeof evidence>;
type Entry = Data["text"]["entries"][number];
// Only point indices derived from the already masked packet leave the browser.
// These are leads for verification, never an extra source of points.
export function evidenceIndex(e: Entry) {
  const evidence = entryEvidence(e);
  const verified = new Set(evidence.verified.map((t) => t.index));
  const risky = new Set(
    evidence.tasks.filter((t) => t.leakage).map((t) => t.index),
  );
  return {
    ...(verified.size
      ? { tested: [...verified].filter((i) => !risky.has(i)) }
      : {}),
    ...(risky.size ? { possibleLeakage: [...risky] } : {}),
  };
}
export const indexGuide =
  "tested 是本段可能有验证依据的要点下标，possibleLeakage 提示训练与评测可能混用。均须核实原句、主体、样本范围和时态，空数组不代表缺失，不能跨任务挪用结果。";
const dimensions = [0, 1, 3, 5];
function example(project:boolean, compact:boolean, work:boolean, scoring:boolean) {
  const row = {
    state:"pass", point:0, quote:"连续原文", note:"具体判断",
    ...(!compact && {assessment:"说明贡献与边界"}),
  };
  return JSON.stringify({reviews:[{
    entry:0, M1:row, M2:row, M4:{...row,writing:[4,4,4,4,4],editNow:false}, M6:{...row,responsibility:2,...(work && {designDepth:8,workEvidence:{fit:18,scope:6,delivery:7,measured:false,live:false,point:0,quote:"交付原文"}})},
    ...(project && {project:projectExample}),
    ...(!scoring && {checked:[0],findings:[]}),
  }]});
}
const instructions = (work:boolean, scoring:boolean) =>
  reviewer + (scoring ? "" : pointGuide) +
  "M4 通读全段，只对独立问题扣分，editNow 表示仅重排改写当天可修复。M6 responsibility 整数0无本人动作、1参与、2负责模块、3主导交付，引用本人动作。" +
  (work ? "工作实践结合workContext辨认岗位约束，按整段证据评职责、技术、匹配和范围，勿因切换交付引文改变整段判断，不按公司、头衔、技术数量加分。responsibility 2为负责具体模块，3需明确主导决策并推动交付，单独实现不推定主导。designDepth整数0至15，常规实现6，约束下设计机制9，解释边界与取舍12，有深入对照15，缺结果不重复扣技术。workEvidence中fit整数0无关、1至12可迁移、13至17局部直接、18至21核心实践、22至25多项核心且深入。scope整数0至10，单模块5，跨系统7，多方采用9以上。逐项比较本人动作、实际交付及验证条件，先选验证最充分的已交付任务，同档优先职责明确、原文靠前者。delivery整数：0未实施、5实现、8联调、10验收或上线、12真实使用且有观测、15有可信对照并证实目标效果。流量或结果变化不能单独证明改进。point、quote摘该项结果，无结果摘动作。measured、live布尔值，仅据该项实测、生产使用，不拼接。M6.note简述取证理由。无本人动作各项为零。" : "") +
  indexGuide +
  dimensions.map((i) => groups[i].id + " " + groups[i].task).join("\n") +
  '逐段独立评判，一个缺口只扣一项。按实际任务选择验证，Agent看失败恢复与独立任务集，后端看并发一致性，前端看真机交互，Infra看负载与资源，推荐区分离线线上，测试看断言复现，算法看隔离泛化。整体指标不强求组件消融。禁止跨任务、跨主体借用证据。每段返回一次，entry、point从0起。四项state限pass、partial、fail、na；quote逐字引用该行唯一短句。note写具体判断与改法，120字内。示例勿照抄。';
const comments = 'assessment 简述贡献，不复述 note。findings 每条用 impact 标明 critical(事实风险)、core(影响主岗位判断)、minor(可选润色)。仅给影响理解且四项尚未提及的问题，同一指标只提一次，同句两组数据分开核对；绝对值未宣称优化时不追问旧基线。普通建议按影响选至多两条，明确的事实矛盾另列，已说明的内容不重复追问。按对招聘者的影响选择表达、取舍、职责或验证问题，写明影响和最小修正。比如离线指标不能证明线上收益，建议保留离线结果并删去未经验证的线上归因，格式 {"dimension":"语言表达","title":"具体问题","body":"影响与最小改法","refs":[{"point":0,"quote":"连续唯一原文"}]}。维度可选语言表达、叙事逻辑、技术合理性、成果说服力、前后一致性、内容价值。矛盾引用双方。可另给一个同格式的 highlight 说明值得保留的具体做法。';
export function batchInstructions(project:boolean, compact=false, work=true, scoring=false) {
  return instructions(work,scoring) + (project ? projectGuide : "") +
    (scoring ? "项目或开源贡献必须显式返回 project，缺本人实施依据才填 null。只输出评分维度及其引用，assessment 简述个人贡献。原稿批注由独立任务负责，不输出 checked、findings 或 highlight。按同一证据锚点评估，岗位匹配分只影响 fit，不能重复奖惩技术难度和验证。" : "checked列全部核查过的正文下标。" + (compact ? "精简补审。仅按下方结构输出，每项 note 限一句，省略扩展字段。仍须核查所有正文，findings 无额外问题填 []，有问题仅给一条含 dimension、title、body、refs 的批注。"
      : comments)) +
    "\n仅输出 JSON "+example(project,compact,work,scoring);
}
export const coreBatchPrompt = batchInstructions(false);
export const batchPrompt = batchInstructions(true);

export function batches(entries: Entry[]) {
  const result: number[][] = [];
  let size = 0;
  entries.forEach((e, i) => {
    const cost = e.points.join("").length + e.points.length * 55;
    if (!result.length || result.at(-1)!.length >= 3 || size + cost > 1650) {
      result.push([]);
      size = 0;
    }
    result.at(-1)!.push(i);
    size += cost;
  });
  // Avoid dragging small project reviews into a slower mixed reasoning call.
  // Preserve input order, batch count and both size limits.
  const project=(i:number)=>["项目","开源贡献"].includes(entries[i].kind);
  for(let i=result.length-1;i>0;i--){
    const prev=result[i-1], next=result[i];
    if(!next.every(project) || prev.every(project)) continue;
    let start=prev.length;
    while(start && project(prev[start-1])) start--;
    const merged=[...prev.slice(start),...next];
    if(merged.length<=3 && merged.reduce((n,j)=>n+entries[j].points.join("").length+entries[j].points.length*55,0)<=1650)
      next.unshift(...prev.splice(start));
  }
  return result;
}

// Validate each item in its own coordinate system. Neither a neighbouring
// entry nor a cached position may supply a missing citation.
export function readItem(data: Data, entry: Entry, raw: any, scoring=false) {
  const text = { ...data.text, entries: [{ ...entry, entry: 0 }] };
  const checks: string[] = [];
  if (!raw) checks.push("entry:missing");
  const rows = dimensions.map((i) => {
    const r = raw?.[groups[i].id];
    const id = groups[i].id;
    let point = r?.point;
    if (typeof point === "string" && /^(0|[1-9][0-9]{0,3})$/.test(point)) point = Number(point);
    // Recover a missing index only within this entry. Explicit conflicting indices fail closed.
    if (point == null && typeof r?.quote === "string" && r.quote.length <= 1500 && r.quote.trim().length >= 4 && !r.quote.includes("[隐藏]")) {
      const hits = entry.points.flatMap((line,j)=>line.replace(/[\s\u200b\u00ad]/gu,"").includes(r.quote.replace(/[\s\u200b\u00ad]/gu,"")) ? [j] : []);
      if (hits.length===1) point=hits[0];
    }
    const refs = [{ point, quote: r?.quote }];
    const row = validateGroup(
      i,
      { ...data, text },
      [],
      Number.isInteger(point)
        ? [
            {
              index: 0,
              state: r.state,
              assessment: r.assessment,
              writing: r.writing,
              comments: [{ note: r.note, refs }],
            },
          ]
        : [],
    )[0];
    if (raw && row.state === "unknown") {
      const reason = !r ? "missing" :
        !Number.isInteger(point) || !entry.points[point] ? "point" :
        !["pass","partial","fail","na"].includes(r.state) ? "state" :
        typeof r.quote !== "string" || r.quote.length>1500 || r.quote.trim().length<2 || r.quote.includes("[隐藏]") || !originalQuote(entry.points[point],r.quote) ? "quote" : "note";
      checks.push(id+":"+reason);
    } else if (row.state !== "unknown" && point !== r?.point) checks.push(id+":recovered");
    return row;
  });
  const expression=rows.find(row=>row.id==="M4");
  if(expression?.writing && typeof raw?.M4?.editNow==="boolean") expression.editNow=raw.M4.editNow;
  const owner=rows.find(row=>row.id==="M6");
  const level=raw?.M6?.responsibility;
  if(owner?.comments?.some(c=>c.refs.some(ref=>ref.exact && ref.point!=null)) &&
     Number.isInteger(level) && level>=0 && level<=3 && (owner.state==="pass" || owner.state==="partial"))
  {
    owner.responsibility=level;
    const depth=raw.M6.designDepth;
    if (entry.kind==="工作实践" && Number.isInteger(depth) && depth>=0 && depth<=15)
      owner.designDepth=depth;
    const w=raw.M6.workEvidence;
    const within=(v:number,max:number)=>Number.isInteger(v) && v>=0 && v<=max;
    if(owner.designDepth!=null && w && within(w.fit,25) && within(w.scope,10) && within(w.delivery,15) &&
       typeof w.measured==="boolean" && typeof w.live==="boolean" && within(w.point,entry.points.length-1) &&
       typeof w.quote==="string" && w.quote.trim().length>=4 && w.quote.length<=150 && !w.quote.includes("[隐藏]") &&
       ((!w.live && !w.measured) || w.delivery>0) &&
       originalQuote(entry.points[w.point],w.quote) && (level>0 || !(w.fit||w.scope||w.delivery||depth||w.measured||w.live)))
      owner.workEvidence={fit:w.fit,scope:w.scope,delivery:w.delivery,live:w.live,measured:w.measured,point:w.point,quote:w.quote};
    else if(entry.kind==="工作实践") checks.push("M6:workEvidence");
  }
  if (entry.kind === "项目" || entry.kind === "开源贡献") {
    const project = projectReview(raw?.project, entry.points, reason=>checks.push("entry:"+reason));
    if (scoring && project && project.overall == null) checks.push("entry:overall");
    else if (project) rows[0].project = project;
  }
  if (scoring) return {rows,findings:[] as Finding[],complete:!checks.includes("M6:workEvidence"),checks,counts:{proposed:0,rejected:0,limited:0}};
  const body = entry.points.flatMap((p, i) =>
    p.trim() && (entry.roles?.[i] ?? pointRole(p)) === "正文" ? [i] : [],
  );
  const parse = (items: any[]) =>
    verifiedFindings(
      items.map((f) => ({
        ...f,
        refs: Array.isArray(f?.refs)
          ? f.refs.map((r: any) => ({ ...r, entry: 0 }))
          : [],
      })),
      text,
    );
  const issues = Array.isArray(raw?.findings) ? raw.findings : [];
  const checkedIssues = parse(issues.slice(0, 6));
  const findings = prioritizeFindings(checkedIssues);
  const selected = findings.length;
  const complete =
    !checks.includes("M6:workEvidence") &&
    Array.isArray(raw?.checked) &&
    body.every((i) => raw.checked.includes(i)) &&
    Array.isArray(raw?.findings) &&
    checkedIssues.length === issues.length;
  const [positive] = parse([raw?.highlight]);
  if (positive?.refs.length === 1 && body.includes(positive.refs[0].point))
    findings.push({ ...positive, highlight: true });
  if (raw && !complete) {
    if (!Array.isArray(raw.checked) || !body.every(i=>raw.checked.includes(i))) checks.push("entry:checked");
    if (!Array.isArray(raw.findings) || checkedIssues.length!==issues.length) checks.push("entry:findings");
  }
  return { rows, findings, complete, checks, counts: {
    proposed: issues.length,
    rejected: Math.min(6,issues.length)-checkedIssues.length,
    limited: Math.max(0,issues.length-6)+(checkedIssues.length-selected),
  } };
}

export function atPosition(
  item: { rows: Decision[]; findings?: Finding[] },
  entry: number,
) {
  return {
    rows: item.rows.map((r) => ({
      ...r,
      entry,
      comments: r.comments?.map((c) => ({
        ...c,
        refs: c.refs.map((ref) => ({ ...ref, source: entry })),
      })),
    })),
    findings: (item.findings ?? []).map((f) => ({
      ...f,
      refs: f.refs.map((ref) => ({ ...ref, entry })),
    })),
  };
}
