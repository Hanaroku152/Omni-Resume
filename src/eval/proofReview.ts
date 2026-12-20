import type { Evaluation } from "./engine";
import type { Finding } from "./proofIssues";
import { mask, type Packet } from "./judge";

// Decisions apply only to this summary, never to cached single-entry assessments.
export type Impact = "critical" | "core" | "minor";
export type Verdict = Impact | "omit";
type Candidate = {
  id: string;
  refs: string[];
  title: string;
  body: string;
  keep?: boolean;
  quotes?: string[];
};
export type Verdicts = Record<string, Verdict>;

export const pointGuide =
  "核查同一任务的所有句子，不能向另一实验借条件。写了条件就不要再问；没写不等于没做。区分简历必改与面试可聊，只依据当前原文判断，不引入其他业务、假想事故或尚未采用的方案；若只关乎面试追问则略过。若提及先扩充后划分、滚动窗口、全量统计或未来特征，核对数据可用时间和样本独立性，不确定时说明风险，不直接断定发生泄漏。明确发生效果退化时不要同时赞扬该项变好。每项finding增加impact，critical仅限可证实的事实矛盾或错误，core为影响岗位判断的缺口，minor为措辞。亮点优先个人决策、异常复现、有效验证，不能单凭数字表扬。";

export const reviewGuide =
  'pointReviews是待复核的初审意见，keep为亮点。按主方向、投递阶段、JD和同一任务全文判定，跨任务不可借证。另返回review数组，每条用[id,判断]。core值得优先修改或保留，minor次要，critical仅限有直接原文证据的严重错误。已在同一任务写清则[id,"answered","0.1"]指出依据。若依据与被评要点编号相同，第四项必须逐字摘录能独立回答问题的具体片段，不得照抄整个要点或被质疑的说法。逐条比较quotes所指的指标与正文。两条建议针对同一对象与同一改法时，即便引文不同或没重复数值，也仅保留引文最贴切的一条，给它明确等级，另一条用[id,"duplicate",保留的id]。数值相同的不同指标分别判断。单点性能无需基线，其他指标的增益不构成此项改善主张。优先保留影响主要交付理解的建议，兼顾阅读障碍与事实风险。空泛或仅面试才需展开用[id,"irrelevant"]。不要删有实际后果的异常路径或把未说明说成没做。不要把已点评过的再写入findings。新findings标impact。改写可将原意重组为简洁自然的句子，优先去掉冗余铺垫，严格保持角色、限定、专名、条件、数字及对应关系。示例“在库存模块中，我负责对失效键进行校验”可压缩为“我负责库存模块的失效键校验”。缺证据时不输出draft，尤其不得擅加实现机制、项目属性、已修复状态或把复测计划当作已做。检查预测时特征能否取得，不必追问常规方案为何如此、受益方或交付对象。标题直指问题，不用“最小改法”一类引导语。改写关联某条初审时edit增加reviewId。';

export function reviewQueue(
  checks: Evaluation["checks"],
  findings: Finding[],
): Candidate[] {
  const rows: Candidate[] = findings.map((f, i) => ({
    id: "f" + i,
    refs: f.refs.map((r) => r.entry + "." + r.point),
    quotes: f.refs.flatMap((r) => (r.quote ? [mask(r.quote)] : [])),
    title: mask(f.title),
    body: mask(f.body),
    ...(f.highlight ? { keep: true } : {}),
  }));
  for (const [i, c] of checks.entries()) {
    if (
      !/^M[1246]$/.test(c.id) ||
      (c.state !== "partial" && c.state !== "fail") ||
      c.entry == null
    )
      continue;
    for (const [j, m] of (c.comments ?? []).entries()) {
      const refs = m.refs.flatMap((r) =>
        r.point == null ? [] : [(r.source ?? c.entry) + "." + r.point],
      );
      if (refs.length)
        rows.push({
          id: "m" + i + "." + j,
          refs,
          quotes: m.refs.flatMap(r=>r.exact ? [mask(r.exact)] : []),
          title: mask(c.title),
          body: mask(m.note).slice(0, 160),
        });
    }
  }
  return rows.slice(0, 32);
}
export function readVerdicts(
  raw: unknown,
  queue: Candidate[],
  packet: Packet,
): Verdicts {
  const decisions: Verdicts = {};
  if (!Array.isArray(raw)) return decisions;
  const active = new Map(queue.map((q) => [q.id, q]));
  for (const v of raw.slice(0, queue.length)) {
    if (!Array.isArray(v)) continue;
    const [id, choice, why] = v;
    const q = active.get(id);
    if (!q || decisions[id]) continue;
    if (
      choice === "core" ||
      choice === "minor" ||
      (choice === "critical" && !q.keep)
    )
      decisions[id] = choice;
    if (q.refs.length !== 1) continue;
    if (choice === "irrelevant") decisions[id] = "omit";
    if (
      choice === "answered" &&
      typeof why === "string" &&
      /^\d+\.\d+$/.test(why)
    ) {
      const [entry, point] = why.split(".").map(Number);
      const source = packet.entries[entry]?.points[point]?.trim();
      if (!source || !q.refs[0].startsWith(entry + ".")) continue;
      // Repeating the challenged location alone is not corroboration.
      if (entry + "." + point === q.refs[0]) {
        const evidence = typeof v[3] === "string" ? v[3].trim() : "";
        if (
          evidence.length < 4 ||
          evidence.includes("[隐藏]") ||
          !source.includes(evidence) ||
          source.replace(evidence, "").replace(/[\s，。、；：,.!;:]/g, "")
            .length < 4 ||
          q.quotes?.some((quote) => quote.includes(evidence))
        )
          continue;
      }
      decisions[id] = "omit";
    }
  }
  // Never suppress both sides of a duplicate or discard an independent location.
  for (const v of raw.slice(0, queue.length)) {
    if (!Array.isArray(v)) continue;
    const [id, choice, why] = v;
    const a = active.get(id),
      b = active.get(why);
    if (
      choice === "duplicate" &&
      a &&
      b &&
      id !== why &&
      !decisions[id] &&
      decisions[why] &&
      decisions[why] !== "omit" &&
      a.keep === b.keep &&
      a.refs.length === 1 &&
      b.refs.includes(a.refs[0])
    )
      decisions[id] = "omit";
  }
  return decisions;
}
