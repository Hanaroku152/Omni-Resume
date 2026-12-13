import type { Evaluation } from "./engine";
import type { WorkRecord } from "./experience";
import { profiles } from "./profiles";

export function strategy(
  r: Evaluation,
  jobs: WorkRecord[],
  repositories: string[],
  product?: string,
) {
  const { stage, roles } = r.target;
  const primary = roles[0];
  if (
    !primary ||
    r.blockers.length ||
    r.abilities.some((a) => a.sources.includes("JD 要求") && a.level < 0.75)
  )
    return;
  const skills = r.abilities.filter(
    (a) =>
      a.weight > 0 &&
      a.sources.includes(primary) &&
      !a.sources.includes("JD 加分"),
  );
  const practice = skills.filter((a) => a.level >= 0.75);
  if (!Object.hasOwn(profiles, primary) && !skills.length) return;
  const direct = jobs.filter(
    (j) => j.relevant && j.match >= 14 && j.owned && j.quality >= 25,
  );
  const campus = stage.endsWith("实习") || stage === "应届校招";
  const focus =
    practice
      .slice(0, 2)
      .map((a) => a.name)
      .join("、") || primary;
  if (stage === "首次实习")
    return (
      "先用一份能演示的作品争取第一段" +
      primary +
      "实习。围绕" +
      focus +
      "展示从问题到交付的过程，准备一个失败案例和修正结果。"
    );
  if (!jobs.length && campus)
    return (
      "优先争取第一段有实际交付机会的" +
      primary +
      "实习。筛选时关注能否参与" +
      focus +
      "、由谁验收，以及能否跟踪使用反馈。"
    );
  if (
    direct.length < 2 ||
    !practice.length ||
    practice.length * 2 < skills.length
  )
    return;
  const agent = primary === "Agent 开发";
  const direction = agent
    ? "可关注豆包、Trae 等产品的 Agent 相关团队，筛选职责涉及" +
      focus +
      "、且能参与效果评测与线上迭代的岗位。具体以当期职位描述为准。"
    : "优先筛选能独立负责" +
      focus +
      "的" +
      primary +
      "岗位，面试时确认决策权限和效果验收方式。";
  const next = repositories.length
    ? "与其再提交零散改动，更值得在「" +
      repositories[0] +
      "」跟进一个真实问题，争取方案被采纳并持续维护。"
    : product
      ? "围绕「" +
        product +
        "」跟踪一轮留存或复用，记录改动与用户行为之间的联系。"
      : /研究|科研|算法/.test(primary)
        ? "可将已有问题整理成可复现实验，公开允许分享的对照结果和失败分析。"
        : "可将反复遇到的共性问题做成独立作品，用外部试用反馈验证价值。";
  return (
    "你已有" +
    direct.length +
    "段与方向相关且职责明确的经历，" +
    (campus ? "再做同类实习" : "重复同等职责") +
    "的增益有限。" +
    direction +
    next
  );
}
