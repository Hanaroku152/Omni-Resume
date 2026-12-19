import { entryEvidence, trackFor } from "./practice";
import type { Evaluation, Facts } from "./engine";
import { roleFamily } from "./competitionPolicy";

import { educationRecord } from "./education";
import { paperSignals } from "./research";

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
    trackFor(role)?.question,
  ]
    .filter(Boolean)
    .join("。");
}

// Compare evidence for the cover only. No portrait contributes to the score.
type Evidence = {
  jobs: import("./experience").WorkRecord[];
  projects: { entry?: number; earned: number; max: number }[];
  awards: string[];
};

export function portraitOptions(
  r: Evaluation,
  f: Facts,
  evidence: Evidence,
  facts = f.entries.map((e) => entryEvidence(e, r.target.roles[0])),
) {
  const { jobs, projects, awards } = evidence;
  const candidates: { label: string; strength: number; entries: number[] }[] =
    [];
  const offer = (label: string, strength: number, entries: number[] = []) =>
    candidates.push({
      label,
      strength,
      entries: [...new Set(entries)].slice(0, 3),
    });

  const work = jobs.filter((j) => j.owned && j.merit > 0);
  const proven = work.filter((j) => j.measured || j.live || j.delivered);
  if (work.length) {
    const weight = proven.length > 1 ? 94 : proven.length ? 84 : 57;
    offer(
      proven.filter(j=>j.relevant && (j.platform==="S" || j.platform==="S+")).length >= 2 ? "大厂实战派" : "实践派",
      weight,
      (proven.length ? proven : work).map((j) => j.entry),
    );
  }

  const { degree, source } = educationRecord(f.education || "");
  const graduate = /博士|硕士/.test(degree);
  const academic =
    /(?:专业|年级|成绩|排名)\s*(?:前|第)?\s*(?:10|[1-9])\s*%|国家奖学金/.test(
      source,
    );
  if (graduate || academic)
    offer("学院派", /博士/.test(degree) ? 80 : graduate && academic ? 76 : 65);

  const competitions = awards.filter(
    (a) => !/奖学金/.test(a) && /赛|竞赛|ACM|ICPC|CCPC|OI\b/i.test(a),
  );
  const major = competitions.some((a) => /国际|世界|全国|国家级|ICPC/i.test(a));
  if (competitions.length) {
    offer("竞赛派", major ? (competitions.length > 1 ? 92 : 81) : 56);
  }

  const seen = new Set<string>();
  const actions: number[] = [];
  const open: number[] = [];
  const research: number[] = [];
  const product: number[] = [];
  const fields = new Map<string, number[]>();
  const domains = {
    服务: /服务端|后端|接口|数据库|MySQL|Redis|WebSocket/i,
    智能体: /工具调用|智能体|Agent 编排|提示词|上下文管理/i,
    界面: /前端|组件库|浏览器渲染|React|Vue/i,
    算法: /模型训练|损失函数|模型微调|特征工程|召回排序/,
    嵌入式: /嵌入式|单片机|传感器|固件/,
  };
  f.entries.forEach((entry, i) => {
    const fact = facts[i];
    const text = fact.body;
    const action = r.checks.some(
      (c) => c.entry === i && c.id === "B1" && c.state === "pass",
    );
    const key = text.replace(/\s/g, "");
    if ((!action && !fact.verified.length) || !key || seen.has(key)) return;
    seen.add(key);
    actions.push(i);
    for (const [field, pattern] of Object.entries(domains)) {
      if (pattern.test(text))
        fields.set(field, [...(fields.get(field) || []), i]);
    }
    const kind = r.kinds[i];
    if (kind === "科研论文" || /消融实验|对照实验|复现实验/.test(text)) {
      const { parts } = paperSignals(entry, false);
      if (parts[1][2] >= 20 && (parts[0][2] >= 18 || parts[3][2] >= 15))
        research.push(i);
    }
    if (fact.open) open.push(i);
    if (
      /用户反馈|用户访谈|用户行为|真实用户|活跃用户/.test(text) &&
      /迭代|改进|优化|转化率|留存率/.test(text)
    )
      product.push(i);
  });
  const built = projects.filter(
    (p) => p.entry != null && actions.includes(p.entry),
  );
  const strong = built.filter((p) => p.max && p.earned / p.max >= 0.8);
  const projectIds = built.map((p) => p.entry!);
  if (built.length) offer("实干派", strong.length ? 74 : 52, projectIds);
  if (research.length) offer("科研派", research.length > 1 ? 97 : 88, research);
  // Only sustained, substantiated ownership takes precedence over a broad profile.
  const leadingOpen = open.filter(
    (i) =>
      facts[i].verified.length && (facts[i].maintainer || facts[i].contributor),
  );
  const repositories = new Set(
    leadingOpen.map((i) => facts[i].repository || f.entries[i].title),
  );
  const sustainedOpen =
    leadingOpen.some((i) => facts[i].maintainer) || repositories.size >= 2;
  if (open.length)
    offer(
      "开源派",
      sustainedOpen
        ? repositories.size >= 2
          ? 98
          : 95
        : open.length > 1
          ? 86
          : 82,
      sustainedOpen ? leadingOpen : open,
    );
  const tracks = new Map<string, number[]>();
  for (const i of actions)
    for (const name of new Set(
      facts[i].verified.flatMap((task) => task.matches.map((t) => t.name)),
    )) {
      tracks.set(name, [...(tracks.get(name) || []), i]);
    }
  if (product.length) offer("产品派", product.length > 1 ? 95 : 86, product);
  const repeated = [...tracks.values(), ...fields.values()].sort(
    (a, b) => b.length - a.length,
  )[0];
  if (repeated?.length >= 2)
    offer("深耕派", repeated.length >= 3 ? 89 : 70, repeated);
  const combined = actions.filter(
    (i) => [...fields.values()].filter((ids) => ids.includes(i)).length >= 2,
  );
  if (combined.length)
    offer("跨界派", combined.length >= 2 ? 83 : 71, combined);
  if (
    proven.length &&
    strong.length &&
    (graduate || academic || research.length || open.length || major)
  )
    offer("全能派", 93, [proven[0].entry, strong[0].entry!]);
  if (fields.size >= 2 && actions.length >= 2) offer("探索派", 54, actions);
  if (f.entries.some((e) => e.points.some((p) => p.trim()))) offer("成长派", 1);
  return candidates.sort((a,b)=>b.strength-a.strength)
    .filter(c=>c.label!=="成长派" || candidates.length===1)
    .map(({label,entries})=>({label,entries}));
}
