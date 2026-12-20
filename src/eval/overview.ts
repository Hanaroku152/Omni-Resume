import type { WorkRecord } from "./experience";

type Evidence = { parts?: { name: string; earned: number; max: number }[] };

// Include all distinct entries with evidence, even when only the strongest count toward the score.
export function overview(
  work: WorkRecord[],
  projects: Evidence[],
  papers: Evidence[],
) {
  function count(rows: Evidence[], key: string, threshold = 0.8) {
    return rows.filter((row) =>
      row.parts?.some(
        (p) => p.name === key && p.max > 0 && p.earned >= p.max * threshold,
      ),
    ).length;
  }

  function jobs() {
    const related = work.filter((w) => w.relevant);
    const owned = related.filter((w) => w.owned);
    const outcomes = owned.filter((w) => w.measured || w.live || w.delivered);
    if (!work.length) return "现有经历还看不出具体职责和交付成果";
    if (!related.length) return "目前的工作经历与目标方向联系较少";
    if (!owned.length) return "有对口经历，个人承担的工作还不够清楚";
    if (outcomes.length === work.length)
      return "各段经历都很对口，个人职责和成果也交代得很清楚";
    if (work.some(w=>w.transferable)) return "有直接对口的交付，其他岗位中也有可迁移的工程经验";
    if (related.length < work.length)
      return "有对口经历，其他经历与目标岗位的关联稍弱";
    if (owned.length < related.length)
      return `工作内容对口，建议在「${related.find(w=>!w.owned)?.title}」中写清你具体负责的部分`;
    return outcomes.length
      ? "多段经历都很对口，部分工作还看不出实际成效"
      : "工作内容对口，个人职责比实际成效更清楚";
  }

  function project() {
    if (!projects.length) return "未识别到独立项目";
    const verified = count(projects, "测试验证");
    const design = count(projects, "架构取舍");
    const difficult = count(projects, "技术难度");
    if (verified === projects.length && design === projects.length)
      return "项目的技术选择有依据，效果也有验证";
    if (verified === projects.length)
      return "项目有具体验证结果，部分技术选择的理由还不够清楚";
    if (verified)
      return design
        ? "项目有明确的技术取舍，部分项目还展示了实际效果"
        : "部分项目有验证结果，技术选择的理由还不够清楚";
    if (design || difficult) return "项目涉及具体的工程难点，技术实现比应用价值更突出";
    return count(projects, "实际需求")
      ? "项目要解决的问题比较清楚，技术取舍和效果还不够突出"
      : "项目以功能介绍为主，实际用途和实现难度还不够清楚";
  }

  function research() {
    if (!papers.length) return "还没看到你如何设计实验、对照基线和验证结论";
    const contributions = count(papers, "个人贡献");
    const methods = count(papers, "研究方法");
    const experiments = count(papers, "实验设计", 1);
    if (!contributions)
      return methods || experiments
        ? "研究内容有具体描述，个人贡献还不够清楚"
        : "已有研究记录，研究方法和个人贡献还不够清楚";
    if (contributions < papers.length)
      return "部分研究写清了个人贡献，其他研究中的分工还不够明确";
    if (!methods) return "个人分工清楚，研究方法的特点还不够突出";
    if (experiments < papers.length)
      return "能看出个人贡献和研究思路，实验依据还有欠缺";
    return "个人贡献明确，研究方法和实验条件也有具体说明";
  }

  return { work: jobs(), project: project(), research: research() };
}
