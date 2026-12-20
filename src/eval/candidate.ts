import type { Target } from "./profiles";
import { educationRecord } from "./education";
export interface PlanningOptions {
  graduation?: string;
  availability?: "limited" | "long" | "";
  statedGraduation?: string;
}

const monthPattern = /^20\d{2}-(0[1-9]|1[0-2])$/;
const pad = (n: number) => String(n).padStart(2, "0");

function explicitMonth(source: string) {
  const clean = source.replace(/\s+/g, "");
  const match =
    clean.match(
      /(?:预计毕业(?:时间)?[：:]?|20\d{2}[年./-](?:1[0-2]|0?[1-9])月?(?:至|到|[-—–~～]+))(20\d{2})[年./-](1[0-2]|0?[1-9])月?(?!\d)/,
    ) ?? clean.match(/(20\d{2})[年./-](1[0-2]|0?[1-9])月?(?:预计)?毕业/);
  return match ? match[1] + "-" + pad(Number(match[2])) : "";
}

// Only use the selected education record. June is an internal planning
// checkpoint for year-only cohorts, not a claimed graduation month.
function cohortMonth(source: string) {
  const text = source.normalize("NFKC").replace(/\s/g, "")
    .replace(/(?<!\d)([12]\d|3\d)级(?=本科|学士|硕士|博士)/g,"20$1级")
    // A masked month preserves the cohort, never an exact graduation date.
    .replace(/(20\d{2})[./年](?:0X|XX)月?(?![\da-z])/gi, "$1");
  const end = text.match(/(?:预计毕业(?:时间|日期)?|毕业时间|毕业日期)[:：]?(20\d{2})(?![\d./-]|年\d)|(?<!\d)(20\d{2})(?:届|年(?:预计)?毕业)|20\d{2}(?:[年./-]\d{1,2}月?)?(?:至|到|[-—–~～]+)(20\d{2})(?![\d./-]|年\d)/);
  if (end) return (end[1] || end[2] || end[3]) + "-06";
  if (/毕业|结业|休学|延期|延毕|肄业|专升本|第二学士|本硕|本博|联合培养|交换生|退学/.test(text)) return "";
  const duration = text.match(/(?:学制[:：]?([二三四五六2-6])年|([二三四五六2-6])年制)/);
  const digit = duration?.[1] || duration?.[2];
  const bachelor = /本科|学士|bachelor|B\.?Sc\b|BEng\b/i.test(text) && !/硕士|博士|研究生/.test(text);
  const years = digit ? Number(digit) || "零一二三四五六".indexOf(digit)
    : bachelor && !/临床医学|口腔医学|建筑学|中医学|医学学士/.test(text) ? 4 : 0;
  if (!years) return "";
  const starts = new Set(Array.from(text.matchAll(
    /(?:入学(?:时间|日期|年份)?|入校)[:：]?(20\d{2})(?!\d)|(?<!\d)(20\d{2})(?:年?级|(?:年(?:\d{1,2}月)?|[./-]\d{1,2})?(?:入学|入校)|(?:[年./-](?:1[0-2]|0?[1-9])月?|年)?(?:[-—–~～]*至今|[-—–~～]+(?:在读|现在|present)))/gi,
  ), m=>Number(m[1] || m[2])));
  if (starts.size !== 1) return "";
  return ([...starts][0] + years) + "-06";
}

export function graduationMonth(source: string) {
  return explicitMonth(source) || cohortMonth(source);
}

// Read only explicit availability. A previous internship is not a future commitment.
export function resumePlanning(lines: Iterable<string>): PlanningOptions {
  const text = Array.from(lines).join("\n").replace(/[ 	]/g, "");
  const stated = new Set(
    Array.from(
      text.matchAll(
        /(?:预计毕业(?:时间|日期)?|毕业时间|毕业日期)[：:]?(20\d{2})[年./-](1[0-2]|0?[1-9])月?(?!\d)|(20\d{2})[年./-](1[0-2]|0?[1-9])月?预计毕业/g,
      ),
      (m) => (m[1] || m[3]) + "-" + pad(Number(m[2] || m[4])),
    ),
  );
  const limited =
    /(?:近期|目前|暂时|现阶段)(?:仅能|只能|仅可)(?:准备)?(?:投递|面试)|(?:近期|目前|暂时)(?:无法|不能)实习/.test(
      text,
    );
  const long =
    /(?<!不|未|无|暂不|是否|无法|曾|要求)(?:可|可以|能)(?:连续|持续)?实习(?:至少|不少于)?(?:半年|(?:[3-9]|1[0-2]|[三四五六七八九十])个?月)(?!以内|以下)/.test(
      text,
    );
  return {
    statedGraduation: stated.size === 1 ? [...stated][0] : undefined,
    availability: limited === long ? "" : long ? "long" : "limited",
  };
}

// Planning checkpoints, not claims about openings or employer deadlines.
function recruiting(
  stage: string,
  year: number,
  month: number,
  left: number | null,
) {
  const slot = (label: string, now: string, later: string, room = false) => ({
    label,
    now,
    later,
    room,
  });
  if (stage === "转岗")
    return slot("转岗准备",
      "找一份目标岗位说明，区分能沿用的经验和需要重新证明的职责。",
      "用面试反馈核对能力缺口，再决定补做验证还是调整目标岗位。");
  if (!stage.endsWith("实习") && stage !== "应届校招")
    return slot("求职准备",
      "对照目标职级的职责范围，选一段能讲清个人决策和结果的经历。",
      "按面试反馈调整投递范围，重点确认岗位的负责边界和交付要求。");
  if (left !== null && left < 0)
    return slot(
      "核对毕业资格",
      "毕业月份已过，先核对岗位接受的毕业批次和在校要求。",
      "同步关注接受往届生的岗位，按实际工作经历准备面试。",
    );
  if (
    stage.endsWith("实习") &&
    left !== null &&
    (left <= 3 ||
      (stage === "暑期实习" && left < (month <= 8 ? 7 : 19) - month + 1))
  )
    return slot(
      "先核对在校要求",
      "毕业时间接近或早于实习期，先确认能否在校完成实习，同步查看应届全职岗位。",
      "跟进全职岗位面试和补录，避免为新增实习推迟投递。",
    );
  if (stage === "暑期实习") {
    if (month >= 9 || month <= 2) {
      const spring = year + Number(month >= 9);
      return slot(
        "暑期实习准备期",
        "整理可投版本，关注提前批，岗位开放即可投递。",
        spring + " 年 3 月前后重点跟进暑期岗位，留出笔试和面试时间。",
        month >= 9 && month <= 12,
      );
    }
    if (month <= 4)
      return slot(
        "暑期集中投递期",
        "先投已开放的暑期岗位，按截止时间排笔面试。",
        "跟进面试和补录，确认到岗周期与团队任务。",
      );
    if (month <= 6)
      return slot(
        "暑期补投期",
        "优先查仍接受投递的岗位，尽早确认到岗日期。",
        "拿到机会后确认交付范围，未匹配时同步看日常实习。",
      );
    return slot(
      "暑期实践期",
      "核对剩余实习时间，优先找能在此期间验收的任务。",
      "整理个人交付和反馈，按毕业批次关注秋招或下一轮实习。",
    );
  }
  if (stage === "应届校招" || (left !== null && left <= 12)) {
    if (left !== null && (left > 24 || (left > 18 && month < 8)))
      return slot(
        "校招前积累期",
        "先核实目标岗位接受的毕业年份，积累对口经历。",
        "进入毕业前一年时再核对秋招安排。",
        true,
      );
    if (left !== null && left > 12 && month >= 8)
      return slot(
        "下一届校招准备期",
        "先确认可参加的校招批次，避免误投本届岗位。",
        year + 1 + " 年关注秋招提前批，8–10 月重点跟进投递。",
        true,
      );
    if (left !== null && left <= 12 - month && month >= 7)
      return slot(
        "毕业前投递",
        "优先确认毕业批次和入职时间，直接投匹配的全职岗位。",
        "跟进面试与补录，确认入职安排。",
      );
    if (month <= 6 && (left === null || left <= 6))
      return slot(
        "春招与补录",
        "优先查看接受本届毕业生的岗位，边投边复盘。",
        "跟进补录与入职安排，不等新项目完成再投。",
      );
    if (month <= 7)
      return slot(
        "秋招准备期",
        "准备项目复盘，关注校招提前批。",
        year + " 年 8–10 月集中跟进秋招，按企业截止日期安排投递。",
        month <= 4,
      );
    if (month <= 10)
      return slot(
        "秋招集中投递期",
        "按截止日期投递，优先准备已有项目的技术追问。",
        "跟进补录和面试反馈，必要时扩大岗位范围。",
      );
    return slot(
      "秋招后期",
      "跟进未结束的流程和补录，整理面试中反复出现的问题。",
      year + 1 + " 年春招前更新材料，关注接受本届毕业生的岗位。",
    );
  }
  return slot(
    "日常实习",
    "先核对每周到岗天数、连续实习时长和课程安排。",
    "优先选择能在可用时间内独立交付并拿到反馈的任务。",
    true,
  );
}

export function candidateProfile(
  target: Target,
  source: string,
  options: PlanningOptions = {},
  date = new Date(),
) {
  const education = educationRecord(source).source;
  const { stage } = target;
  const campus = stage.endsWith("实习") || stage === "应届校招";
  const year = date.getFullYear(),
    month = date.getMonth() + 1;
  const manual = monthPattern.test(options.graduation || "")
    ? options.graduation
    : "";
  const exact = manual || options.statedGraduation || explicitMonth(education);
  const graduation = campus
    ? exact || cohortMonth(education)
    : "";
  const [gy, gm] = graduation.split("-").map(Number);
  const left = graduation ? (gy - year) * 12 + gm - month : null;
  // Reserve a month for applications and onboarding, then three for delivery.
  // March and August are planning checkpoints, never employer deadlines.
  const spring = year + Number(month >= 9);
  const toSpring = (spring - year) * 12 + 3 - month;
  const summerCycle =
    stage === "暑期实习" ||
    (stage === "日常实习" &&
      left !== null &&
      left - toSpring >= 5 &&
      left - toSpring <= 20);
  const schedule = recruiting(
    summerCycle
      ? "暑期实习"
      : stage === "日常实习" && left !== null && left > 3 && left <= 12
        ? "应届校招"
        : stage,
    year,
    month,
    left,
  );
  const until = summerCycle
    ? toSpring
    : schedule.label === "秋招准备期"
      ? 8 - month
      : null;
  const runway =
    until === null || until > 4 || (until === 4 && date.getDate() === 1);
  if (schedule.room && !runway) {
    schedule.room = false;
    schedule.now = summerCycle ? "先整理已有成果，关注提前批，岗位开放即可投递。" : "按 8 月秋招投递倒排，留给入职和交付的时间不足四个月。先整理已有成果，岗位开放即可投递。";
  }
  if (stage==="日常实习" && summerCycle && schedule.label.startsWith("暑期")) {
    schedule.now = "先核对日常岗位的到岗天数和连续实习要求，给暑期投递留出时间。";
    if (month>=5 && month<=8)
      schedule.now = "按能连续到岗的时间筛选日常岗位，核实团队的最短实习周期。";
  }
  if (stage==="日常实习" && !summerCycle && left!=null && left>3 && left<=12) {
    schedule.now = "先确认日常岗位是否接受本届毕业生、能否满足到岗周期。"+schedule.now;
  }
  const limited = campus && options.availability === "limited";
  const room = schedule.room && !limited;
  if (limited && schedule.label === "日常实习") {
    schedule.now = "近期先按已有经历整理投递材料，列出最可能被追问的技术决策。";
    schedule.later = "结合面试反馈调整准备重点，能到岗后再确认岗位安排。";
  }
  return {
    ...(stage==="暑期实习" && graduation && schedule.label==="暑期实习准备期" ? {summerSpring: spring} : {}),
    asOf: year + "-" + pad(month) + "-" + pad(date.getDate()),
    campus,
    graduation,
    ...(!exact && graduation ? { estimated: true } : {}),
    manual: !!manual,
    limited,
    room,
    schedule,
    available: campus && options.availability === "long",
  };
}
export type CandidateProfile = ReturnType<typeof candidateProfile>;
