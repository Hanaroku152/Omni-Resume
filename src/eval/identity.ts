// Keep extraction independent of scoring and of the original display string.
export const additionalSection =
  /^(?:工程实践|工程项目|产品实践|技术实践|职业经历|个人作品(?:集)?|代表作品|实习(?:及|和)项目(?:经历)?|工作(?:及|和)项目(?:经历)?|社会经历|校园经历|社区贡献|开源(?:社区)?贡献|科研与实践|internships?|employment(?:history)?|workhistory|professionalbackground|opensource(?:projects?|contributions?)?|projectexperience|selectedworks|portfolios?|researchprojects?)$/i;
export function practiceSection(group: string) {
  if (additionalSection.test(group.replace(/\s/g, ""))) return true;
  return (
    (!/教育|学历|求学|院校|荣誉|竞赛|获奖|奖项|技能|education|honou?rs?|awards?|skills?/i.test(
      group,
    ) ||
      /开源项目|项目经历|研发项目|研究项目|实习经历|工程实践|projects?/i.test(
        group,
      )) &&
    /项目|实习|工作|任职|开源|实践|经历|experience|projects?|internships?|employment|open source/i.test(
      group,
    )
  );
}
export function pointText(text: string) {
  return text
    .replace(/[\u00ad\u200b\ufeff]/g, "")
    .trim()
    .replace(/^(?:[•●▪◦◆■·➢►\uf0b7]\s*|[-*–]\s+|\d{1,2}[、.)]\s+)/, "")
    .trim();
}
export type Identity = "工作实践" | "科研论文" | "开源贡献" | "项目";
export function headingIdentity(heading: string): Identity | undefined {
  if (
    /模拟实习|虚拟实习|课程设计|个人项目|独立项目|个人作品|个人开源|独立开源|课程项目|训练营项目|personal project/i.test(
      heading,
    )
  )
    return "项目";
  if (
    /实习生|实习岗位|见习生|任职于|正式员工|\bintern(?:ship)?\b/i.test(
      heading,
    ) &&
    !/未入职|实习意向|实习申请/.test(heading)
  )
    return "工作实践";
  if (/上游(?:开源)?贡献|开源贡献者|open source contributor/i.test(heading))
    return "开源贡献";
  if (/论文发表|一作论文|科研论文/.test(heading)) return "科研论文";
}
export function sectionIdentity(group: string): Identity | undefined {
  const g = group.replace(/\s/g, "");
  if (/科研|论文|发表|学术研究|publications|research/i.test(g))
    return "科研论文";
  if (/项目|个人作品|project/i.test(g)) return;
  if (
    /实习|工作|任职|职业经历|internship|employment|workexperience|workhistory|professionalexperience|professionalbackground/i.test(
      g,
    )
  )
    return "工作实践";
}
