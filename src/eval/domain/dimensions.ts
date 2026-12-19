// IDs are independent of display copy. Keep the original names below as
// aliases for saved reports and external callers of the scoring functions.
export const labels = {
  experience: "实习与工作",
  project: "项目质量",
  education: "教育背景",
  research: "研究能力",
  matching: "方向覆盖",
  writing: "表达质量",
  visual: "视觉排版",
} as const;
export type DimensionId = keyof typeof labels;
const aliases = new Map<string, DimensionId>([
  ["实习与工作", "experience"],
  ["工作实践", "experience"],
  ["项目质量", "project"],
  ["项目", "project"],
  ["教育背景", "education"],
  ["科研论文", "research"],
  ["研究能力", "research"],
  ["岗位匹配", "matching"],
  ["方向匹配度", "matching"],
  ["方向覆盖", "matching"],
  ["表达质量", "writing"],
  ["视觉排版", "visual"],
]);
for (const id of Object.keys(labels) as DimensionId[]) {
  aliases.set(id, id);
  aliases.set(labels[id], id);
}
export const dimensionId = (label: string) => aliases.get(label);
export const dimensionOf = (group: { id?: DimensionId; label: string }) =>
  group.id ?? dimensionId(group.label);
