// Only use explicit, comparable figures from education and honors sections.
export function academicAwards(education = "", awards = "") {
  let grade: { rare: boolean; reason: string } | undefined;
  let scholarship = false;
  const gpas: {value:number; scale:number}[] = [];
  // Ignore the two unchanged education/award examples from the editor's block library.
  const text = [education, awards]
    .join("\n")
    .normalize("NFKC")
    .replace(/国家奖学金、大学英语六级\s*\(CET-6\)、雅思\s*7\.0/g, "")
    .replace(
      /国家奖学金\s*\|\s*2024\s+大学生创新创业大赛\s*·\s*省级一等奖\s*\|\s*2023/g,
      "",
    );
  for (const raw of text.split(/[\n,;。|、]/)) {
    const line = raw.trim();
    if (
      !line ||
      /计划|预计|目标|预期|示例|模板|申请|申报|争取|冲刺|冲击|冲榜|希望|预估|预测|若获|如获|未进|不在|并非|不是|拟评|拟授予|拟发放|未得|未颁发|评定标准|评比|候补|放弃|参选|没拿到|不含|未评上|未获|未曾|未能|未达|未拿|不超过|低于|不足|有望|力争|拟获|尚未|候选|提名|评选|评审|参评|答辩|申报材料|辅导|指导|帮助|带领|指导学生|团队成员|获奖者分享|要求|门槛|假设|20XX|未取得|未通过|拟推荐|资格|入围|报名|未入选|未被|没有获得|没获|无缘|落选|公示中|待定|评定中|拟定|not awarded/i.test(
        line,
      )
    )
      continue;
    // A bare award title is sufficient on a resume. Don't infer it from a related award.
    if (
      /(?:^|[\s:·•()【】\-]|获|获得|荣获|拿到|年度|学年|年|度|生|次|届)国家奖学金(?:$|[\s:·•()【】\-×*]|\d|一|两|三|四|五|共|连续|证书|奖励|获得者)/.test(
        line,
      ) &&
      !/非国家奖学金|国家奖学金.{0,8}(?:分享|讲座|经验|宣讲|政策|获得者交流|培训|管理|系统|推荐|落选|评定)/.test(
        line,
      )
    )
      scholarship = true;
    if (
      /单科|课程绩点|班级GPA|班级平均|专业平均分|班级平均绩点|录取要求|绩点要求/i.test(
        line,
      )
    )
      continue;
    function consider(rare: boolean, reason: string) {
      if (!grade || (rare && !grade.rare)) grade = { rare, reason };
    }
    for (const m of line.matchAll(
      /(?:专业|年级)(?:成绩|综合|绩点|综合成绩)?\s*(?:排名|名次|排位|排)?\s*[:：]?\s*(?:前|top|第)?\s*(\d+(?:\.\d+)?)\s*(?:%|名?\s*\/\s*(\d+)(?![\d.%]))/gi,
    )) {
      const position = Number(m[1]);
      const total = m[2] === undefined ? 100 : Number(m[2]);
      if (
        !position ||
        !total ||
        position > total ||
        (m[2] && !Number.isInteger(position))
      )
        continue;
      if (position * 100 <= total * 10)
        consider(position * 100 <= total * 3, m[0]);
    }
    for (const m of line.matchAll(
      /(?:GPA|绩点)\s*[:：]?\s*(\d+(?:\.\d+)?)\s*\/\s*(4\.3|[45](?:\.0+)?)(?![\d.%])/gi,
    )) {
      const value = Number(m[1]);
      const scale = Number(m[2]);
      if (value <= scale) {
        gpas.push({value,scale});
        if (scale === 4 && value >= 3.6) consider(value >= 3.9, m[0]);
        if (scale === 4.3 && value >= 4) consider(value >= 4.2, m[0]);
      }
    }
  }
  return { grade, scholarship, gpas };
}
