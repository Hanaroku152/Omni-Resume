// Fixed point budgets across sources. Unobserved checks remain unverified.
export const groups = [
  [
    "基础可读性",
    [
      ["size", "正文字号", 5],
      ["leading", "行距与局部拥挤", 4],
      ["font", "字体与字号一致性", 2],
      ["tracking", "字距与粘连", 1],
      ["mixed", "中英文混排", 1],
      ["breaks", "标点与断行", 2],
      ["contrast", "正文对比度", 4],
      ["secondary", "辅助信息辨识度", 1],
    ],
  ],
  [
    "页面完整性",
    [
      ["clip", "内容越界与裁切", 5],
      ["overlap", "重叠与遮挡", 4],
      ["split", "跨页归属", 3],
      ["orphan", "孤立标题与孤行", 2],
      ["assets", "图片与图标完整性", 1],
    ],
  ],
  [
    "信息密度与留白",
    [
      ["density", "整页信息密度", 4],
      ["length", "单条阅读负担", 4],
      ["gap", "板块与段落间距", 4],
      ["cluster", "连续长段落", 3],
      ["margin", "页边距与空间利用", 3],
      ["balance", "页间密度平衡", 2],
    ],
  ],
  [
    "视觉层次与重点",
    [
      ["identity", "姓名与个人信息", 2],
      ["section", "板块辨识度", 6],
      ["entry", "经历与职位层次", 5],
      ["result", "关键成果突出程度", 5],
      ["bold", "加粗使用", 3],
      ["scan", "首屏扫读", 4],
    ],
  ],
  [
    "对齐与一致性",
    [
      ["left", "左侧基准线", 2],
      ["date", "日期对齐", 2],
      ["indent", "列表与悬挂缩进", 2],
      ["icon", "图标与文字基线", 1],
      ["style", "同级样式", 2],
      ["divider", "分隔线与边界", 1],
    ],
  ],
  [
    "整体美观与专业感",
    [
      ["rhythm", "整体节奏与阅读顺序", 5],
      ["accent", "强调色一致性", 2],
      ["decor", "装饰干扰", 2],
      ["gray", "灰度打印辨识度", 1],
    ],
  ],
] as const;
export type RuleId = (typeof groups)[number][1][number][0];
export type Observation = {
  id: RuleId;
  loss: number;
  note: string;
  page?: number;
  anchor?: string;
};
