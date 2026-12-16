import { trackFor } from "./practice";
import type { Evaluation } from "./engine";
import type { WorkRecord } from "./experience";

import { candidateProfile, type PlanningOptions } from "./candidate";
export { graduationMonth, type PlanningOptions } from "./candidate";
type Direction = {
  name: string;
  coverage: number | null;
  abilities: { name: string; level: number }[];
};

export function careerPlan(
  r: Evaluation,
  jobs: WorkRecord[],
  directions: Direction[],
  education: string,
  options: PlanningOptions = {},
  date = new Date(),
  profile = candidateProfile(r.target, education, options, date),
  provenSpecialty = false,
) {
  const { roles } = r.target;
  const {
    asOf,
    graduation,
    manual,
    campus,
    limited,
    room: timeAvailable,
    schedule,
    available,
  } = profile;
  const gaps = r.abilities.filter(a=>a.sources.includes("JD 要求") && a.level < .75);
  const required = gaps.find(a=>!a.language);
  const language = gaps.find(a=>a.language);
  const primary = directions[0];
  const role = roles[0] || "目标岗位";
  const gap =
    required?.name || primary.abilities.find((a) => a.level < 0.75)?.name;
  const skill =
    gap ||
    primary.abilities.find((a) => a.level < 1)?.name ||
    primary.abilities[0]?.name;
  const alternate = directions
    .slice(1)
    .filter((d) => d.coverage != null)
    .sort((a, b) => b.coverage! - a.coverage!)[0];
  const stronger =
    alternate &&
    primary.coverage != null &&
    alternate.coverage! > primary.coverage;
  const bridge =
    role === "Agent 开发" &&
    directions.some(
      (d) =>
        d.name === "后端开发" &&
        d.abilities.some((a) => a.name === "可靠性" && a.level >= 0.75),
    );
  const focus = bridge ? "Agent 工程（工具执行、失败恢复与评测）" : role;
  let route = !roles.length ? "选一份准备投递的职位描述，对照核心职责，先讲最能证明你独立解决问题的经历。" : stronger
    ? alternate.name +
      "的现有证据更充分（" +
      alternate.coverage +
      " 分），可同步投递。主方向「" +
      role +
      "」为 " +
      primary.coverage +
      " 分，" +
      (bridge
        ? "可从后端可靠性切入，重点看 " + focus + "。"
        : "优先展示与主方向直接相关的交付。")
    : "优先看「" +
      focus +
      "」岗位。" +
      (alternate
        ? "投「" +
          alternate.name +
          "」时，" + (alternate.abilities.some(a=>a.level>=.75) ?
            "优先讲清"+alternate.abilities.filter(a=>a.level>=.75).sort((a,b)=>b.level-a.level).slice(0,2).map(a=>a.name).join("和")+"的做法与结果。" : "先确认是否有直接相关的实践。")
        : "");
  const direct = jobs.filter(
    (j) => j.relevant && j.owned && j.match >= 14 && j.quality >= 25,
  );
  const internships = jobs.filter((j) => j.type !== "工作");
  const demonstrated = internships.filter((j) => j.relevant && j.owned);
  const depth =
    campus &&
    (internships.filter((j) => direct.includes(j)).length >= 2 ||
      (internships.length >= 3 && demonstrated.length > 0));
  const active = direct.find(j=>j.ongoing);
  const room = timeAvailable && !depth && !active && (!campus || !!graduation);
  // Finishing a placement before applications and delivering during summer are separate horizons.
  const summerPlacement = !active && !room && campus && !limited && !!graduation &&
    jobs.length === 1 && internships.length === 1 && !!roles[0] &&
    ["暑期实习准备期","暑期集中投递期"].includes(schedule.label);
  const anchor = [...demonstrated].sort(
    (a, b) =>
      Number(!!skill && !!b.skills?.includes(skill)) -
        Number(!!skill && !!a.skills?.includes(skill)) ||
      b.match - a.match ||
      Number(b.measured) - Number(a.measured) ||
      b.quality - a.quality,
  )[0]?.title;
  const practice = trackFor(role);
  const focusExisting =
    depth && !/核对毕业资格|先核对在校要求/.test(schedule.label);
  const title = focusExisting
    ? "深挖已有交付，准备「" + role + "」面试"
    : !campus
      ? "争取更完整的岗位职责"
      : !room
        ? "先投递，按反馈补强"
        : !jobs.length
          ? "争取第一段对口实习"
          : internships.length === 1
            ? "优先争取第二段实习"
            : "选择能补足能力缺口的实习";
  if (focusExisting) route += "现有经历足以支撑投递，优先准备个人决策与验证细节。新实习只有能承担不同职责时才值得优先考虑。";
  if (language) route += "岗位要求「"+language.name+"」，用过就注明对应任务。若使用其他语言，面试前确认团队是否接受。";
  const trial =
    trackFor(role)?.trial ??
    (skill === "效果评测"
      ? "固定一组未参与调试的任务，记录改动前后的成功率与失败原因。"
      : skill
        ? "围绕「" + skill + "」选一个真实任务，记录个人决策、验收条件和结果。"
        : "选一个代表项目，整理个人职责、关键取舍与验收结果。");
  const screening =
    (provenSpecialty
      ? "用已有的技术验证记录争取更大规模的线上交付或跨团队协作机会。"
      : "") +
    "筛选岗位时，确认能否独立负责" +
    (skill ? "「" + skill + "」相关的任务" : "一个模块") +
    "，以及谁来验收、如何获得反馈。";
  const decision = focusExisting
    ? "已有" +
      jobs.length +
      "段实践经历，优先用" +
      (anchor ? "「" + anchor + "」的" : "已有") +
      "交付说明个人决策和验证结果。只有能承担明显不同的职责且不影响投递时，再考虑新机会。"
    : !room
      ? schedule.later
      : (available ? "" : "若能满足团队到岗周期，") +
        (direct.length
          ? "用「" +
            direct[0].title +
            "」的交付经历争取日常实习，重点看能承担新职责的团队。"
          : "选择有明确交付任务和导师反馈的日常实习。") +
        screening;
  const preparation =
    campus && !room && practice
      ? (gap
          ? "先核对现有经历能否回答这个问题，缺少记录的部分如实说明。"
          : "选一次实际交付准备技术追问。") + practice.question
      : !room
        ? skill
          ? "准备一个与「" +
            skill +
            "」相关的面试案例，说明已做过的部分和验证边界。"
          : "整理个人贡献与取舍，按面试反馈调整简历。"
        : "若没有合适机会，先用现有项目验证。" + trial;
  const steps = [
    (r.blockers.length ? "先核对报告标出的关键信息。" : "") +
      (focusExisting && schedule.label === "日常实习"
        ? "先选出与主方向最相关的一次交付，准备说明职责分工和技术取舍。"
        : schedule.now),
    (required
      ? "岗位必备项「" + required.name + "」缺少实践证据。"
      : gap
        ? "主方向还缺少「" + gap + "」的实践证据。"
        : "") + preparation,
    focusExisting && schedule.label === "日常实习"
      ? "按目标岗位分别准备实例，结合面试反馈调整投递顺序。"
      : schedule.later + (summerPlacement
        ? " 暑期优先争取大厂核心团队的" + role + "实习，面试时确认能否独立负责一项新任务，以及如何验收。"
        : ""),
  ];
  return {
    asOf,
    graduation,
    ...(profile.estimated ? { estimated: true } : {}),
    manual,
    campus,
    label: schedule.label,
    title: active ? "在当前岗位补齐交付证据，同步准备投递" : campus && !graduation && !focusExisting ? "先确认毕业时间和投递批次" : title,
    route,
    decision: active ? "围绕「"+ active.title +"」正在负责的任务，与团队确认验收范围，保留上线前后的可比记录。"+schedule.later : campus && !graduation && !focusExisting
      ? "毕业时间尚未确认。若已临近目标批次，优先准备投递。能留出完整交付周期时，再考虑新实习。"
      : decision,
    steps: active ? [steps[0],trial,steps[2]] : campus && !graduation && !focusExisting ? ["核对预计毕业月份和目标岗位面向的毕业届别。",preparation,"以实际开放批次为准，预留笔试和面试时间。"] : steps,
    room,
    summerPlacement,
    limited,
    depth: focusExisting,
  };
}
