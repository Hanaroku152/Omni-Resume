// Select one education record so that grades and school stay with the degree.
const levels = [
  { label: "博士", pattern: /博士(?!后)|\bPh\.?D\b/i },
  {
    label: "硕士",
    pattern:
      /硕士|专硕|学硕|硕研|研[一二三]|\b(?:Master(?:'s)?|M\.?Sc|MEng|MBA)\b/i,
  },
  {
    label: "研究生（层次未注明）",
    pattern: /研究生(?!会|考试|招生)/,
  },
  {
    label: "本科",
    pattern: /本科|学士|\b(?:Bachelor(?:'s)?|B\.?Sc|BEng)\b/i,
  },
  { label: "专科", pattern: /专科|大专|高职/ },
];
export function educationRecord(text: string) {
  const records: { text: string; index: number }[] = [];
  for (const raw of text.split(/[\n；;]/)) {
    const line = raw.trim();
    if (!line) continue;
    // An exchange or a visit at another institution is not a new degree.
    if (/(?:交换生|海外交换|交换学习|交换项目|交换研修|交换经历|访学|访问学生|exchange student|visiting student)/i.test(line) &&
        !/正式就读|攻读|获(?:得)?(?:硕士|学士|博士)学位|(?:本科|硕士|博士).{0,18}(?:期间|曾赴)/.test(line))continue;
    // Ignore prospective qualifications, including suffixes such as 硕士（拟录取）.
    if (
      /拟录取|待入学|尚未入学|申请中|未入学/.test(line) &&
      !/本科.*硕士|硕士.*博士/.test(line)
    )
      continue;
    const clean = line.split(
      /计划(?=.{0,15}(?:读|申请|考|赴|硕士|博士|研究生))|拟攻读|准备考|目标院校|意向|拟录取|申请(?:攻读|硕士|博士|研究生)|报考|考取|备考|考研|希望攻读|硕士生导师|博士生导师|硕士研究生入学考试/,
    )[0];
    const index = levels.findIndex((level) => level.pattern.test(clean));
    const last = records.at(-1);
    if (index < 0 && last && !/大学|学院|学校/.test(clean))
      last.text += " " + clean;
    else if (
      last?.index === -1 &&
      index >= 0 &&
      !/大学|学院|学校/.test(clean)
    ) {
      last.index = index;
      last.text += " " + clean;
    } else if (clean) records.push({ text: clean, index });
  }
  const best = records.sort(
    (a, b) =>
      (a.index < 0 ? levels.length : a.index) -
      (b.index < 0 ? levels.length : b.index),
  )[0];
  const source = best?.text || "";
  const level = levels[best?.index ?? -1];
  const studying =
    /在读|攻读|预计毕业|预计.*毕业|预毕业|至今|在学|目前就读|expected|present|candidate|研[一二三]|研修中|在校生/i.test(
      source,
    );
  return {
    source,
    degree: level ? level.label + (studying ? "在读" : "") : "",
  };
}

export function educationTake(
  source: string,
  degree: string,
  band: string,
  role: string,
) {
  // Do not lose a major placed after the GPA, or read a course as the major.
  const header = source
    .replace(
      /(?:GPA|绩点|(?:专业|年级)排名)\s*[:：]?\s*(?:前\s*)?\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)?[%％]?/gi,
      " ",
    )
    .split(/课程|主修课|辅修|获奖|竞赛|成绩|排名|绩点|GPA/i)[0];
  const majorLabel = header
    .replace(/[^ |｜，,]*?(?:大学|学院)(?!生)/g, " ")
    .match(
      /计算机(?:科学与技术|科学|技术)?|软件工程|人工智能|智能科学与技术|计算机应用技术|网络空间安全|信息安全|数据科学(?:与大数据技术)?|电子信息(?:工程)?|网络工程|通信工程|自动化|数学与应用数学|应用数学|统计学|微电子(?:科学与工程)?|集成电路(?:设计与集成系统)?|数字媒体技术|物联网工程|信息与计算科学|机器人工程|物理学|测控技术与仪器|环境工程|汉语言文学|历史学|(?<![方算])法学|会计学|金融学|工商管理|市场营销|土木工程|机械工程|临床医学|英语专业|Computer Science|Software Engineering|Data Science|Artificial Intelligence|Statistics|Mathematics/i,
    )?.[0];
  const major = majorLabel || "";
  const core = /计算机|软件工程|Computer Science|Software Engineering/i;
  const related =
    /网络空间安全|智能科学与技术|网络工程|信息安全|电子信息|通信工程|自动化|人工智能|数据科学|数学|统计|微电子|集成电路|数字媒体技术|物联网|信息与计算|机器人|物理|测控|Data Science|Artificial Intelligence|Statistics|Mathematics/i;
  const specialties: Record<string, RegExp> = {
    "Agent 开发":
      /智能科学与技术|人工智能|数据科学|Artificial Intelligence|Data Science/i,
    后端开发: /网络空间安全|网络工程|信息安全|物联网/,
    前端开发: /数字媒体技术/,
    "AI Infra": /微电子|集成电路|电子信息|通信工程|网络工程|自动化/,
    推荐算法:
      /数学|统计|智能科学与技术|人工智能|数据科学|信息与计算|Statistics|Mathematics|Artificial Intelligence|Data Science/i,
    测试开发: /网络空间安全|测控|自动化|信息安全|网络工程/,
    大模型算法:
      /数学|统计|智能科学与技术|人工智能|数据科学|信息与计算|Statistics|Mathematics|Artificial Intelligence|Data Science/i,
    嵌入式开发: /电子信息|通信工程|自动化|微电子|物联网/,
  };
  const direct = core.test(major) || specialties[role]?.test(major);
  const rated = !!role && role !== "科研岗位";
  const school =
    band === "C9" || band === "QS 前 50"
      ? "院校背景顶尖"
      : band === "985"
        ? /清华大学|北京大学/.test(header)
          ? "院校背景顶尖"
          : "院校背景很强"
        : band === "重点院校" ||
            band === "QS 前 200" ||
            band === "211" ||
            band === "双一流"
          ? "院校背景有优势"
          : "";
  const opening = school || (/硕士|博士/.test(degree) ? "学历背景有优势" : "");
  let fit = "";
  if (!majorLabel) fit = "专业信息有限，暂时难判断是否对口";
  else if (!role || role === "科研岗位") fit = "专业是否对口还要看具体岗位要求";
  else {
    fit = direct
      ? "所学专业与" + role + "很对口"
      : related.test(major)
        ? "所学专业与" + role + "有一定关联"
        : "所学专业与" + role + "的直接关联较弱";
  }
  return {
    majorLabel,
    rated,
    points: !major ? 17 : direct ? 35 : related.test(major) ? 27 : 17,
    summary: opening
      ? opening + (fit.endsWith("较弱") ? "，但" : "，") + fit
      : fit,
  };
}
