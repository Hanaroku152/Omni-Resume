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
  首次实习: [0, 60, 10, 0, 15, 10, 5],
  日常实习: [20, 40, 10, 0, 15, 10, 5],
  暑期实习: [33, 32, 10, 0, 10, 10, 5],
  应届校招: [39, 26, 10, 0, 10, 10, 5],
  社招: [57, 13, 5, 0, 10, 10, 5],
  转岗: [27, 33, 5, 0, 20, 10, 5],
};
export function weightsFor(t: Target) {
  const weights = [...(stageWeights[t.stage] ?? stageWeights.日常实习)];
  const family = roleFamily(t.roles[0] ?? "");
  const research =
    family === "research"
      ? 35
      : family === "algorithm" ||
          t.needs.some((n) => !n.bonus && /论文|发表|科研/.test(n.label))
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
// Editable reference bands, not a verified ranking. Unlisted employers are assessed on work alone.
export const platforms: [RegExp, string, number][] = [
  [/^(?:Google DeepMind|DeepMind|Microsoft Research|微软亚洲研究院|上海人工智能实验室|北京智源人工智能研究院|腾讯\s*AI\s*Lab|阿里巴巴达摩院)(?=$|[\s|｜·（(\-—/])/i, "研究机构", 20],
  [/^(?:OpenAI|Anthropic|DeepSeek|深度求索|月之暗面|智谱(?:AI|华章)?|MiniMax|稀宇科技|阶跃星辰|百川智能)(?=$|[\s|｜·（(\-—/]|科技|公司)/i, "基础模型", 19],
  [
    /^(腾讯|字节跳动|字节|阿里巴巴|阿里云|Alibaba|Baidu|百度|美团|快手|华为|Microsoft|Google|Meta|ByteDance|TikTok|Tencent|微软|谷歌)(?=$|[\s|｜·（(\-—/]|集团|科技|中国|云|音乐|公司|控股|视频)/i,
    "S",
    18,
  ],
  [
    /^(携程|Bilibili|知乎|蔚来|理想汽车|美团优选|唯品会|得物|哔哩哔哩|微博|金山软件|科大讯飞|小红书|网易|京东|滴滴|拼多多|小米|蚂蚁集团)(?=$|[\s|｜·（(]|集团|科技|中国)/i,
    "A",
    15,
  ],
  [/^(中型(?:软件|科技|互联网)?(?:企业|公司)|中厂(?=$|[\s|｜]))/, "B", 12],
  [/^(小型(?:软件|研发|科技|互联网)?(?:企业|公司)|小厂(?=$|[\s|｜]))/, "C", 9],
];
export const schoolBands: [RegExp, string, number][] = [
  [
    /(?<!\d)985(?!\d)|天津大学|清华大学|北京大学|浙江大学|上海交通大学|复旦大学|南京大学/,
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
