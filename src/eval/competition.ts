import {reviewLimits} from "./scoring/judgment";
import {criteria} from "./domain/criteria";
import { attributeEntries } from "./attribution";
import {labels, type DimensionId} from "./domain/dimensions";
import { entryEvidence, trackFor } from "./practice";
import {candidateProfile} from "./candidate";
import { overview } from "./overview";
import { entryReview } from "./entryReview";
import { pointRole, projectScope } from "./structure";
import { assessWork, workScore, type WorkRecord } from "./experience";
import {credit,conversion,forecast,alternatives} from "./simulation";
import { abilityScale } from "./abilityScale";
import { portrait } from "./portrait";
import { standing } from "./standing";
import { paperSignals } from "./research";
import { blend, profiles } from "./profiles";
import { academicHonor } from "./honorSchools";
import { educationRecord, educationTake } from "./education";
import { strategy } from "./strategy";
import { careerPlan, type PlanningOptions } from "./career";
import { visualScore } from "./visualScore";
import { scanLoad } from "./scanLoad";
import { writing } from "./writing";
import { improvement } from "./improvement";
import { reviewCoverage } from "./grade";
import {scoreMedals} from "./medals";
import { comparisonEvidence } from "./claims";
import { entryChecks, hasConcreteNeed, directionLevels, directionCoverage, assessAbilities, directionTarget, type Evaluation, type Facts } from "./engine";
import { weightsFor, schoolBands, workShare } from "./competitionPolicy";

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
  tradeGain?: number;
  upstream?: boolean;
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

export {compositeScore} from "./simulation";
export function scoreReport(r: Evaluation, f: Facts, incomplete = false, options: PlanningOptions = {}, date = new Date(), profile=candidateProfile(r.target,f.education??"",options,date)) {
  const {sufficient,...base} = reviewCoverage(r, incomplete);
  const source = f;
  const {entries, kept} = attributeEntries(source.entries, r.kinds);
  if (kept.size) f = {...source,entries};
  const weights = weightsFor(r.target);
  const evidence = f.entries.map(e=>entryEvidence(e,r.target.roles[0]));
  const ability = abilityScale(f,evidence);
  const papers: Line[] = [];

  // Evaluate each direction on its own. The supplied JD belongs to the primary role.
  const directions = r.directions.map(({name,abilities,coverage,byJD}) => {
    const levels = directionLevels(abilities, byJD);
    if (coverage != null) coverage = directionCoverage(abilities, byJD);
    const parts = abilities.map((a,i)=>row(a.name, a.weight * 100, levels[i] * a.weight * 100,
      levels[i] > a.level ? a.corroborated ? "多处独立实践，单项效果待验证" : a.concrete ? "已有具体实践，单项效果待验证" : "实际应用 · 同段另有相关交付，单项效果待验证" : a.label, a.excerpt || a.quote));
    const fit = parts.length ? [row(byJD ? "必备要求" : "方向实践", sum(parts,"max"),
      sum(parts,"earned"), byJD ? "结合方向实践与岗位必备要求评估" : "按方向核心实践评估", undefined, parts)] : [];
    return { name, abilities, fit, coverage, available: !!parts.length, byJD };
  });
  const primary = directions[0];
  const mainReview = { ...r, target: {...r.target, roles:r.target.roles.slice(0,1)}, abilities:primary.abilities };
  const groups: {
    id: DimensionId;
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
    id: DimensionId,
    lines: Line[],
    tip: string,
    ids: string[] = [],
    skip = false,
    scoreLimit = 150,
  ) {
    const label = id === "matching" && primary.byJD ? "岗位匹配" : labels[id];
    const max = skip ? 0 : weights[groups.length];
    const normalized = scale(lines, max);
    const ceiling = groups.length >= 4 ? 100 : 150;
    const baseScore = max
      ? Math.round((sum(lines, "earned") * 100) / (sum(lines, "max") || 1))
      : 0;
    const score = !max
      ? null
      : id === "experience"
        ? workScore(
            lines.flatMap((l) => (l.work ? [l.work] : [])),
            r.target.stage,
          )
        : id === "matching" ? primary.coverage
        : id === "project" ? projectPeak : id === "education" ? educationScore : Math.min(scoreLimit,ability(id, baseScore, lines));
    // Keep the radar assessment of unrelated employment, without treating
    // it as engineering practice in the overall score.
    const earned = score == null || (id === "experience" && !applicableWork)
      ? 0 : credit(max, score, ceiling, id);
    // Keep each component intact. The conversion difference belongs to the group.
    groups.push({
      id, label,
      ceiling,
      weight: max,
      earned,
      score,
      lines: normalized,
      conversion:
        score == null
          ? 0
          : round(conversion(id, score, ceiling)),
      adjustment: round(earned - sum(normalized, "earned")),
      tip,
      ids,
    });
  }
  const work: Line[] = [],
    projects: Line[] = [];
  f.entries.forEach((e, i) => {
    const fact = evidence[i];
    const text = fact.body;
    if (!text.replace(/[，。；、,.\s]/g, "")) return;
    const title = e.title.split(/[｜|]/)[0].trim() || "经历 " + (i + 1);
    const kind = r.kinds[i];
    // Recheck the surviving tasks locally. A model decision for the original
    // combined entry cannot verify a different task without a retained quote.
    const retained = kept.get(i);
    const checks = retained ? [...entryChecks(e,i), ...r.checks.filter(c => {
      const quote = c.quote?.trim();
      if (c.entry !== i || !c.id.startsWith("M") || !quote) return false;
      const ref = c.comments?.[0]?.refs[0];
      if (ref?.source != null && ref.source !== i) return false;
      if (ref?.point != null) return retained[ref.point] && source.entries[i].points[ref.point].includes(quote);
      // A formerly ambiguous quote must not become unique by deleting its source.
      return !source.entries[i].points.some((p,j)=>!retained[j] && p.includes(quote)) &&
        e.points.some(p=>p.includes(quote));
    })] : r.checks;
    const signals = (ids: string[]) =>
      checks.filter(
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
    const agency = rate("B1"),
      result = rate("C1", "C2", "C3", "C4");
    const solo = kind === "项目" && projectScope(e) === "solo";
    const lead = solo || /主导|牵头|负责人|独立(?:设计|开发|完成)/.test(text);
    const detail = fact.best;
    const scopedLimits = (owner=detail?.index, design=owner, validation=owner) =>
      reviewLimits(checks, i, e.points, {ownership:owner,design,validation});
    const tradeTask = fact.tasks.find(t=>t.trade || (t.mechanism && /(?:平衡|权衡|取舍|避免重复执行|避免重复调用)/.test(t.text)));
    const trade = !!tradeTask;
    const tested =
      /压测|同房间.{0,24}连接|回归测试|故障注入|验收|对照组|实测|测试集|逐题标注|A\s*\/\s*B/i.test(
        text,
      );
    const live = fact.tasks.some(t=>t.live);
    const action = rate("B1") === 1 || /负责|设计|实现|重构|开发/.test(text);
    const decision = /取舍|权衡|替代|放弃|改为|对比|相比|改用/.test(text);
    const context = rate("B2") === 1;
    const owned = lead || (action && decision && context);
    const responsibility = solo && rate("B1") === 1 ? 1 : agency * (owned ? 1 : action ? 0.8 : 0.5);
    const mechanisms = new Set(fact.tasks.filter(t=>t.mechanism).map(t=>t.index)).size;
    // Give credit for a concrete implementation, keeping the upper tier for verified work.
    const complexity = Math.max(fact.depth/15, fact.engineering);
    const comparison = e.points.some(p=>pointRole(p)==="正文" && comparisonEvidence(p).comparable) ||
      /(?:由|从).{0,18}\d.{0,10}(?:降至|提升至|提高至|缩短至|到)|对照组|故障注入|回归用例|基准测试|A\s*\/\s*B/i.test(
        text,
      );
    const delivery = result * (comparison || tested || live ? 1 : 0.65);
    const community = fact.contribution || kind === "开源贡献";
    if (kind === "科研论文") {
      const signal = paperSignals(
        e,
        r.abilities.some((a) => a.entry === i && a.level >= 0.75),
      );
      const parts = signal.parts.filter(([name])=>name!=="发表状态").map((args) => row(...args));
      papers.push(
        row(title, sum(parts,"max"), sum(parts, "earned"), signal.status, undefined, parts),
      );
      return;
    }
    if (kind === "工作实践") {
      const record = { ...assessWork(e, r, fact, scopedLimits()), entry: i };
      const credited = record.reviewed ?? record;
      work.push({
        ...row(title, 100, credited.merit, record.summary, undefined, [
          row(
            "个人贡献",
            15,
            credited.ownership,
            record.type,
          ),
          row("岗位相关性", 25, record.match, record.summary),
          row(criteria.delivery,15,credited.output,record.live?"有交付记录，结合验证与指标评分":credited.output>=13?"有对照验证，未确认实际上线或使用情况":"结合实际验证、可量化结果和交付状态评分",detail?.verified?e.points[detail.index]:undefined),
          row("技术难度", 15, credited.depth, detail?.observational ? "有实现与实际指标，缺少同条件对照" : detail?.verified ? "有实现与验证依据" : detail?.mechanism ? "有实现线索，验证不足" : "尚缺可核验的实现", detail?.depth ? e.points[detail.index] : undefined),
        ]),
        entry: i,
        work: record,
      });
    } else if (community) {
      // Adoption is rewarded only by medals. Assess the actual upstream change here.
      const verified = fact.verified[0];
      if (!verified) {
        // A traceable change can show implementation without proving adoption or impact.
        if (!fact.implementation || !mechanisms) {
          const patch = fact.hasPR && fact.tasks.find(t=>/修复|改进|新增|重构|补充.{0,12}测试/.test(t.text) && !/计划|拟提交|未提交|他人|导师|团队主导/.test(t.text));
          if (patch) {
            // A traceable change with a specific boundary earns scope credit only.
            const specific = /(?:PR\s*#?\s*\d+|\/pull\/\d+)/i.test(patch.text) &&
              /(?:修复|改进|新增|重构|补充).{2,50}(?:在.{1,16}时|导致|触发|重复|丢失|越界|泄漏|转义|超时|回滚|死锁|断连|竞态|兼容|边界|回归测试)/.test(patch.text) &&
              !/仅建议|他人提交|尚未修复|待修复|未实现|计划|拟提交/.test(patch.text);
            const scope = specific ? 2 : 0;
            projects.push({...row(title,20,scope,"可追溯的修改，未确认合入与验证结果",patch.text,[
              row("贡献范围",3,scope,"有修改内容与提交编号",patch.text),
              row("技术与验证",17,0,"缺少实现细节与验证依据")
            ]),entry:i});
          }
          return;
        }
        const quote = fact.tasks.find(t=>t.mechanism)?.text;
        const parts = [
          row("贡献范围",3,fact.hasPR ? 2 : 1,fact.hasPR ? "原文有修改线索和提交编号，未核验合并状态" : "有具体实现，尚未确认合入",quote),
          row("技术难度",5,5*fact.engineering,"仅计具体实现",quote),
          row("架构取舍",4,trade?2:0,"按已描述的约束与取舍评估",quote),
          row("测试验证",3,0,"尚缺可复核的回归结果"),
          row(criteria.engineering,5,0,"未确认实际影响与使用范围"),
        ];
        projects.push({...row(title,20,sum(parts,"earned"),"开源贡献 · 实现待验证",undefined,parts),entry:i});
        return;
      }
      const limits = scopedLimits(verified.index);
      const quote = e.points[verified.index];
      const change = verified.text;
      const issue = hasConcreteNeed(change) || /缺陷|不兼容|异常|失败|误报|瓶颈|回归|泄漏|崩溃|阻塞|逐条|冲突|冗余|重复/.test(change);
      const boundary = /向后兼容|兼容性|调用方|旧版本|接口约定|边界|协议|上游|下游|默认行为|多平台|跨平台|传输接口|持平|代价|退化|下降约/.test(change);
      const regression = verified.controlled || /回归测试|用例|对照组|压测|消融|基准测试|故障注入|独立测试集/.test(change);
      const scope = !/导师主导|团队主导|仅协助/.test(change) && /本人|独立|负责|主导|修复|实现|设计|重构|改用|新增|抽象|替代|分配|拆分|调度优化|引入|复现|构建/.test(change);
      const impact = /修复后|不再|未再|恢复正常|用户反馈|受影响|复现步骤|下游验证|兼容旧版/.test(change);
      const parts = [
        row("问题价值",3,issue?3:1,issue?"说明了故障或实际约束":"未说明受影响的场景",quote),
        row("技术难度",5,5*complexity,"依据具体实现及验证条件",quote),
        row("架构取舍",4,Math.min(4*limits.design,(verified.trade?2:0)+(boundary?2:1)),boundary?"交代了接口或兼容边界":"可说明对既有行为的影响",quote),
        row("贡献范围",3,Math.min(3*limits.ownership,scope?3:1),scope?"有明确修改动作":"个人修改范围待确认",quote),
        row("测试验证",3,Math.min(3*limits.validation,regression?3:2),regression?"有测试场景及结果":"有验证线索，可补回归范围",quote),
        row(criteria.engineering,2,impact?2:verified.measured?1:0,impact?"说明修复效果或影响范围":verified.measured?"有实测收益，尚未确认下游使用效果":"可补充修改前后行为差异",quote),
      ];
      projects.push({...row(title,20,sum(parts,"earned"),"开源贡献 · 按实际修改计分",undefined,parts),entry:i});
    } else {
      // Repository popularity and merge status belong to medals, not project complexity.
      const reproduced = fact.verified.find(t=>t.reproduced);
      const benchmark = fact.verified.find(t=> t.measured && t.trade && /压测|对照组|基准测试|消融实验|固定负载|独立测试集/.test(t.text) &&
        /(?:并发|负载|连接|样本|用例|请求|数据集|单机|设备|测试集|硬件|批量|分辨率)/.test(t.text));
      const limits = scopedLimits(detail?.index, tradeTask?.index, (benchmark ?? reproduced)?.index);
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
          detail?.observational ? "有实现与实际指标，缺少同条件对照" : detail?.verified ? "有实现与验证依据" : mechanisms ? "仅计具体实现，技术效果仍待验证" : "尚缺具体实现依据",
          detail?.mechanism ? e.points[detail.index] : undefined,
        ),
        row(
          "架构取舍",
          4,
          4 * Math.min(limits.design, trade ? (benchmark ? 1 : .85) : mechanisms ? .5 : 0),
          trade ? "有方案变更或约束" : "可以补充为什么选择当前方案",
          tradeTask ? e.points[tradeTask.index] : sample("M1", "B4"),
        ),
        row(
          "独立完成度",
          3,
          3 * Math.min(limits.ownership, mechanisms && !lead && !/协助|配合|导师主导|团队主导/.test(text) ? .7 : responsibility),
          solo && action ? "个人项目有具体实现记录" : owned ? "明确说明责任范围" : "看具体做法和方案选择",
          sample("B1"),
        ),
        row(
          "测试验证",
          3,
          3 * Math.min(limits.validation, Math.max(tested || comparison || live ? delivery : 0,benchmark ? .95 : reproduced ? .9 : 0)),
          benchmark ? "有测试条件与实测指标" : reproduced ? "给出了复现条件与修复后的结果" : tested ? "有实际验证场景" : "保留可复核的输入与结果",
          benchmark ? e.points[benchmark.index] : reproduced ? e.points[reproduced.index] : sample("C1", "C3"),
        ),
        row(
          "使用价值",
          2,
          live || benchmark || reproduced ? 2 : tested ? 1 : 0,
          live ? "有实际使用线索" : benchmark || reproduced ? "已验证方案解决了具体问题" : "可补充实际使用反馈或可复核的测试结果",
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
      const project = projects[projects.length - 1];
      project.entry = i;
      // Project the same explicit design rationale used in current scoring.
      if (!trade) project.tradeGain = round(4 * .85) - parts[2].earned;
    }
  });

  const ranked = (items: Line[]) =>
    items.sort((a, b) => b.earned / b.max - a.earned / a.max || a.name.localeCompare(b.name));
  // Rank by the same observed evidence used for tier eligibility. A single
  // model cap must not also swap out the primary job or change the weights.
  const jobs = work.sort((a,b)=>
    Number(b.work?.relevant)-Number(a.work?.relevant) ||
    (b.work?.merit ?? 0)-(a.work?.merit ?? 0) ||
    a.name.localeCompare(b.name)).slice(0, 3);
  const best = ranked(projects).slice(0, 2);
  // Keep both assessments visible; only the strongest standalone evidence sets the floor.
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
  const requirements = blend(directionTarget(r.target), true);
  const taskKey = (text: string) => text.replace(/[，。；、,.\s]/g, "").replace(/\d+/g, "#");
  const jobTasks = new Set(jobs.flatMap(j =>
    evidence[j.entry!].tasks.filter(t => t.mechanism).map(t => taskKey(t.text))));
  let projectPeak = 0, independentProject = 0, upstream = 0;
  for (const line of projects) {
    const value = ability("project", Math.round(100 * line.earned / line.max), [line]);
    projectPeak = Math.max(projectPeak, value);
    const fact = evidence[line.entry!];
    const distinct = fact.tasks.filter(t => t.mechanism && !jobTasks.has(taskKey(t.text)) &&
      (!requirements.length || requirements.some(skill => skill.test(t.text))));
    if (!distinct.length) continue;
    independentProject = Math.max(independentProject, value);
    // A merged patch alone cannot replace employment. Credit only the actual
    // upstream responsibility and verification on this project, not a peer's score.
    if (r.target.stage === "应届校招" && fact.upstream && fact.adopted && distinct.some(t => t.verified))
      upstream = Math.max(upstream, value);
  }
  const records = jobs.flatMap((j) => (j.work ? [j.work] : []));
  const applicableWork = records.some(w => w.relevant || w.transferable);
  // Only internship applicants without substantive work use a project-only portfolio.
  const stageWeight = weights[0];
  const firstPlacement = r.target.stage.endsWith("实习") && !records.some(w=>w.merit > 0);
  if (firstPlacement) {
    weights[1] += weights[0];
    weights[0] = 0;
  }
  const pool = weights[0] + weights[1];
  // Preserve the strongest eligible single-track portfolio as a lower bound.
  const direct = records.filter(w => w.relevant && w.match >= 14 && w.hasWorkEvidence);
  const delivered = direct.filter(w => w.owned && (w.live || w.measured || w.depth >= 9));
  const established = delivered.length > 0 && (primary.coverage == null || primary.coverage>=50);
  const workOnly = established && !projects.some(p=>evidence[p.entry!].tasks.some(t=>t.mechanism) || evidence[p.entry!].upstream || /实现|设计|开发|构建|搭建|测试|验证/.test(evidence[p.entry!].body));
  if (workOnly) weights[0] = pool;
  else if (direct.length && best.length) {
    const share = workShare(r.target.stage, delivered.length);
    weights[0] = Math.max(stageWeight, Math.round(pool * share));
  }
  weights[1] = pool - weights[0];
  const splitReason = !firstPlacement && weights[0]===0 ? "项目证据更充分，本次按项目评估实践能力。" : weights[1]===0 ? "项目质量未单独计分，实践能力按已有对口实习与工作评估。" :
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
    "experience",
    jobs,
    "结合实习岗位、项目职责和真实交付，评估经历与目标方向的关系。",
    ["B1", "M6"],
  );
  const topPaper = ranked(papers)[0];
  if (best.length === 2)
    best.forEach((p) => {
      p.reason = (p.reason.startsWith("开源贡献")?"开源贡献 · ":"")+"项目原分 " + p.earned + " / 20";
      p.max = 10;
      p.earned = round((p.earned * p.max) / 20);
    });
  group(
    "project",
    best,
    "选取有实现和验证依据的开源实践或个人项目，最多两项。以最有力的项目为基准，重点看方案取舍和验证。",
    ["B2", "B3", "B4", "M1"],
  );

  const {source:education,degree}=educationRecord(f.education??"");
  const header=education.split(/课程|获奖|竞赛|成绩|排名|绩点|GPA/i)[0];
  const honor=r.target.school===false?undefined:academicHonor(header);
  const local=schoolBands.find(([re])=>re.test(header))?.[1];
  const band=honor?.rare ? (honor.basis.includes("C9")?"C9":"QS 前 50")
    : honor ? local || (honor.basis.includes("QS")?"QS 前 200":"重点院校") : "";
  const primaryRole=r.target.roles[0];
  const fit=educationTake(education,degree,band,Object.hasOwn(profiles,primaryRole)?primaryRole:"");
  // A prior relevant major can demonstrate training, never borrow its university
  // prestige for the higher degree.
  const prior = fit.rated && fit.points === 17 && /硕士|博士/.test(degree) &&
    (f.education ?? "").split(/[\n；;]/).some(line=>{
      const record=educationRecord(line);
      return /本科|硕士/.test(record.degree) && !degree.startsWith(record.degree.slice(0,2)) &&
        educationTake(record.source,record.degree,"",primaryRole).points === 35;
    });
  if(prior) {
    fit.points = 27;
    fit.summary += "。早期学位提供了相关专业训练。";
  }
  const campus=profile.campus;
  const degreeScore=/博士/.test(degree)?(degree.includes("在读")?24:25):/硕士/.test(degree)?(degree.includes("在读")?23:24):/研究生/.test(degree)?22:/本科/.test(degree)?(campus?21:19):degree?14:0;
  const ratedSchool=r.target.school!==false;
  // Select the same record for degree, major and institution. Grades are separate medals.
  const elite = honor?.rare && /清华大学|北京大学|Tsinghua University|Peking University/i.test(header);
  const tier = !ratedSchool ? 0 : elite ? 4 : honor?.rare ? 3 : band==="985" ? 2 : band ? 1 : 0;
  const schoolScore = [19,29,38,40,40][tier];
  const edu=[
    row(criteria.university,ratedSchool?40:0,ratedSchool?schoolScore:0,
      !ratedSchool?"已关闭":band?band+" · 参考档位":"未定档，按中性基准计分"),
    row(criteria.major,fit.rated?35:0,fit.points,fit.rated?fit.majorLabel||"未识别专业，暂按基础分计算":"当前方向不推断专业相关性"),
    row(criteria.degree,25,degree ? degreeScore : 14,degree||"学历待确认，暂按基础分计算"),
  ];
  const foundation = Math.round(100 * sum(edu,"earned") / sum(edu,"max"));
  const postgraduate = /博士/.test(degree) ? [22,24,25,33,40] :
    /硕士/.test(degree) ? [10,11,12,16,20] : [0,0,0,0,0];
  const distinction = [0,0,0,9,16][tier];
  const educationScore = Math.min(150, foundation + postgraduate[tier] +
    (degreeScore >= 19 ? distinction : 0));
  Object.assign(edu[1],{majorLabel:fit.majorLabel,summary:fit.summary});
  group("education",edu,"按最高学历对应的院校和专业评估，较早的对口专业可补充相关性。院校徽章仅展示。",[],!education.trim() || (!degree&&!fit.majorLabel&&!band));
  group("research",topPaper ? [topPaper] : [],"按研究方法、实验与个人贡献评价，发表成果由勋章计分。");
  const {extra,extraPoints,possibleBonus,pending,awards,product,contribution,workAwards}=scoreMedals(f,r,evidence,work.flatMap(l=>l.work?[l.work]:[]));
  group(
    "matching",
    primary.fit,
    primary.byJD ? "结合方向实践与岗位必备要求评估。" : "按主方向的核心实践评估，职位要求单独核对。",
    ["coverage", "M5"],
    !primary.available,
  );
  // Presentation is judged on what readers see, including unimplemented plans.
  const presentation = source.entries.some(e=>e.originalPoints) ?
    {...source,entries:source.entries.map(e=>e.originalPoints?{...e,points:e.originalPoints}:e)} : source;
  const scanEvidence = scanLoad(presentation);
  const lacksLayout = !f.stable || (!scanEvidence && (
    source.entries.reduce((n,e)=>n+e.points.length,0)>=3 ||
    [f.bodyPt,f.lineRatio,f.boldRatio].filter(n=>n!=null && Number.isFinite(n)).length < 2));
  const layout = visualScore(r.checks, presentation);
  const expression = base.dimensions[4];
  // A copy should not outweigh an unrelated weak description in the average.
  const prose = writing(r, !kept.size ? presentation : {...presentation, entries:
    presentation.entries.map((e,i) => kept.has(i) && !entries[i].points.length ? entries[i] : e)});
  group("writing", prose, expression.question, expression.ids, !expression.available || !prose.length);
  const measured = base.dimensions[5];
  group("visual", layout.scored, measured.question, measured.ids,
    !measured.available || !layout.scored.length || lacksLayout,layout.limit);
  const denominator = round(groups.reduce((n, g) => n + g.weight, 0));
  const specialty = trackFor(r.target.roles[0] || "");
  const demonstrated = new Set<string>();
  const proven = f.entries.flatMap((e,i)=>{
    if(!specialty) return [];
    const task=evidence[i].verified.find(c=>c.matches.includes(specialty));
    if(!task) return [];
    const key=task.text.replace(/[，。；、\s]/g,"");
    if(demonstrated.has(key)) return [];
    demonstrated.add(key);
    return [{i,title:evidence[i].repository || e.title.split(/[|｜]/)[0],task}];
  });
  const sustained = proven.some(({i})=>records.some(j=>j.entry===i&&j.owned&&j.relevant)) &&
    proven.some(({i})=>r.kinds[i]!=="工作实践" && (evidence[i].open || /主导|独立开发/.test(evidence[i].body)));
  const timeline = records.flatMap(j=>{
    const entry=f.entries[j.entry];
    const dates=[...(entry.heading||entry.title).matchAll(/(20\d{2})[年.\/-](1[0-2]|0?[1-9])(?!\d)/g)];
    if(!j.relevant || dates.length!==2) return [];
    const [start,end]=dates.map(d=>Number(d[1])*12+Number(d[2]));
    return end>=start?[{start,end,j}]:[];
  }).sort((a,b)=>a.start-b.start);
  const first=timeline[0], last=timeline[timeline.length-1];
  const displayName=(job:WorkRecord)=>f.entries[job.entry].title.split(/[｜|]/)[0].trim();
  const progression=first && last && first.end<last.start && !first.j.owned && last.j.owned && last.j.depth>0
    ? "从「"+ displayName(first.j) +"」到「"+displayName(last.j)+"」，后面一段对个人负责的工作交代得更清楚，也给出了验证依据。":"";
  const specialtySummary = progression || (proven.length>=2 && specialty ?
    "「"+proven.slice(0,2).map(p=>p.title).join("」和「")+"」都展示了"+specialty.name+"相关的实现和验证过程。"+specialty.question : "");
  const career = !sufficient ? undefined : careerPlan(
    r, work.flatMap(line => line.work ? [line.work] : []), directions, education, options, date,profile,sustained,
  );
  if(career && specialty && !career.room && career.campus && !/核对毕业资格|先核对在校要求/.test(career.label)){
    const sources = proven.filter(({i})=>evidence[i].open && evidence[i].upstream);
    if(sources.length){
      const names = [...new Set(sources.map(p=>p.title))].slice(0,3).map(s=>"「"+s+"」").join("、");
      if(career.title==="先投递，按反馈补强") career.title="投递「"+specialty.name+"」时，突出上游贡献";
      career.route += "建议突出"+names+"中的实际改动，区分个人负责的部分和团队成果。";
      career.steps[1] = "整理可公开的代码、评审记录和验证结果，标明哪些改动已合并。"+career.steps[1];
    }
  }
  const planned = groups.map((g) => ({
    ...g,
    plan: !sufficient ? undefined : improvement(
      g.id === "matching" ? {...g, lines:primary.fit} : g, mainReview, f,
      !career?.campus || ((career.room || career.summerPlacement) && !career.depth),
      career?.summerPlacement,
    ),
  }));
  const portfolio = {
    work: established, project: r.target.stage.endsWith("实习"), stageWeight,
    applicableWork,
    independentWork: direct.some(w => w.owned && evidence[w.entry].tasks.some(t => t.mechanism)),
    independentProject, upstream,
  };
  const basis={portfolio,denominator,available:sufficient,blocked:!!r.blockers.length,extraPoints};
  const scenarios=forecast(basis,planned,possibleBonus,pending);
  const routes=career?alternatives(basis,planned,primary.name,career,planned[4].plan?.skills??[],planned[4].plan?.verifiedSkill):[];
  const { core, raw, total } = scenarios[0];
  return {
    career,
    specialtySummary,
    visualReview: { limit:layout.limit,lines: layout.lines, pages:layout.pages, reviewed:layout.reviewed, reasons:layout.reasons },
    layoutBasis: lacksLayout ? "排版依据不足，未计入综合分。请确认原稿预览加载完整后复评。" : "",
    ...base,
    dimensions: base.dimensions.map(({ label, ids }) => ({ label, ids })),
    splitReason,
    projectFocus,
    groups: planned,
    overview: overview(work.flatMap(l=>l.work ? [l.work] : []), projects, papers),
    // Score repeated evidence once, while still explaining every listed entry.
    entryReviews: source.entries.flatMap((e,entry)=>{
      const kind = r.kinds[entry];
      const job = kind === "工作实践";
      if(!job && kind !== "项目" && kind !== "开源贡献" && !projects.some(p=>p.entry===entry)) return [];
      const record = job ? work.find(l=>l.entry===entry)?.work ?? {...assessWork(e,r),entry} : undefined;
      const assessment = (id:string)=>r.checks.find(c=>c.entry===entry && c.id===id &&
        c.state!=="unknown" && c.state!=="na" && c.assessment)?.assessment;
      return [{entry, work:job, platform:record?.platform, workAward:workAwards.get(entry), text:entryReview(e,record,assessment(job?"M6":"M2"),assessment("M1"))}];
    }),
    directions: directions.map(({name, abilities, fit, available, byJD, coverage: current}, i) => {
      const names = (min: number, max: number) => abilities.filter(a => a.level >= min && a.level < max).map(a => a.name);
      const specialties = r.abilities.filter(a => !a.weight && a.level >= .75 && a.sources.includes(name)).map(a => a.name);
      const requirements = i ? [] : r.abilities.filter(a=>a.sources.some(s=>s.startsWith("JD ")))
        .map(a=>({name:a.name, optional:!a.sources.includes("JD 要求"), applied:a.level>=.75, evidence:a.label}));
      const required = requirements.filter(q=>!q.optional);
      const jdMatch = required.length
        ? { matched: required.filter(q=>q.applied).length, required: required.length }
        : null;
      const fitPlan = planned[4].plan;
      const affected = fitPlan?.skills || [];
      const scores = [0, 0, .75, .75].map((level, stage) => {
        if (current == null) return null;
        if (!stage || !level) return Math.min(100, current);
        if (!i) return Math.min(100, planned[4].plan?.stages[stage-1]?.target ?? current);
        // Only shared tasks in the selected plan can improve a secondary direction.
        const gain = fit.flatMap(l => l.parts || []).reduce((n,p) =>
          n + Math.max(0, p.max * (stage === 3 && fitPlan?.verifiedSkill === p.name
            ? 1 : affected.includes(p.name) ? level : 0) - p.earned), 0);
        return Math.min(100,Math.round(100*(sum(fit,"earned")+gain)/sum(fit,"max")));
      });
      return {name:name || "目标岗位", specialties, byJD, hasJD:requirements.length>0, available, scores,
        strengths:names(.75,2), verified:names(1,2), applied:names(.75,1), missing:names(0,.75), requirements, jdMatch};
    }),
    scenarios,
    routes,
    strategy:
      total == null
        ? undefined
        : strategy(
            r,
            work.flatMap((j) => (j.work ? [j.work] : [])),
            contribution?.entry!=null?[f.entries[contribution.entry].title]:[],
            product?.entry!=null?f.entries[product.entry].title:undefined,
          ),
    extra,
    core,
    denominator,
    raw,
    total,
    standing: standing(total),
    portrait: total == null ? null : portrait(r, f, { jobs: records, projects: best, awards },evidence),
  };
}
