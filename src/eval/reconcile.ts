import { issueCode } from "./proofAdvice";
import { contribution, type Decision } from "./engine";

// A verified quote establishes provenance, not whether the criticism fits the rule.
function outsideScope(row: Decision) {
  const criteria: Record<string, RegExp> = {
    M1: /取舍|约束|选型|方案选择|为何|为什么|机制不|实现细节|技术理由|替代方案/,
    M4: /歧义|难以理解|读不|不清晰|主次|冗长|断句|拆分|缩写|指代|措辞|可读性/,
    M6: /本人|个人|负责|职责|分工|边界|承担|使用者|团队/,
    M5: /不相关|关联弱|相关性弱|岗位要求|岗位职责|目标方向|对应职责/,
  };
  const criterion = criteria[row.id];
  if (!criterion) return false;
  const concern = row.note
    .split(/[；;。]/)
    .filter((s) => /缺|未|补|仅|不|需|难|建议|无/.test(s))
    .join("。");
  return (
    /可复现|验证结果|测试结果|验证依据|验收|样本量|业务指标|准确性指标/.test(
      concern,
    ) && !criterion.test(concern)
  );
}

// Never mutate scheduler cache. A repeated criticism must not earn a second deduction.
export function reconcile(
  local: Decision[],
  reviews: Decision[],
  kinds: string[] = [],
): Decision[] {
  const seen = new Set<string>();
  return reviews.map((row) => {
    if (row.state === "unknown" || row.state === "na") return row;
    const related = local.filter((c) => c.entry === row.entry);
    // A submission does not claim deployment, adoption or a measured effect.
    const submission =
      row.entry != null &&
      kinds[row.entry] === "开源贡献" &&
      related.find(
        (c) =>
          c.id === "C1" &&
          c.state === "pass" &&
          c.quote &&
          contribution.test(c.quote),
      );
    if (
      submission &&
      !/合并至|已合并|上线|发布|提升|降低|减少|增长|节省/.test(
        submission.quote!,
      ) &&
      (row.id === "M1" ||
        row.id === "M2" ||
        (row.state !== "pass" &&
          /(?:合并|PR.{0,8}状态|提交记录不足|CI结果|维护者|验收状态)/i.test(
            row.note,
          )))
    ) {
      return {
        ...row,
        state: "na",
        comments: undefined,
        note: "本条描述提交范围，未声称上线或产生效果，不要求补充选型、合并状态或业务指标。",
      };
    }
    if (row.state === "pass") return row;
    if (outsideScope(row))
      return {
        ...row,
        state: "na",
        comments: undefined,
        note: "这条意见只要求补充验证，未指出本维度的问题。验证由成果说服力单独评估。",
      };
    // Scope ownership advice to the quoted action when another task already
    // has verified results. Keep the original references for navigation.
    if (
      row.id === "M6" &&
      row.quote &&
      /本人|个人|责任边界|负责环节/.test(row.note) &&
      /验证|验收|测试结果/.test(row.note) &&
      related.some(
        (c) =>
          c.id === "C1" &&
          c.state === "pass" &&
          c.quote &&
          !c.quote.includes(row.quote!),
      )
    ) {
      const note =
        "这句写了方案，还可以说明你亲自完成了哪一步。比如区分自己设计、实现的部分和直接复用的组件。";
      return {
        ...row,
        note,
        comments: row.comments?.map((c) => ({ ...c, note })),
      };
    }
    const redundant = related.some((c) => {
      if (
        c.id === "C1" &&
        c.quote &&
        contribution.test(c.quote) &&
        row.id === "M2" &&
        /没有交付|未交付|缺少量化|没有指标|没有量化|无交付/.test(row.note)
      )
        return true;
      if (c.state !== "partial" && c.state !== "fail") return false;
      if (row.id === "M3" && !row.visual)
        return (
          (c.id === "D1" && /字号/.test(row.note)) ||
          (c.id === "L3" &&
            c.page != null &&
            (row.page ?? Number(row.title.match(/第\s*(\d+)\s*页/)?.[1])) ===
              c.page &&
            /末页|尾页|空白页|独占.{0,6}页|留白过多|移回前页/.test(row.note) &&
            !/遮挡|重叠|截断|错位|对齐/.test(row.note))
        );
      if (!row.quote || !c.quote?.includes(row.quote)) return false;
      return (
        (c.id === "C4" && row.id === "M2" && /验证|测试|效果/.test(row.note)) ||
        (c.id === "C2" && /基线|对照/.test(row.note)) ||
        (c.id === "C3" && /负载|压测环境/.test(row.note)) ||
        (c.id === "W2" && /重复/.test(row.note))
      );
    });
    const cause = issueCode({ title: row.title, body: row.note });
    // Different excerpts of the same point can describe one missing fact.
    // Keep page observations and distinct entry sources independent.
    const anchor = row.comments?.[0]?.refs[0];
    const key =
      row.entry != null && row.id !== "M3" && cause
        ? JSON.stringify([
            anchor?.source ?? row.entry,
            cause,
            anchor?.point ?? row.quote,
          ])
        : JSON.stringify([
            row.entry,
            row.page,
            row.lineId,
            row.quote,
            row.note.trim(),
          ]);
    if (redundant || seen.has(key))
      return {
        ...row,
        state: "na",
        comments: undefined,
        note: "本条与已有证据冲突或重复，不另计分。",
      };
    seen.add(key);
    return row;
  });
}
