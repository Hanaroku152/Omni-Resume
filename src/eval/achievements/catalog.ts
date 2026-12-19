export const bonusLimit = 12;
export const tiers = {
  school: [
    ["名校背景", 0],
    ["顶尖学府", 0],
  ],
  grade: [
    ["学业优异", 0.5],
    ["学业翘楚", 1.5],
  ],
  scholarship: [["国家奖学金", 1.5]],
  work: [
    ["名企实习", 1],
    ["顶级名企", 2],
  ],
  code: [
    ["开源贡献者", 1],
    ["核心维护者", 2.5],
  ],
  star: [
    ["人气开源", 1],
    ["高星项目", 2.5],
  ],
  paper: [
    ["科研论文", 1.5],
    ["顶会顶刊", 3],
  ],
  cup: [
    ["竞赛获奖", 0.5],
    ["竞赛巅峰", 2.5],
  ],
  product: [
    ["独立开发者", 1],
    ["万人产品", 2.5],
  ],
  share: [
    ["技术分享", 0.5],
    ["技术影响力", 2],
  ],
  patent: [["授权专利", 1]],
  plan: [["开源计划结项", 1.5]],
} as const;
export type Category = keyof typeof tiers;
export const isRareTier = (symbol: Category, index: number) =>
  symbol === "scholarship" || index === 1;
export type Medal = {
  symbol: Category;
  name: string;
  rare: boolean;
  max: number;
  earned: number;
  reason: string;
  occurrences?: string[];
  sourceEntries?: number[];
  entry?: number;
  upgrade?: string;
  progress: number;
};

export const medalId = (m: Pick<Medal, "symbol" | "rare">) =>
  m.symbol + Number(m.rare);
