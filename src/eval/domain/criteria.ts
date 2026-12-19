// Display names are retained in historical worksheets. Translate them once
// when projecting an old worksheet into the portable report.
export const criteria = {
  degree: "学历",
  major: "专业相关性",
  university: "院校背景",
  scan: "扫读负担",
  density: "信息密度与留白",
  star: "STAR 叙事",
  experiment: "实验设计",
  delivery: "交付与验证",
  engineering: "工程价值",
} as const;
export type CriterionId = keyof typeof criteria;
const byName = new Map<string, CriterionId>(
  (Object.keys(criteria) as CriterionId[]).map((id) => [criteria[id], id]),
);
export const criterionId = (name: string) => byName.get(name);
