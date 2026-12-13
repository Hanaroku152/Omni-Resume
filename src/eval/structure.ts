import { asserted } from "./claims";

export function pointRole(text: string) {
  const t = text.trim();
  if (
    /^(?:产品|项目|业务|团队|公司|系统)?(?:背景|简介|概述|介绍|概况|说明|background|overview)\s*[:：]/i.test(
      t,
    ) &&
    !/本人|我负责|我主导|由我/.test(t)
  )
    return "背景";
  if (/^(技术栈|开发环境|技术选型列表|相关技能|tools|stack)\s*[:：]/i.test(t))
    return "技能";
  if (/^[^，。；！？,;]{2,32}[:：]$/.test(t)) return "小标题";
  return "正文";
}

export function taskGroups(points: string[]) {
  const groups: { context: string; lines: string[] }[] = [];
  let startTask = true;
  let context = "",
    heading = "";
  for (const original of points) {
    const role = pointRole(original);
    const text = asserted(original).trim();
    if (!text) continue;
    if (role === "背景") {
      heading = "";
      context = text;
      startTask = true;
      continue;
    }
    if (role === "技能") continue;
    if (role === "小标题") {
      heading = text;
      continue;
    }
    const label = text.match(/^([^，。；！？,:：]{2,24})[:：]/)?.[1];
    const separate =
      label &&
      !/^(职责|任务|工作内容|实现|方案|成果|效果|结果|验证|个人贡献|难点|解决方案|优化前|优化后)$/.test(
        label,
      );
    if (startTask || heading || separate)
      groups.push({ context: context + heading, lines: [] });
    startTask = false;
    groups[groups.length - 1].lines.push(text);
    heading = "";
  }
  return groups;
}

export function contradictsBaseline(comment: string, source: string) {
  const hasPair =
    /\d+(?:\.\d+)?\s*(?:ms|s|min|分钟|秒|毫秒|%|倍|万|个)?\s*(?:→|->|下降至|降至|提升至|提高至|缩短至|增至|到|至)\s*\d/i;
  return (
    hasPair.test(asserted(source)) &&
    /(?:缺(?:乏|少)?|未(?:给出|列出|说明|提供|写明)|没有|补充|补上|补齐)(?:了|任何|原始|优化前的|对照|具体|性能|样本和|样本与|样本及|样本、){0,3}(?:基线|起点值|优化前的数值)(?!条件|环境|口径|是否)/.test(
      comment,
    )
  );
}
