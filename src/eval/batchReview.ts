import {pointGuide} from "./proofReview";
import { projectGuide, projectReview } from "./projectReview";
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
export const coreBatchPrompt =
  reviewer + pointGuide +
  indexGuide +
  dimensions.map((i) => groups[i].id + " " + groups[i].task).join("\n") +
  '逐段独立审阅。每一处缺口只由最贴切的一项评价，其他维度不能因为同一缺口降级。按实际任务选择验证依据，Agent 看工具失败恢复和独立任务集；后端看并发和一致性；前端看真实设备、交互与渲染；AI Infra 看固定负载、资源和吞吐延迟取舍；搜广推区分离线指标与线上效果；测试看缺陷复现和有效断言；LLM 算法看训练数据隔离、消融与泛化。不得机械要求全部条件。区分已实现、已交付与增益归因。若原文仅陈述整体性能，不要求每个组件单独消融。指标名称已清楚时不假定作者混淆。优先找真实矛盾、结果被长段掩盖或关键口径缺失，给出能直接执行的改法。先核对同一任务中的主体、实际动作、方案、交付状态、验证条件与结果，再分别判定四个维度。计划、他人成果、未经验证的技术名词不能证明本人交付；不要用另一段的数字补证。每个 entry 返回一次，编号从0开始。仅输出 JSON {"reviews":[{"entry":0,"M1":{"state":"pass","point":0,"quote":"原文短引","note":"具体判断","assessment":"说明你实际解决的问题和能力边界"},"M2":{},"M4":{"state":"按最低项判定","point":0,"quote":"原文短引","note":"重点与改法","assessment":"一句评价","writing":["依次填五个整数"]},"M6":{},"checked":[0],"findings":[]}]}。四个 M 字段均按 M1 格式完整填写，state 只能是 pass、partial、fail、na。point 是本段 points 下标，quote 必须是该行连续唯一原文，保留标点空格。note 简洁，关键判断可至120字，assessment 用一句话说明理由，第二人称，不给分。checked 列出已核查的全部正文下标。findings 仅给影响理解且四项尚未提及的问题，普通建议按影响选至多两条，明确的事实矛盾另列，已说明的内容不重复追问。优先指出原文结论与实验证据的差距，明确为什么影响判断和最小修正。比如离线指标不能证明线上收益，建议保留离线结果并删去未经验证的线上归因，格式 {"dimension":"语言表达","title":"具体问题","body":"影响与最小改法","refs":[{"point":0,"quote":"连续唯一原文"}]}。维度可选语言表达、叙事逻辑、技术合理性、成果说服力、前后一致性、内容价值。矛盾引用双方。可另给一个同格式的 highlight 说明值得保留的具体做法。';
export const batchPrompt = coreBatchPrompt + projectGuide;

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
  return result;
}

// Validate each item in its own coordinate system. Neither a neighbouring
// entry nor a cached position may supply a missing citation.
export function readItem(data: Data, entry: Entry, raw: any) {
  const text = { ...data.text, entries: [{ ...entry, entry: 0 }] };
  const rows = dimensions.map((i) => {
    const r = raw?.[groups[i].id];
    const refs = [{ point: r?.point, quote: r?.quote }];
    return validateGroup(
      i,
      { ...data, text },
      [],
      Number.isInteger(r?.point)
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
  });
  if (entry.kind === "项目" || entry.kind === "开源贡献") {
    const project = projectReview(raw?.project, entry.points);
    if (project) rows[0].project = project;
  }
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
    Array.isArray(raw?.checked) &&
    body.every((i) => raw.checked.includes(i)) &&
    Array.isArray(raw?.findings) &&
    checkedIssues.length === issues.length;
  const [positive] = parse([raw?.highlight]);
  if (positive?.refs.length === 1 && body.includes(positive.refs[0].point))
    findings.push({ ...positive, highlight: true });
  return { rows, findings, complete, counts: {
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
