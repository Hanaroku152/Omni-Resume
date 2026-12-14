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

type ProjectSource = { heading?: string; title?: string; points: string[] };

export function projectScope(e: ProjectSource) {
  const heading = [e.title, e.heading].join(" ");
  const text = heading + " " + e.points.map(asserted).join(" ");
  if (/团队项目|团队开发|小组项目|合作项目|团队合作|团队协作|共同开发|合作开发|多人协作|与.{1,10}(?:同学|同伴|成员)合作|团队分工|[2-9二两三四五六七八九]人(?:团队|小组)/.test(text)) return "team";
  if (/非个人|并非独立|非独立/.test(text)) return "unknown";
  if (/个人(?:开源|项目|作品|开发|独立)|独立(?:开发|完成|项目)|solo project|personal project/i.test(heading)
    || /独立(?:开发|完成)(?:了)?(?:整个|该|本)(?:系统|项目|应用)/.test(text)) return "solo";
  return "unknown";
}

export function unsupportedDivision(text: string, entries: ProjectSource[]) {
  const division = /分工|与同伴|团队职责|个人与团队|团队与个人|和队友/.test(text);
  const vague = /(?:个人边界|职责边界|个人贡献|个人职责|个人负责的部分).{0,8}(?:待|不明|不清|模糊|需|难)|(?:缺少|未说明|未交代|核实|明确).{0,5}(?:个人边界|职责边界|个人职责)/.test(text);
  if (!division && !vague) return false;
  return entries.some(e => projectScope(e) === "solo" || (division && projectScope(e) === "unknown"));
}
