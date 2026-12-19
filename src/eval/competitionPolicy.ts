import { researchRequirement, type Target } from "./profiles";
import { performanceScore } from "./abilityScale";
import type { ProjectGrade } from "./projectQuality";
export function roleFamily(role: string) {
  if (/科研|研究员|research/i.test(role)) return "research";
  if (/算法|自然语言处理|计算机视觉|搜索广告/.test(role)) return "algorithm";
  if (/infra|推理优化/i.test(role)) return "infra";
  if (/agent|大模型应用/i.test(role)) return "agent";
  return "engineering";
}
// Work, projects, education, research, fit, writing, layout.
const stageWeights: Record<string, number[]> = {
  日常实习: [22, 33, 15, 0, 15, 10, 5],
  暑期实习: [33, 27, 12, 0, 15, 8, 5],
  应届校招: [36, 24, 12, 0, 15, 8, 5],
  社招: [52, 13, 5, 0, 18, 8, 4],
  转岗: [22, 33, 5, 0, 25, 10, 5],
};
// Shift toward work only with relevant practice. Keep the stage allocation
// as the fallback when there is no placement or only unrelated employment.
export function workShare(stage: string, deliveries: number) {
  const minimum = stage === "社招" ? .90 : stage === "应届校招" ? .70 : 0;
  const count = Math.min(3, Math.max(0, deliveries));
  return Math.max(minimum, count <= 1 ? .55 + .15*count : .7 + .1*(count-1));
}
// Only a project with relevant implementation can cover part of the gap
// left by missing employment. Apply each tier to its own verified score.
export function projectSubstitution(stage: string, grade: ProjectGrade, upstream: boolean) {
  const [, depth, , ownership, validation, impact] = grade.levels;
  if (depth < 2 || ownership < 2 || stage.endsWith("实习")) return 0;
  const verified = validation >= 3 && ownership >= 3;
  const adopted = verified && (impact >= 3 || upstream);
  const tier = adopted ? 2 : verified ? 1 : 0;
  const share = stage === "社招" ? [.22, .32, .48] :
    stage === "转岗" ? [.70, .88, .96] : [.58, .82, .94];
  return performanceScore(grade.value) * share[tier];
}
export function weightsFor(t: Target) {
  const weights = [...(stageWeights[t.stage] ?? stageWeights.日常实习)];
  const role = t.roles[0] ?? "";
  const family = roleFamily(role);
  const required = t.needs.filter(n => !n.bonus);
  const explicit = required.some(n => researchRequirement(n.label));
  const experiments = required.some(n => n.duty && /消融实验|实验设计|复现实验|方法研究|研究假设/.test(n.label));
  // Decide from the primary job, never from the applicant's paper count.
  const research = family === "research" ? 35 :
    explicit ? (role === "大模型算法" ? 20 : family === "algorithm" ? 15 : 10) :
    experiments ? (family === "algorithm" ? 10 : 5) :
    role === "大模型算法" && !required.some(n => n.duty && !researchRequirement(n.label)) ? 5 : 0;
  if (research) {
    const pool = weights[0] + weights[1];
    const fromWork = Math.round((research * weights[0]) / pool);
    weights[0] -= fromWork;
    weights[1] -= research - fromWork;
    weights[3] = research;
  }
  return weights;
}
export const schoolBands: [RegExp, string, number][] = [
  [
    /(?<!\d)985(?!\d)|中国人民大学|北京航空航天大学|北京理工大学|中国农业大学|北京师范大学|中央民族大学|南开大学|天津大学|大连理工大学|东北大学|吉林大学|哈尔滨工业大学|同济大学|华东师范大学|东南大学|厦门大学|山东大学|中国海洋大学|武汉大学|华中科技大学|湖南大学|中南大学|国防科技大学|中山大学|华南理工大学|四川大学|(?<!西安|杭州|桂林)电子科技大学|重庆大学|西北工业大学|西北农林科技大学|兰州大学|清华大学|北京大学|浙江大学|上海交通大学|复旦大学|南京大学/,
    "985",
    4,
  ],
  [/(?<!\d)211(?!\d)|北京邮电大学|西安电子科技大学/, "211", 3.5],
  [/双一流/, "双一流", 3],
  [/双非|普通本科/, "普通本科", 2],
];
export const jobScope: [RegExp, string, number][] = [
  [
    /核心业务|核心链路|基础设施|推荐排序|推理引擎|分布式存储|大模型训练/,
    "核心系统",
    20,
  ],
  [
    /用户增长|消息推荐|视频平台|广告投放|商业化|支付|交易|创作者|企业微信|搜索服务/,
    "产品研发",
    16,
  ],
  [/内部平台|研发效能|管理后台|运维平台/, "内部工具", 13],
  [/增删改查|CRUD/i, "常规功能", 9],
  [/整理文档|录入数据/, "辅助工作", 5],
];
