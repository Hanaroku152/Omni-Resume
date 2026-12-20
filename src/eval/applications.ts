import type { Evaluation, Facts } from "./engine";
import { trackFor, type EntryEvidence } from "./practice";
import type { careerPlan } from "./career";

// Never derive a job recommendation from the order of the checkboxes alone.
export const jobs: Record<string, string[]> = {
  后端开发: ["业务后端", "分布式服务", "基础架构"],
  "Agent 开发": ["Agent 工程", "AI 应用", "Agent 平台"],
  前端开发: ["业务前端", "交互开发", "前端基础设施"],
  "AI Infra": ["推理优化", "训练系统", "AI 平台"],
  推荐算法: ["召回排序", "推荐系统", "搜索算法", "广告算法"],
  测试开发: ["质量工程", "测试平台", "性能测试"],
  大模型算法: ["后训练", "模型评测", "应用算法"],
};
export type ApplicationOption = {
  role: string;
  entry: number;
  point: number;
  skill: string;
  transfer: boolean;
  adjacent: boolean;
  fields: string[];
};
export type Pitch = Pick<
  ApplicationOption,
  "role" | "entry" | "point" | "skill" | "transfer" | "adjacent"
> & {
  angle?: string;
  field?: string;
};
export function applicationOptions(
  r: {
    target: Pick<Evaluation["target"],"roles">;
    abilities: Pick<Evaluation["abilities"][number],
      "name" | "sources" | "language" | "entry" | "point" | "level" | "quote" | "rank">[];
  },
  facts: Pick<Facts,"entries">,
  evidence: EntryEvidence[],
) {
  const options: ApplicationOption[] = [];
  const selected = r.target.roles;
  if (!selected.length) return options;
  for (const role of selected) {
    const items = r.abilities.filter(
      (a) =>
        a.sources.includes(role) &&
        !a.language &&
        a.entry != null &&
        a.point != null &&
        a.level >= 0.5 &&
        a.quote &&
        facts.entries[a.entry]?.points[a.point]?.includes(a.quote),
    );
    const specific = (a: (typeof items)[number]) =>
      !selected.some(
        (other) =>
          other !== role &&
          r.abilities.some(
            (b) =>
              b.name === a.name &&
              b.entry === a.entry &&
              b.sources.includes(other) &&
              b.level >= 0.75,
          ),
      );
    const ranked = items
      .map((a) => ({
        a,
        direct:
          a.level >= 0.75 &&
          (specific(a) ||
            items.some(
              (b) => b.entry === a.entry && b.level >= 0.75 && specific(b),
            )),
      }))
      .sort(
        (x, y) =>
          Number(y.direct) - Number(x.direct) ||
          Number(specific(y.a)) - Number(specific(x.a)) ||
          y.a.level - x.a.level ||
          (y.a.rank ?? 0) - (x.a.rank ?? 0),
      );
    // The planner bounds candidates after comparing distinct entries.
    const used = new Set<string>();
    for (const { a, direct } of ranked) {
      const key = a.entry + "/" + a.point;
      if (used.has(key)) continue;
      used.add(key);
      options.push({
        role,
        entry: a.entry!,
        point: a.point!,
        skill: a.name,
        transfer: !direct,
        adjacent: false,
        fields: Object.hasOwn(jobs, role) ? jobs[role] : [],
      });
    }
  }
  // An unselected track needs independent evidence of both implementation and
  // validation. It is only offered to the model, never scored or auto-selected.
  const neighbors = evidence
    .flatMap((e, entry) =>
      e.tasks.flatMap((t) => {
        if (
          !t.track ||
          !t.verified ||
          !t.mechanism ||
          t.leakage ||
          t.depth < 10
        )
          return [];
        const role = Object.keys(jobs).find(
          (name) => trackFor(name) === t.track,
        );
        if (!role || selected.some((name) => trackFor(name) === t.track))
          return [];
        const point = facts.entries[entry].points.findIndex((p) =>
          p.includes(t.text),
        );
        if (point < 0) return [];
        return [
          {
            role,
            entry,
            point,
            skill: role,
            transfer: false,
            adjacent: true,
            fields: jobs[role],
            depth: t.depth,
          },
        ];
      }),
    )
    .sort((a, b) => b.depth - a.depth);
  const neighbor = neighbors[0];
  if (neighbor) {
    const { role, entry, point, skill, transfer, adjacent, fields } = neighbor;
    options.push({ role, entry, point, skill, transfer, adjacent, fields });
  }
  return options;
}

type Career = ReturnType<typeof careerPlan>;
export function applyPitches(
  plan: Career,
  selected: string[],
  options: ApplicationOption[],
  choices: Pitch[],
) {
  const find = (role: string): Pitch | undefined =>
    choices.find((p) => p.role === role && !p.adjacent) ??
    options.find((o) => o.role === role && !o.adjacent);
  plan.pitches = selected.flatMap((role) => {
    const p = find(role);
    if (!p) return [];
    const { entry, point, skill, transfer, adjacent } = p;
    return [
      {
        role,
        entry,
        point,
        skill,
        transfer,
        adjacent,
        ...("angle" in p ? { angle: p.angle, field: p.field } : {}),
      },
    ];
  });
  const extra = choices.find((p) => p.adjacent);
  if (extra) plan.pitches.push(extra);
  if (!selected.length) return;
  const direct = plan.pitches.filter((p) => !p.transfer && !p.adjacent);
  const primary = direct.find((p) => p.role === selected[0]);
  const best =
    choices.find((p) => !p.adjacent && !p.transfer) ?? primary ?? direct[0];
  if (!best) {
    plan.route =
      "目前还缺少能直接支撑「" +
      selected[0] +
      "」的实践。先核对岗位核心职责，选一件自己做过的事说明能承担哪部分工作。";
  } else {
    const other = direct.find((p) => p.role !== best.role);
    const show = (p: Pitch) =>
      "「" +
      p.role +
      "」" +
      (p.field && p.field !== p.role ? "中的" + p.field + "岗位" : "");
    plan.route =
      best.role === selected[0]
        ? "主投" +
          show(best) +
          (other ? "，也可同步投「" + other.role + "」" : "") +
          "。"
        : "你选的主方向是「" +
          selected[0] +
          "」。" +
          show(best) +
          "有直接实践支撑，可优先尝试。";
    if (!primary) plan.route += "主方向还需要补充直接实践。";
  }
  if (plan.requirement && primary && best?.role === selected[0]) {
    const backup = direct.find((p) => p.role !== primary.role);
    plan.route =
      "「" +
      primary.role +
      "」已有相关实践，优先筛选职责相近的岗位。" +
      (backup ? "也可同步考虑「" + backup.role + "」。" : "");
  }
  if (plan.campus && /核对毕业资格|先核对在校要求/.test(plan.label) && best)
    plan.route =
      "确认符合招聘条件后，优先展示「" + best.role + "」相关的实践。";
  if (plan.highlight) plan.route += plan.highlight;
  if (plan.requirement) plan.route += plan.requirement;
  if (plan.depth && primary && !plan.requirement && plan.graduation)
    plan.route += "现有经历足以支撑投递，不必重复相似的实习。";
}
