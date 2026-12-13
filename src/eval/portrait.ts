import type { Evaluation, Facts } from "./engine";
import { asserted } from "./claims";
import { roleFamily } from "./competitionPolicy";

const focus: Record<string, string> = {
  首次实习:
    "从课程或个人项目判断能否独立完成并验证一个功能，不把缺少实习当短板",
  日常实习: "能否接手具体任务，完成开发、联调和验证",
  暑期实习: "能否独立交付复杂任务、处理失败情形并解释方案选择，不预测转正",
  应届校招: "综合判断实习职责、项目深度和交付结果",
  社招: "区分个人技术决策、团队成果与持续业务影响",
  转岗: "区分可迁移的经验和已在目标岗位场景中实践的能力",
};
const domain = {
  engineering: "功能实现、工程质量及交付",
  agent: "模型与实际任务的结合及效果验证",
  algorithm: "模型、数据、实验设计与研究成果",
  research: "研究问题、方法、复现与本人贡献",
  infra: "资源约束下的性能和稳定性",
};
export function reviewFocus(stage: string, role: string) {
  return [
    focus[stage] || "本人职责与可验证的交付",
    role && domain[roleFamily(role)],
  ]
    .filter(Boolean)
    .join("。");
}

// A portrait describes the work shown, never personality or hiring prospects.
export function portrait(r: Evaluation, f: Facts) {
  const practice = r.abilities.filter(
    (a) => a.level >= 0.75 && a.entry != null && f.entries[a.entry],
  );
  const hits = (...names: string[]) =>
    practice.filter((a) => names.includes(a.name));
  const tasks = f.entries.map((e) => e.points.map(asserted).join("。"));
  const direct = tasks
    .map((text, i) => ({ text, i }))
    .filter(({ text }) =>
      /主导|独立|负责|实现|开发|设计|搭建|构建|维护|验证|复现/.test(text),
    );
  const research = direct.find(
    ({ text }) =>
      /实验|消融|复现|基线/.test(text) && /模型|论文|算法|假设/.test(text),
  );
  const independent = direct.find(
    ({ text, i }) =>
      r.kinds[i] === "项目" &&
      /独立开发|独立设计|个人开发|独立完成/.test(text) &&
      /发布|上线|维护|迭代/.test(text),
  );
  const product = direct.find(
    ({ text }) =>
      /用户反馈|用户调研|用户访谈|用户行为/.test(text) &&
      /迭代|改进|优化|转化率|留存率/.test(text),
  );
  const delivery = direct.find(({ text }) =>
    /上线|交付|投产|部署|验收|落地/.test(text),
  );
  const agent = hits("任务编排", "工具调用", "上下文管理", "模型接入");
  const service = hits("服务开发", "数据存储", "并发处理");
  const systems = hits("并发处理", "可靠性", "推理优化", "数据管道");
  const distinct = (ids: number[]) => [...new Set(ids)].slice(0, 3);
  const make = (label: string, ids: number[]) => ({
    label,
    entries: distinct(ids),
  });
  const ids = (items: typeof practice) => items.map((a) => a.entry!);
  if (
    research &&
    ["algorithm", "research"].includes(roleFamily(r.target.roles[0] || ""))
  )
    return make("研究探索型", [research.i]);
  if (agent.length && service.length)
    return make("跨域融合型", [service[0].entry!, agent[0].entry!]);
  if (independent) return make("独立创造型", [independent.i]);
  if (product) return make("产品驱动型", [product.i]);
  if (systems.length >= 2) return make("系统构建型", ids(systems));
  if (research) return make("研究探索型", [research.i]);
  if (delivery) return make("工程实战型", [delivery.i]);
  const repeated = practice.find(
    (a) => direct.filter(({ text }) => text.includes(a.name)).length >= 2,
  );
  if (repeated)
    return make(
      "技术深耕型",
      direct.filter(({ text }) => text.includes(repeated.name)).map((d) => d.i),
    );
  return null;
}
