import type { Target } from "./profiles";
export function roleFamily(role: string) {
  if (/科研|研究员|research/i.test(role)) return "research";
  if (/算法|自然语言处理|计算机视觉|搜索广告/.test(role)) return "algorithm";
  if (/infra|推理优化/i.test(role)) return "infra";
  if (/agent|大模型应用/i.test(role)) return "agent";
  return "engineering";
}
// Work, projects, education, research, fit, writing, layout.
const stageWeights: Record<string, number[]> = {
  日常实习: [24, 36, 10, 0, 15, 10, 5],
  暑期实习: [39, 26, 10, 0, 10, 10, 5],
  应届校招: [39, 26, 10, 0, 10, 10, 5],
  社招: [57, 13, 5, 0, 10, 10, 5],
  转岗: [27, 33, 5, 0, 20, 10, 5],
};
// Shift toward work only with relevant practice. Keep the stage allocation
// as the fallback when there is no placement or only unrelated employment.
export function workShare(stage: string, deliveries: number) {
  const minimum = stage === "社招" ? .90 : stage === "应届校招" ? .70 : 0;
  return Math.max(minimum, [0, .60, .75, .85][Math.min(3, deliveries)]);
}
export function weightsFor(t: Target) {
  const weights = [...(stageWeights[t.stage] ?? stageWeights.日常实习)];
  const family = roleFamily(t.roles[0] ?? "");
  const research =
    family === "research"
      ? 35
      : family === "algorithm" ||
          t.needs.some((n) => !n.semantic && !n.bonus && /论文|发表|科研/.test(n.label))
        ? 20
        : 0;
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
