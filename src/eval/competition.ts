import { overview } from "./overview";
import { entryReview } from "./entryReview";
import { pointRole, projectScope } from "./structure";
import { assessWork, workScore, type WorkRecord } from "./experience";
import { abilityScale, performanceScore } from "./abilityScale";
import { portrait } from "./portrait";
import { standing } from "./standing";
import { paperSignals } from "./research";
import { profiles } from "./profiles";
import { educationRecord, educationTake } from "./education";
import { strategy } from "./strategy";
import { writing } from "./writing";
import { improvement } from "./improvement";
import { grade } from "./grade";
import { asserted, comparisonEvidence } from "./claims";
import { assessAbilities, directionTarget, directionCoverage, type Evaluation, type Facts } from "./engine";
import { weightsFor, schoolBands } from "./competitionPolicy";

const round = (v: number) => Math.round(v * 10) / 10;
type Line = {
  name: string;
  max: number;
  earned: number;
  reason: string;
  summary?: string;
  majorLabel?: string;
  overallStar?: boolean;
  quote?: string;
  parts?: Line[];
  entry?: number;
  work?: WorkRecord;
};
function row(
  name: string,
  max: number,
  earned: number,
  reason: string,
  quote?: string,
  parts?: Line[],
): Line {
  return {
    name,
    max,
    earned: round(Math.min(max, earned)),
    reason,
    quote,
    parts,
  };
}
function sum<K extends "max" | "earned">(rows: Record<K, number>[], key: K) {
  return round(rows.reduce((s, x) => s + x[key], 0));
}
function scale(lines: Line[], max: number) {
  const den = sum(lines, "max");
  if (!den) return lines;
  // Give equal weights equal displayed maxima. Carry rounding only within partial credits.
  const unit = max / den;
  const precision = 10;
  const limits = lines.map((l) => Math.floor(l.max * unit * precision + 1e-7));
  const order = lines
    .map((l, i) => ({ i, f: l.max * unit * precision - limits[i] }))
    .sort((a, b) => b.f - a.f);
  for (const { i } of order.slice(
    0,
    Math.round(max * precision) - limits.reduce((a, b) => a + b, 0),
  ))
    limits[i]++;
  const points = lines.map((l, i) =>
    l.earned === l.max
      ? limits[i]
      : Math.min(limits[i], Math.round(l.earned * unit * precision)),
  );
  return lines.map((l, i) => ({
    ...l,
    max: limits[i] / precision,
    earned: points[i] / precision,
  }));
}
export function normalizedTotal(
  groups: { earned: number }[],
  denominator: number,
) {
  const tenths = groups.reduce((s, g) => s + Math.round(g.earned * 10), 0);
  return Math.round((tenths * 10) / denominator);
}

export function compositeScore(core: number, bonus: number) {
  return round(core + bonus);
}

// Leave room for additional deliveries above 100, including in projected scores.
function conversion(label: string, score: number, ceiling: number) {
  if (ceiling === 100) return score;
  if (label !== "实习与工作" || score <= 110) return performanceScore(score);
  return Math.min(100, 96 + (score - 110) * 0.1);
}

function credit(weight: number, score: number, ceiling: number, label: string) {
  return round(weight * conversion(label, score, ceiling) / 100);
}

export function scoreReport(r: Evaluation, f: Facts, incomplete = false) {
  const base = grade(r, incomplete);
  const weights = weightsFor(r.target);
  const ability = abilityScale(f);
  const papers: Line[] = [];

  // Evaluate each direction on its own. The supplied JD belongs to the primary role.
  const roles = r.target.roles.length ? r.target.roles : [""];
  const directions = roles.map((name, index) => {
    const target = directionTarget(r.target, index);
    const abilities = assessAbilities(f, target).filter(a=>a.weight>0);
    const byJD = target.needs.length > 0;
    const parts = abilities.map(a=>row(a.name, a.weight * 100, a.level * a.weight * 100,
      a.label, a.excerpt || a.quote));
    const fit = parts.length ? [row(byJD ? "必备要求" : "方向实践", sum(parts,"max"),
      sum(parts,"earned"), byJD ? "自定义岗位按必备要求评估" : "按方向核心实践评估", undefined, parts)] : [];
    const coverage = f.entries.length ? directionCoverage(abilities) : null;
    return { name, abilities, fit, coverage, available: !!parts.length, byJD };
  });
  const primary = directions[0];
  const mainReview = { ...r, target: {...r.target, roles:r.target.roles.slice(0,1)}, abilities:primary.abilities };
  const groups: {
    label: string;
    ceiling: number;
    weight: number;
    earned: number;
    score: number | null;
    lines: Line[];
    adjustment: number;
    conversion: number;
    tip: string;
    ids: string[];
  }[] = [];
  function group(
    label: string,
    lines: Line[],
    tip: string,
    ids: string[] = [],
    skip = false,
  ) {
    const max = skip ? 0 : weights[groups.length];
    const normalized = scale(lines, max);
    const ceiling = groups.length >= 4 ? 100 : 150;
    const baseScore = max
      ? Math.round((sum(lines, "earned") * 100) / (sum(lines, "max") || 1))
      : 0;
    const score = !max
      ? null
      : label === "实习与工作"
        ? workScore(
            lines.flatMap((l) => (l.work ? [l.work] : [])),
            r.target.stage,
          )
        : groups.length === 4 ? primary.coverage : ability(label, baseScore, lines);
    const earned = score == null ? 0 : credit(max, score, ceiling, label);
    groups.push({
      label,
      ceiling,
      weight: max,
      earned,
      score,
      lines: normalized,
      conversion:
        score == null
          ? 0
          : round(conversion(label, score, ceiling)),
      adjustment: round(earned - sum(normalized, "earned")),
      tip,
      ids,
    });
  }
  const work: Line[] = [],
    projects: Line[] = [],
    oss: Line[] = [];
  const seen = new Set<string>();
  f.entries.forEach((e, i) => {
    const text = e.points
      .filter((p) => pointRole(p) === "正文")
      .map(asserted)
      .join("。");
    const key =
      r.kinds[i] === "工作实践"
        ? text.replace(/\s/g, "").replace(/\d+(?:\.\d+)?/g, "#")
        : text.replace(/\s/g, "");
    if (!key || seen.has(key)) return;
    seen.add(key);
    const title = e.title.split(/[｜|]/)[0].trim() || "经历 " + (i + 1);
    const kind = r.kinds[i];
    const signals = (ids: string[]) =>
      r.checks.filter(
        (c) =>
          c.entry === i &&
          ids.includes(c.id) &&
          !["unknown", "na"].includes(c.state),
      );
    const rate = (...ids: string[]) => {
      const cs = signals(ids);
      return cs.length
        ? cs.reduce(
            (s, c) =>
              s + (c.state === "pass" ? 1 : c.state === "partial" ? 0.5 : 0),
            0,
          ) / cs.length
        : 0;
    };
    const sample = (...ids: string[]) =>
      signals(ids).find((c) => c.quote)?.quote;
    const agency = rate("B1", "M6"),
      method = rate("B3", "B4", "M1"),
      result = rate("C1", "C2", "C3", "C4", "M2");
    const solo = kind === "项目" && projectScope(e) === "solo";
    const lead = solo || /主导|牵头|负责人|独立(?:设计|开发|完成)/.test(text);
    const trade = /改为|取舍|替代|对比|权衡|回退|改用|瓶颈|避免|相比|根因/.test(
      text,
    );
    const depth = [
      /并发|分布式|跨端|多实例|高峰|扇出/,
      /一致性|幂等|冲突|补偿|重试|恢复|容错|回滚/,
      /调度|编排|多阶段|异步|分片|分桶|解耦|队列/,
      /评测|压测|基准|召回|蒸馏|微调|训练|实验/,
    ].filter((re) => re.test(text)).length;
    const tested =
      /压测|同房间.{0,24}连接|回归测试|故障注入|验收|对照组|实测|测试集|逐题标注|A\s*\/\s*B/i.test(
        text,
      );
    const live = /上线(?!前|计划|准备|流程)|投产|日活|日均|团队使用|真实用户|生产环境|落地至/.test(
      text,
    );
    const action = rate("B1") === 1 || /负责|设计|实现|重构|开发/.test(text);
    const decision = /取舍|权衡|替代|放弃|改为|对比|相比|改用/.test(text);
    const context = rate("B2") === 1;
    const owned = lead || (action && decision && context);
    const responsibility = solo && rate("B1") === 1 ? 1 : agency * (owned ? 1 : action ? 0.8 : 0.5);
    const independent =
      action && (trade || /定位|复现|修复|迭代|回归/.test(text));
    const complexity =
      method *
      Math.min(
        1,
        0.35 +
          0.15 * Math.min(depth, 2) +
          (independent ? 0.2 : 0) +
          (independent && (tested || live) ? 0.15 : 0),
      );
    const comparison = e.points.some(p=>pointRole(p)==="正文" && comparisonEvidence(p).comparable) ||
      /(?:由|从).{0,18}\d.{0,10}(?:降至|提升至|提高至|缩短至|到)|对照组|故障注入|回归用例|基准测试|A\s*\/\s*B/i.test(
        text,
      );
    const delivery = result * (comparison || tested || live ? 1 : 0.65);
    const pr = /(?:\bPR\s*#?\d+|\/pull\/\d+)/i.test(text);
    const community = kind === "开源贡献" || /社区贡献|开源贡献/.test(e.title);
    const personal = /个人开源|开源项目|github\.com|[0-9]+\+?\s*stars/i.test(
      e.heading || e.title,
    );
    if (kind === "科研论文") {
      const signal = paperSignals(
        e,
        r.abilities.some((a) => a.entry === i && a.level >= 0.75),
      );
      const parts = signal.parts.map((args) => row(...args));
      papers.push(
        row(title, 100, sum(parts, "earned"), signal.status, undefined, parts),
      );
      return;
    }
    if (kind === "工作实践") {
      const record = { ...assessWork(e, r), entry: i };
      work.push({
        ...row(title, 100, record.merit, record.summary, undefined, [
          row(
            "个人贡献",
            15,
            record.owned ? 15 : record.merit ? 10 : 0,
            record.type,
          ),
          row("岗位相关性", 25, record.match, record.summary),
          row("技术难度", 15, record.depth, record.team || "具体职责"),
        ]),
        entry: i,
        work: record,
      });
    } else if (!community) {
      const parts = [
        row(
          "实际需求",
          3,
          3 * rate("B2"),
          "说明使用者或具体问题",
          sample("B2"),
        ),
        row(
          "技术难度",
          5,
          5 * complexity,
          "结合实现步骤和独立工程难点",
          sample("B3", "M1"),
        ),
        row(
          "架构取舍",
          4,
          4 * method * (trade ? 1 : 0.5),
          trade ? "有方案变更或约束" : "可以补充为什么选择当前方案",
          sample("M1", "B4"),
        ),
        row(
          "独立完成度",
          3,
          3 * responsibility,
          solo && action ? "个人项目有具体实现记录" : owned ? "明确说明责任范围" : "看具体做法和方案选择",
          sample("B1"),
        ),
        row(
          "测试验证",
          3,
          3 * delivery,
          tested ? "有实际验证场景" : "保留可复核的输入与结果",
          sample("C1", "C3"),
        ),
        row(
          "使用价值",
          2,
          live ? 2 : tested ? 1 : 0,
          live ? "有实际使用线索" : "尚缺真实使用规模或用户反馈",
        ),
      ];
      projects.push(
        row(
          title,
          20,
          sum(parts, "earned"),
          "需求、实现和验证",
          undefined,
          parts,
        ),
      );
      projects[projects.length - 1].entry = i;
    }
    if (community || personal || pr) {
      const merged = /(?:已合并|被采纳|合入主干|已被接受|\bmerged\b)/i.test(
        text.replace(
          /(?:尚未|未|没有|未被|待|等待|not )合并|未被采纳|not (?:yet )?merged|unmerged|未合入主干|未被接受/gi,
          "",
        ),
      );
      const sustained = /持续维护|长期维护|维护者|maintainer|多个版本/i.test(
        text + e.title,
      );
      const stars = (e.heading || e.title).match(
        /(\d+(?:\.\d+)?)\s*([kK]?)\+?\s*stars/i,
      );
      const count = stars ? Number(stars[1]) * (stars[2] ? 1000 : 1) : 0;
      const contextual = community || (pr && !personal);
      const parts = [
        row(
          "技术贡献",
          contextual ? 4 : 0,
          contextual
            ? /拼写|错别字|typo|仅修改文档/i.test(text)
              ? 1
              : /核心模块|架构重构|核心功能/.test(text)
                ? 4
                : /修复|优化|实现|新增|修正|重构|解决|补齐|兼容|fix(?:ed)?\b|implement(?:ed)?\b/i.test(
                      text,
                    )
                  ? 3
                  : /测试|适配/.test(text)
                    ? 2
                    : /文档|拼写/.test(text)
                      ? 1
                      : 0
            : 0,
          contextual ? "按实际改动判断" : "实现已计入项目，不重复计分",
          sample("B1"),
        ),
        row(
          "采纳与影响",
          2,
          merged ? 2 : pr ? 1 : 0,
          merged
            ? "简历注明已采纳，未联网核实"
            : pr
              ? "有 PR 编号，未确认合并"
              : "暂无采纳记录",
        ),
        row(
          "社区影响",
          2,
          count >= 10000
            ? 2
            : count >= 1000
              ? 1.5
              : count >= 100
                ? 1
                : count > 0
                  ? 0.5
                  : 0,
          stars ? stars[0] + " · 简历自述" : "未提供社区使用信息",
        ),
        row(
          "维护与持续性",
          2,
          sustained ? 2 : new Set(text.match(/#\d+/g)).size > 1 ? 1 : 0,
          sustained ? "有持续维护表述" : "多个提交不等于长期维护",
        ),
      ];
      oss.push(
        row(
          title,
          10,
          sum(parts, "earned"),
          personal && !contextual ? "仅计社区影响与维护" : "按简历自述核对",
          undefined,
          parts,
        ),
      );
    }
  });

  const ranked = (items: Line[]) =>
    items.sort((a, b) => b.earned / b.max - a.earned / a.max);
  const jobs = ranked(work).slice(0, 3);
  const best = ranked(projects).slice(0, 2);
  // Writing advice only. Compare each project on its own so a strong internship
  // cannot hide the skills demonstrated by a project.
  const projectFocus = projects.length > 2 ? directions.flatMap(({name}, index) => {
    const target = directionTarget(r.target, index);
    const candidates = projects.flatMap(p => {
      if (p.entry == null || !p.earned) return [];
      const abilities = assessAbilities({...f, entries:[f.entries[p.entry]], skills:""}, target)
        .filter(a => a.level >= .75 && a.weight > 0);
      return [{entry:p.entry, skills:abilities.map(a=>a.name), quality:p.earned}];
    });
    const picked: {entry:number; skills:string[]}[] = [];
    const covered = new Set<string>();
    while (picked.length < 2) {
      const ranked = candidates.map(c=>({...c, extra:c.skills.filter(skill=>!covered.has(skill))}))
        .filter(c=>c.extra.length && !picked.some(p=>p.entry===c.entry))
        .sort((a,b)=>b.extra.length-a.extra.length || b.quality-a.quality);
      const next = ranked[0];
      if (!next) break;
      picked.push({entry:next.entry, skills:next.extra});
      next.extra.forEach(s=>covered.add(s));
    }
    return picked.length ? [{name,picked}] : [];
  }) : [];
  const records = jobs.flatMap((j) => (j.work ? [j.work] : []));
  // Only internship applicants without substantive work use a project-only portfolio.
  const firstPlacement = r.target.stage.endsWith("实习") && !records.some(w=>w.merit > 0);
  if (firstPlacement) {
    weights[1] += weights[0];
    weights[0] = 0;
  }
  const pool = weights[0] + weights[1];
  const stageWeight = weights[0];
  // Transfer only toward demonstrated work. Freeze this split across all scenarios.
  const strength = records.reduce(
    (sum, w) =>
      sum +
      (w.relevant && w.match >= 14 && w.quality >= 25
        ? (Number(w.owned) + Number(w.measured) + Number(w.live)) / 3
        : 0),
    0,
  );
  const projectLevel = (best[0]?.earned ?? 0) / 20;
  const workLevel = workScore(records, r.target.stage);
  if (
    stageWeight &&
    strength &&
    conversion("实习与工作", workLevel, 150) > projectLevel * 100
  ) {
    // Keep the original split for one role. Two and three full deliveries unlock more room.
    const second = Math.min(1, Math.max(0, strength - 1));
    const third = Math.max(0, strength - 2);
    const share = 2 / 3 + second / 12 + third / 20;
    const room = Math.max(0, Math.round(pool * share) - stageWeight);
    const shift = Math.round(
      room * Math.min(1, strength / 2) * Math.min(1, (1 - projectLevel) * 4),
    );
    weights[0] += shift;
    weights[1] -= shift;
  }
  const splitReason =
    firstPlacement ? "未识别到实习或工作内容，按项目评估实践经历。" : weights[0] === stageWeight
      ? "按求职阶段和方向分配。"
      : "根据对口职责、验证和实际交付，工作权重从 " +
        stageWeight +
        " 调至 " +
        weights[0] +
        "，项目从 " +
        (pool - stageWeight) +
        " 调至 " +
        weights[1] +
        "。";
  group(
    "实习与工作",
    jobs,
    "结合实习岗位、项目职责和真实交付，评估经历与目标方向的关系。",
    ["B1", "M6"],
  );
  const topPaper = ranked(papers)[0];
  if (best.length === 2)
    best.forEach((p, i) => {
      p.reason = "项目原分 " + p.earned + " / 20";
      p.max = i ? 6 : 14;
      p.earned = round((p.earned * p.max) / 20);
    });
  group(
    "项目质量",
    best,
    "取最有说服力的一至两个项目。两项按 7∶3 加权，重点看方案取舍和验证。",
    ["B2", "B3", "B4", "M1"],
  );

  const {
    source: education,
    degree,
    points,
  } = educationRecord(f.education ?? "");
  const band = schoolBands.find(([re]) => re.test(education));

  const major = education.match(
    /计算机(?:科学与技术)?|软件工程|人工智能|信息安全|数据科学|电子信息|网络工程|通信工程|自动化|数学与应用数学|统计学/,
  );
  const tech = r.target.roles.some((role) => Object.hasOwn(profiles, role));
  const performance = education.match(
    /(?:GPA|绩点|排名|专业前)\s*[:：]?\s*\d+(?:\.\d+)?%?/i,
  );
  const edu = [
    row(
      "院校背景",
      band && r.target.school !== false ? 4 : 0,
      band?.[2] ?? 0,
      r.target.school === false
        ? "已关闭"
        : band
          ? band[1] + " · 参考档位"
          : "未识别档位，不推断学校层次",
    ),
    row(
      "专业相关性",
      tech ? 2 : 0,
      major ? 2 : 0,
      tech ? (major?.[0] ?? "未见相关专业说明") : "自定义方向不推断专业相关性",
    ),
    row("学历", 1, degree ? (points + 25) / 45 : 0, degree || "未识别学历"),
    ...(performance ? [row("学业表现", 1, 1, performance[0])] : []),
  ];
  const primaryRole = r.target.roles[0];
  Object.assign(edu[1], educationTake(
    education, degree, r.target.school === false ? "" : band?.[1] ?? "",
    Object.hasOwn(profiles, primaryRole) ? primaryRole : "",
  ));
  group(
    "教育背景",
    edu,
    "只核对教育栏内的信息。未知院校不降档，可在设置中关闭院校分。",
    [],
    !education.trim(),
  );
  // Paper evidence is already weighted on the radar for research-oriented roles.
  const portfolio = /产品|设计|运营|市场|策划|内容|用户研究/.test(
    r.target.roles[0] || "",
  );
  const caps = weights[3]
    ? { 开源贡献: 20, 科研论文: 0, 竞赛荣誉: 14, 独立产品: 10, 其他成就: 6 }
    : portfolio
      ? { 开源贡献: 8, 科研论文: 8, 竞赛荣誉: 10, 独立产品: 18, 其他成就: 6 }
      : { 开源贡献: 18, 科研论文: 12, 竞赛荣誉: 10, 独立产品: 6, 其他成就: 4 };
  const awards = (f.awards ?? "")
    .split("\n")
    .filter(
      (s) =>
        !/计划|未获|未拿到|目标|争取|20XX|X\s*等奖|某高校|填写/i.test(s) &&
        /等奖|金奖|银奖|铜奖|奖学金|冠军|亚军|优秀奖/.test(s),
    );
  const prizes = [...new Set(awards.map((s) => s.trim()))].map((s) => {
    const high = /一等|金奖|冠军/.test(s);
    const pts = /国际|世界/.test(s)
      ? high
        ? 30
        : 20
      : /全国|国家级/.test(s)
        ? high
          ? 12
          : 9
        : /省级|省赛|区域赛/.test(s)
          ? high
            ? 6
            : 4
          : 2;
    const shared = /成员|团队|队员/.test(s) && !/负责|独立|主导|队长/.test(s);
    return row(
      "竞赛或荣誉",
      30,
      shared ? pts * 0.75 : pts,
      shared ? "团队获奖，未单独认定个人技术贡献" : "竞赛与荣誉",
      s,
    );
  });
  const prizePoints = Math.min(
    30,
    ranked(prizes).reduce((s, p, i) => s + p.earned / 2 ** i, 0),
  );
  group(
    "科研论文",
    topPaper ? [topPaper] : [],
    "结合发表状态、个人贡献和实验依据。",
  );
  const extras: Line[] = [];
  function aggregateOpenSource(oss: Line[]) {
    const contributions = oss
      .filter((c) => c.earned > 0)
      .map((c) => {
        const [tech, acceptance, stars, maintenance] = c.parts!.map(
          (p) => p.earned,
        );
        const accepted = acceptance === 2;
        const sustained = maintenance === 2;
        // Repository reach is not the contributor's impact.
        const owner = c.parts![0].max === 0;
        const points = owner
          ? Math.min(8, stars * 2 + (sustained ? 4 : 0))
          : accepted
            ? (tech <= 1 ? 2 : tech === 2 ? 4 : tech === 3 ? 6 : 7) +
              (sustained && tech >= 3
                ? 5
                : maintenance === 1 && tech >= 3
                  ? 1
                  : 0)
            : acceptance
              ? Math.max(1, tech)
              : Math.min(2, tech);
        return { ...c, max: 18, earned: points };
      })
      .filter((c) => c.earned > 0)
      .sort((a, b) => b.earned - a.earned)
      .filter(
        (c, i, arr) =>
          arr.findIndex(
            (v) => v.name.toLowerCase() === c.name.toLowerCase(),
          ) === i,
      )
      .slice(0, 3);
    if (contributions.length) {
      const accepted = contributions.filter((c) => c.parts![1].earned === 2);
      const ceiling = accepted.some((c) => c.earned >= 11)
        ? 18
        : accepted.length
          ? 10
          : 8;
      const combined = contributions.reduce(
        (s, c, i) => s + c.earned / 2 ** i,
        0,
      );
      return row(
        "开源贡献",
        caps.开源贡献,
        (caps.开源贡献 * Math.min(ceiling, combined)) / 18,
        "按贡献强度递减累计，仓库热度不代表个人贡献",
        undefined,
        contributions,
      );
    }
  }
  const openSource = aggregateOpenSource(oss);
  const contributions = openSource?.parts ?? [];
  if (openSource) extras.push(openSource);
  if (prizePoints)
    extras.push(
      row(
        "竞赛荣誉",
        caps.竞赛荣誉,
        (caps.竞赛荣誉 * prizePoints) / 30,
        "按赛事范围和个人分工计分",
        undefined,
        prizes,
      ),
    );
  if (caps.科研论文 && topPaper?.earned) {
    const status = topPaper.parts![0].earned;
    const limit = status === 20 ? 100 : status >= 18 ? 90 : status ? 50 : 25;
    extras.push(
      row(
        "科研论文",
        caps.科研论文,
        (caps.科研论文 * Math.min(limit, topPaper.earned)) / 100,
        topPaper.reason,
        undefined,
        [topPaper],
      ),
    );
  }
  const distinctions = (f.distinctions ?? []).filter(
    (t) =>
      !/计划|准备|拟申请|未获|尚未|未授权|待授权|未发表|示例|填写|20XX|目标|预计/.test(
        t,
      ),
  );
  const patent = distinctions.find(
    (t) => /专利/.test(t) && /授权|获批|ZL\s*\d{8}/i.test(t),
  );

  const community = distinctions.find(
    (t) =>
      /技术社区|技术分享|技术博客|技术大会|技术文章/.test(t) &&
      /受邀|主讲|阅读量.{0,6}\d|\d+[万千k+]*\s*(次阅读|人参加|名听众)/i.test(t),
  );
  if (community || patent)
    extras.push(
      row(
        "其他成就",
        caps.其他成就,
        caps.其他成就 *
          ((patent?.length ? 0.6 : 0) + (community?.length ? 0.4 : 0)),
        "授权专利与社区传播",
        [patent, community].filter(Boolean).join("、"),
      ),
    );
  // Stars and product usage are separate evidence, even for one repository.
  const products = projects.flatMap(project => {
    if(project.entry == null) return [];
    const entry = f.entries[project.entry];
    const text = entry.points.map(asserted).join("。");
    const scope = projectScope(entry);
    if(scope==="team" || /非独立|并非独立|非个人/.test(text) ||
      (scope!=="solo" && !/独立开发|独立上线|独立完成|创办|自主开发/.test(text))) return [];
    const measured = text.split(/[。；\n]/).filter(s=>!/预计|预期|目标|模拟|压测|计划|测试数据|尚未/.test(s)).join("。");
    const usage = measured.match(/(?:日活|月活|DAU\b|MAU\b|付费用户|活跃用户|服务企业客户)\s*(?:达到|超过|达|约|为|[:：])?\s*[1-9][\d,.]*万?\+?|[1-9][\d,.]*万?\s*(?:名|位|家)\s*(?:付费用户|活跃用户|付费客户)/i);
    if(!usage) return [];
    const sustained = /(?:留存|复购|续费).{0,10}[1-9]\d*|持续运营.{0,5}[1-9]\d*个月/.test(measured);
    return [{project, sustained, usage:usage[0]}];
  });
  const product = products.find(p=>p.sustained) ?? products[0];
  if(product) {
    const {project:adoptedProduct, sustained, usage} = product;
    extras.push(
      row(
        "独立产品",
        caps.独立产品,
        caps.独立产品 * (sustained ? 1 : 0.5),
        usage + (sustained ? "，有持续运营记录" : "，体现了实际使用情况"),
        adoptedProduct.name,
      ),
    );
  }
  const extraScore = sum(extras, "earned");
  const bonusFor = (value: number) =>
    value >= 50 ? 12 : Math.min(11.9, round((value * 12) / 50));
  const extraPoints = bonusFor(extraScore);
  // Re-evaluate one documented pending contribution under an explicit adoption condition.
  const pending = contributions.find(
    (c) => c.parts![1].earned === 1 && c.parts![0].earned >= 2,
  );
  const adopted =
    pending &&
    aggregateOpenSource(
      oss.map((c) =>
        c.parts === pending.parts
          ? {
              ...c,
              parts: c.parts!.map((p, i) =>
                i === 1 ? { ...p, earned: 2 } : p,
              ),
            }
          : c,
      ),
    );
  const possibleBonus =
    adopted && openSource
      ? Math.max(
          extraPoints,
          bonusFor(round(extraScore + adopted.earned - openSource.earned)),
        )
      : extraPoints;
  const extra = extraPoints
    ? {
        label: "附加能力",
        earned: extraPoints,
        weight: 12,
        score: extraScore,
        lines: extras,
        caps,
      }
    : null;
  group(
    primary.byJD ? "岗位匹配" : "方向覆盖",
    primary.fit,
    primary.byJD ? "自定义岗位按必备要求评估。" : "按主方向的核心实践评估，职位要求单独核对。",
    ["coverage", "M5"],
    !primary.available,
  );
  for (const idx of [4, 5]) {
    const d = base.dimensions[idx];
    const lines =
      idx === 4
        ? writing(r, f)
        : d.breakdown.map((b) => {
            const selected = b.items
              .map((it) => r.checks[it.index])
              .sort(
                (a, b) =>
                  Number(a.state === "pass") - Number(b.state === "pass"),
              )[0];
            return row(
              selected.title,
              b.units * 100,
              b.value * b.units,
              selected.note,
              selected.quote,
            );
          });
    group(
      idx === 4 ? "表达质量" : "视觉排版",
      lines,
      d.question,
      d.ids,
      d.score === null || !lines.length,
    );
  }
  const denominator = round(groups.reduce((n, g) => n + g.weight, 0));
  const planned = groups.map((g) => ({
    ...g,
    plan: base.total == null ? undefined : improvement(g === groups[4] ? {...g, lines:primary.fit} : g, mainReview, f),
  }));
  // Keep the current weighting at every horizon.
  const scenarios = [-1, 0, 1, 2].map((index) => {
    const earned = planned.map((g) => {
      const target = g.plan?.stages[index]?.target;
      return target == null ? g.earned : credit(g.weight, target, g.ceiling, g.label);
    });
    const core =
      base.total == null
        ? null
        : round((round(earned.reduce((s, n) => s + n, 0)) * 100) / denominator);
    const bonusPoints = index === 2 ? possibleBonus : extraPoints;
    const condition =
      pending && bonusPoints > extraPoints
        ? "若「" +
          pending.name +
          "」的 PR 获采纳并有记录，附加分由 " +
          extraPoints +
          " 提至 " +
          bonusPoints +
          " 分。"
        : undefined;
    const raw = core == null ? null : compositeScore(core, bonusPoints);
    const total =
      raw == null ? null : r.blockers.length ? Math.min(65, raw) : raw;
    return { earned, core, raw, total, bonusPoints, condition };
  });
  const { core, raw, total } = scenarios[0];
  return {
    ...base,
    dimensions: base.dimensions.map(({ label, ids }) => ({ label, ids })),
    splitReason,
    projectFocus,
    groups: planned,
    overview: overview(work.flatMap(l=>l.work ? [l.work] : []), projects, papers),
    // Score repeated evidence once, while still explaining every listed entry.
    entryReviews: f.entries.flatMap((e,entry)=>{
      const kind = r.kinds[entry];
      const job = kind === "工作实践";
      if(!job && kind !== "项目") return [];
      const record = job ? work.find(l=>l.entry===entry)?.work ?? {...assessWork(e,r),entry} : undefined;
      const assessment = (id:string)=>r.checks.find(c=>c.entry===entry && c.id===id &&
        c.state!=="unknown" && c.state!=="na" && c.assessment)?.assessment;
      return [{entry, work:job, platform:record?.platform, text:entryReview(e,record,assessment(job?"M6":"M2"),assessment("M1"))}];
    }),
    directions: directions.map(({name, abilities, fit, available, byJD, coverage: current}, i) => {
      const names = (min: number, max: number) => abilities.filter(a => a.level >= min && a.level < max).map(a => a.name);
      const requirements = i ? [] : r.abilities.filter(a=>a.sources.some(s=>s.startsWith("JD ")))
        .map(a=>({name:a.name, optional:!a.sources.includes("JD 要求"), applied:a.level>=.75, evidence:a.label}));
      const required = requirements.filter(q=>!q.optional);
      const jdMatch = required.length
        ? { matched: required.filter(q=>q.applied).length, required: required.length }
        : null;
      const affected = planned[4].plan?.skills || [];
      const scores = [0, 0, .75, .75].map((level, stage) => {
        if (current == null) return null;
        if (!stage || !level) return Math.min(100, current);
        if (!i) return Math.min(100, planned[4].plan?.stages[stage-1]?.target ?? current);
        // Only shared tasks in the selected plan can improve a secondary direction.
        const gain = fit.flatMap(l => l.parts || []).reduce((n,p) =>
          n + (affected.includes(p.name) ? Math.max(0,p.max*level-p.earned) : 0),0);
        return Math.min(100,Math.round(100*(sum(fit,"earned")+gain)/sum(fit,"max")));
      });
      return {name:name || "目标岗位", byJD, hasJD:requirements.length>0, available, scores,
        strengths:names(.75,2), verified:names(1,2), applied:names(.75,1), missing:names(0,.75), requirements, jdMatch};
    }),
    scenarios,
    strategy:
      total == null
        ? undefined
        : strategy(
            r,
            work.flatMap((j) => (j.work ? [j.work] : [])),
            contributions
              .filter((c) => c.parts![1].earned > 0)
              .map((c) => c.name),
            product?.project.name,
          ),
    extra,
    core,
    denominator,
    raw,
    total,
    standing: standing(total),
    portrait: total == null ? null : portrait(r, f, { jobs: records, projects: best, awards }),
  };
}
