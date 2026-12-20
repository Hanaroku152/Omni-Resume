import { applicationOptions, applyPitches } from "./applications";
import {reviewLimits} from "./scoring/judgment";
import {criteria} from "./domain/criteria";
import { attributeEntries } from "./attribution";
import {labels, type DimensionId} from "./domain/dimensions";
import { entryEvidence, trackFor } from "./practice";
import {candidateProfile} from "./candidate";
import { overview } from "./overview";
import { entryReview } from "./entryReview";
import { assessProject, projectPortfolio, type ProjectGrade, type ProjectPair } from "./projectQuality";
import { retainedReview } from "./projectReview";
import type { GrowthChoice, GrowthOption, Portfolio } from "./perspective";
import { assessWork, directWork, placementRepresentatives, workScore, type WorkRecord } from "./experience";
import {credit,conversion,forecast} from "./simulation";
import { abilityScale } from "./abilityScale";
import { portraitOptions } from "./portrait";
import { standing } from "./standing";
import { paperSignals, experimentSignals } from "./research";
import { blend, profiles } from "./profiles";
import { academicHonor } from "./honorSchools";
import { educationRecord, educationTake } from "./education";
import { strategy } from "./strategy";
import { careerPlan, type PlanningOptions } from "./career";
import { visualScore } from "./visualScore";
import { writing } from "./writing";
import { improvement } from "./improvement";
import { reviewCoverage } from "./grade";
import {scoreMedals} from "./medals";
import { entryChecks, directionLevels, directionCoverage, assessAbilities, directionTarget, type Evaluation, type Facts } from "./engine";
import { weightsFor, schoolBands, workShare, projectSubstitution } from "./competitionPolicy";

const round = (v: number) => Math.round(v * 10) / 10;
type Line = {
  name: string;
  max: number;
  earned: number;
  reason: string;
  summary?: string;
  majorLabel?: string;
  overallStar?: boolean;
  concern?: boolean;
  example?: { entry: number; quote: string };
  quote?: string;
  parts?: Line[];
  entry?: number;
  work?: WorkRecord;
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
export function scoreReport(r: Evaluation, f: Facts, incomplete = false, options: PlanningOptions = {}, date = new Date(), profile=candidateProfile(r.target,f.education??"",options,date), links?: Portfolio["projects"], growth?: GrowthChoice, rotations?: Portfolio["rotations"]) {
  const {sufficient: covered,...base} = reviewCoverage(r, incomplete);
  const source = f;
  const {entries, kept} = attributeEntries(source.entries, r.kinds);
  if (kept.size) f = {...source,entries};
  const weights = weightsFor(r.target);
  const evidence = f.entries.map((e,i)=>entryEvidence(e,r.kinds[i]==="工作实践" ? r.target.roles[0] : undefined));
  const ability = abilityScale();
  const grades: ProjectGrade[] = [];
  const papers: Line[] = [];

  // Evaluate each direction on its own. The supplied JD belongs to the primary role.
  const directions = r.directions.map(({name,abilities,coverage,byJD}) => {
    const levels = directionLevels(abilities, byJD);
    if (coverage != null) coverage = directionCoverage(abilities, byJD);
    const parts = abilities.flatMap((a,i)=>a.pending ? [] : [row(a.name, a.weight * 100, levels[i] * a.weight * 100,
      levels[i] > a.level ? a.corroborated ? "多处独立实践，单项效果待验证" : a.concrete ? "已有具体实践，单项效果待验证" : "实际应用 · 同段另有相关交付，单项效果待验证" : a.label, a.excerpt || a.quote)]);
    const fit = parts.length ? [row(byJD ? "必备要求" : "方向实践", sum(parts,"max"),
      sum(parts,"earned"), byJD ? "结合方向实践与岗位必备要求评估" : "按方向核心实践评估", undefined, parts)] : [];
    return { name, abilities, fit, coverage, available: !!parts.length, byJD };
  });
  const primary = directions[0];
  // A missing assessment for a preset role is not evidence of a poor fit.
  const sufficient = covered && (!Object.hasOwn(profiles, primary.name) ||
    (primary.available && primary.coverage != null));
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
    // A strong placement may take the entire pool without erasing an assessed project.
    const showProject = id === "project" && lines.length > 0 && !skip;
    const score = (!max && !showProject) || (id === "education" && !lines.length)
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
    // Keep the least specific education baseline (19 + 17 + 14) without
    // inventing a radar point or rewarding deletion of the education section.
    const earned = id === "education" && score == null ? credit(max, 50, ceiling, id)
      : score == null || (id === "experience" && !applicableWork)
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
    if (!e.points.length) return;
    const text = fact.body;
    if (!text.replace(/[，。；、,.\s]/g, "") && !r.checks.some(c=>c.entry===i && (c.project || c.workEvidence))) return;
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
    }).map(c=>{
      if (c.id!=="M6") return c;
      const remap=(point:number)=>retained.slice(0,point).filter(Boolean).length;
      const w=c.workEvidence;
      return {...c, workEvidence:w && retained[w.point] ? {...w,point:remap(w.point)} : undefined,
        comments:c.comments?.map(comment=>({...comment,refs:comment.refs.map(ref=>
          ref.point==null ? ref : {...ref,point:remap(ref.point)} )}))};
    })] : r.checks;
    const detail = fact.best;
    const scopedLimits = (owner=detail?.index, design=owner, validation=owner) =>
      reviewLimits(checks, i, e.points, {ownership:owner,design,validation});
    const related = primary.abilities.some(a => a.entry === i && a.level >= .75);
    const signal = kind === "科研论文" ? paperSignals(e, related) :
      weights[3] ? experimentSignals(e, related, checks.find(c=>c.entry===i && c.id==="M1")?.project) : undefined;
    if (signal) {
      const parts = signal.parts.filter(([name])=>name!=="发表状态").map((args) => row(...args));
      papers.push(
        row(title, sum(parts,"max"), sum(parts, "earned"), signal.status, undefined, parts),
      );
      if (kind === "科研论文") return;
    }
    if (kind === "工作实践") {
      const record = { ...assessWork(e,retained ? {...r,checks} : r,fact,scopedLimits,i), entry: i };
      const proof = fact.tasks.find(t=>t.index===record.proofIndex);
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
          row(criteria.delivery,15,credited.output,record.live && record.delivered?"有交付记录，结合验证与指标评分":credited.output>=13?"有对照验证，未确认实际上线或使用情况":"结合实际验证、可量化结果和交付状态评分",record.deliveryQuote ?? (proof?.verified?e.points[proof.index]:undefined)),
          row("技术难度", 15, credited.depth, record.designQuote ? "根据本人实现与设计取舍评估" : proof?.observational ? "有实现与实际指标，缺少同条件对照" : proof?.verified ? "有实现与验证依据" : proof?.mechanism ? "有实现线索，验证不足" : "尚缺可核验的实现", record.designQuote ?? (proof?.depth ? e.points[proof.index] : undefined)),
        ]),
        entry: i,
        work: record,
      });
    } else {
      // Recheck all citations on the attributed copy. Never transfer a grade
      // from a removed task to its neighbour.
      const sourceReview = r.checks.find(c=>c.entry===i && c.id==="M1" && c.project)?.project;
      const review = retained && sourceReview ? retainedReview(sourceReview,retained) : sourceReview;
      const grade = assessProject(e, i, checks, fact, review, r.target.stage);
      if (!grade) return;
      grades.push(grade);
      projects.push({...row(title,20,Math.min(20,grade.value / 5),
        fact.contribution ? "开源贡献 · 结合本人修改和验证结果" : "结合本人实现与验证结果",
        undefined,grade.parts),entry:i});
    }
  });

  const ranked = (items: Line[]) =>
    items.sort((a, b) => b.earned / b.max - a.earned / a.max || a.name.localeCompare(b.name));
  // Rank by the same observed evidence used for tier eligibility. A single
  // model cap must not also swap out the primary job or change the weights.
  work.sort((a,b)=>
    Number(b.work?.relevant)-Number(a.work?.relevant) ||
    (b.work?.merit ?? 0)-(a.work?.merit ?? 0) ||
    a.name.localeCompare(b.name) || (a.work?.title ?? "").localeCompare(b.work?.title ?? ""));
  const placements = placementRepresentatives(work.flatMap(l=>l.work?.merit ? [l.work] : []),f.entries,rotations);
  const allJobs = work.filter(l=>placements.has(l.entry!));
  const history = allJobs.map(l=>l.work!);
  const jobs = allJobs.slice(0,3);
  const pairs: ProjectPair[] = [];
  for (const [left,right] of links ?? []) {
    if ([left,right].every(ref => {
      const grade = grades.find(g=>g.entry===ref.entry);
      const keep = kept.get(ref.entry);
      if (keep && !keep[ref.point]) return false;
      const point = keep ? keep.slice(0,ref.point).filter(Boolean).length : ref.point;
      return grade && (grade.method===point || grade.support?.includes(point)) && f.entries[ref.entry].points[point]?.includes(ref.quote);
    })) pairs.push([left.entry,right.entry]);
  }
  const {score:projectPeak,best:leaders,projectAfter} = projectPortfolio(grades,pairs);
  const best = leaders.map(g=>projects.find(l=>l.entry===g.entry)!);
  // Keep both assessments visible; only the strongest standalone evidence sets the floor.
  // Writing advice only. Compare each project on its own so a strong internship
  // cannot hide the skills demonstrated by a project.
  const projectFocus = projects.length > 2 ? directions.flatMap(({name}, index) => {
    const target = directionTarget(r.target, index);
    const candidates = projects.flatMap(p => {
      if (p.entry == null || !p.earned) return [];
      const scoped=directions[index].abilities;
      const abilities = (scoped.some(a=>a.scoped) ? scoped.filter(a=>a.entry===p.entry) : assessAbilities({...f, entries:[f.entries[p.entry]], skills:""}, target))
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
  let independentProject = 0, projectFloor = 0;
  const eligibleProjects = new Map<number, boolean>();
  for (const line of projects) {
    const grade = grades.find(g=>g.entry===line.entry)!;
    const value = grade.value;
    const fact = evidence[line.entry!];
    const distinct = fact.tasks.filter(t => t.mechanism && !jobTasks.has(taskKey(t.text)) &&
      (!requirements.length || requirements.some(skill => skill.test(t.text))));
    const original = f.entries[line.entry!].points[grade.method];
    const matched = grade.evaluated && grade.levels[1]>=2 && grade.levels[3]>=2 &&
      !jobTasks.has(taskKey(original)) && (!requirements.length ||
        requirements.some(skill => skill.test(original)) ||
        primary.abilities.some(a=>a.entry===line.entry && a.level>=.75 && a.excerpt && original.includes(a.excerpt)));
    if (grade.levels[3]===0 || (!distinct.length && !matched)) continue;
    independentProject = Math.max(independentProject, value);
    // A merged patch alone cannot replace employment. Credit only the actual
    // upstream responsibility and verification on this project, not a peer's score.
    const adopted = fact.upstream && fact.adopted && (grade.evaluated ? grade.levels[4]>=3 && matched : distinct.some(t => t.index === grade.method && t.verified));
    if (matched || distinct.some(t => t.index === grade.method)) {
      eligibleProjects.set(grade.entry, !!adopted);
      projectFloor = Math.max(projectFloor, projectSubstitution(r.target.stage, grade, !!adopted));
    }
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
  const direct = records.filter(directWork);
  // Credit relevant work even for supporting contributors. Ownership affects
  // the score and share, never whether the entire project pool disappears.
  const established = direct.some(w => w.delivered || w.depth > 0 || w.measured || evidence[w.entry].tasks.some(t=>t.mechanism));
  const workOnly = established && !grades.some(g=>g.evaluated && g.levels[1]>=2 && g.levels[3]>=2) && !projects.some(p=>evidence[p.entry!].tasks.some(t=>t.mechanism) || evidence[p.entry!].upstream || /实现|设计|开发|构建|搭建|测试|验证/.test(evidence[p.entry!].body));
  const deliveries = direct.reduce((sum,w)=>sum +
      (w.modelDepth!=null ? Math.min(1,(w.output ?? 0)/10) * Math.min(1,(w.ownership ?? 0)/15) :
        w.delivered || w.measured ? Math.min(1, (w.ownership ?? 0)/15) * Math.min(1,w.quality/35) : 0),0);
  if (workOnly) weights[0] = pool;
  else if (direct.length && best.length) {
    weights[0] = Math.max(stageWeight, Math.round(pool * workShare(r.target.stage, deliveries)));
  } else if (applicableWork && best.length && r.target.stage.endsWith("实习")) {
    weights[0] = Math.round(pool * .30);
  }
  weights[1] = pool - weights[0];
  const splitReason = !firstPlacement && weights[0]===0 ? "项目证据更充分，本次按项目评估实践能力。" : weights[1]===0 ? "项目质量未单独计分，实践能力按已有对口实习与工作评估。" :
    firstPlacement ? "未识别到实习或工作内容，按项目评估实践经历。" : weights[0] === stageWeight
      ? "按求职阶段和方向分配。"
      : "结合对口职责、验证和实际交付评估实践能力。";
  group(
    "experience",
    jobs,
    "结合实习岗位、项目职责和真实交付，评估经历与目标方向的关系。",
    ["B1", "M6"],
  );
  const topPaper = ranked(papers)[0];
  group(
    "project",
    best,
    "重点看你解决了什么问题、如何实现，以及如何验证结果。",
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
  const knownEducation = education.trim() && (degree || fit.majorLabel || band);
  group("education",knownEducation ? edu : [],"按最高学历对应的院校和专业评估，较早的对口专业可补充相关性。院校徽章仅展示。");
  group("research",topPaper ? [topPaper] : [],"按研究方法、实验与个人贡献评价，发表成果由勋章计分。");
  const {extra,extraPoints,possibleBonus,pending,awards,product,contribution,workAwards}=scoreMedals(f,r,evidence,history,grades);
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
  const layout = visualScore(r.checks, presentation);
  const lacksLayout = !layout.available;
  const expression = base.dimensions[4];
  // A copy should not outweigh an unrelated weak description in the average.
  const prose = writing(r, !kept.size ? presentation : {...presentation, entries:
    presentation.entries.map((e,i) => kept.has(i) && !entries[i].points.length ? entries[i] : e)});
  group("writing", prose, expression.question, expression.ids, !expression.available || !prose.length);
  const measured = base.dimensions[5];
  group("visual", layout.scored, measured.question, measured.ids,
    lacksLayout,layout.limit);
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
    r, history, directions, education, options, date,profile,sustained,
  );
  const applications = career ? applicationOptions(r,source,evidence).filter(o=>kept.get(o.entry)?.[o.point] ?? true) : [];
  if(career && specialty && !career.room && career.campus && !/核对毕业资格|先核对在校要求/.test(career.label)){
    const sources = proven.filter(({i})=>evidence[i].open && evidence[i].upstream);
    if(sources.length){
      const names = [...new Set(sources.map(p=>p.title))].slice(0,3).map(s=>"「"+s+"」").join("、");
      if(career.title==="先投递，按反馈补强") career.title="投递「"+specialty.name+"」时，突出上游贡献";
      career.highlight = "建议突出"+names+"中的实际改动，区分个人负责的部分和团队成果。";
      career.steps[1] = "整理可公开的代码、评审记录和验证结果，标明哪些改动已合并。"+career.steps[1];
    }
  }
  // Project improvements affect only the grade actually being simulated.
  let projectedFloor = projectFloor;
  const projectScenario = (entry:number, channel:"design"|"validation", point?:number) =>
    projectAfter(entry, channel, point, revised => {
      if (eligibleProjects.has(entry)) projectedFloor = Math.max(projectedFloor,
        projectSubstitution(r.target.stage, revised, eligibleProjects.get(entry)!));
    });
  const campusWindow = career?.campus && !career.limited && !career.depth &&
    (career.room || career.summerPlacement) && !!r.target.roles[0];
  // A placement needs an actual example of implementation or prior practice.
  const example = records.find(w=>w.owned && w.hasWorkEvidence)?.entry ??
    leaders.find(g=>g.levels[1]>=2 && g.levels[3]>=2)?.entry;
  const allowPlacement = !!campusWindow && example != null &&
    (!career?.summerPlacement || records.length > 0 || evidence[example].tasks.some(t=>t.verified));
  const planned = groups.map((g) => ({
    ...g,
    plan: !sufficient ? undefined : improvement(
      g.id === "matching" ? {...g, lines:primary.fit} : g, mainReview, g.id==="visual" ? presentation : f,
      allowPlacement, career?.summerPlacement, projectScenario,
    ),
  }));
  // One investment beyond day-one edits. The strategy call can choose only
  // actions rooted in eligible evidence, never supply points or change today.
  const growthOptions: GrowthOption[] = [];
  const workPlan = planned[0].plan;
  const projectPlan = planned[1].plan;
  const skillPlan = planned[4].plan;
  const anchor = example ?? best[0]?.entry ?? records[0]?.entry;
  if (career && anchor != null) {
    if (!career.limited && career.activeEntry != null && workPlan?.stages[2].steps.length)
      growthOptions.push({kind:"current",entry:career.activeEntry});
    else if (allowPlacement && workPlan && workPlan.target > (groups[0].score ?? 0))
      growthOptions.push({kind:"placement",entry:anchor});
    if (!career.limited && projectPlan?.entry != null && projectPlan.target > (groups[1].score ?? 0))
    {
      const entry=projectPlan.entry;
      const method=grades.find(g=>g.entry===entry)?.method;
      const point=method==null ? undefined : source.entries[entry].points.indexOf(f.entries[entry].points[method]);
      if(point==null || point>=0) growthOptions.push({kind:"project",entry,point});
    }
    const skill = skillPlan?.skills[0] ?? skillPlan?.verifiedSkill;
    if (!career.limited && skill && skillPlan && skillPlan.target > (groups[4].score ?? 0) && primary.abilities.some(a=>a.level>=.5))
      growthOptions.push({kind:"skill",entry:primary.abilities.find(a=>a.name===skill)?.entry ?? anchor,skill});
    growthOptions.push({kind:"prepare",entry:anchor});
  }
  const chosen = growth && growthOptions.find(o=>o.kind===growth.kind && o.entry===growth.ref.entry && (o.point==null || o.point===growth.ref.point) &&
    source.entries[o.entry]?.points[growth.ref.point]?.includes(growth.ref.quote) &&
    (kept.get(o.entry)?.[growth.ref.point] ?? true));
  const preferred = growthOptions.find(o=>o.kind==="skill" && primary.abilities.some(a=>
    a.name===o.skill && a.sources.includes("JD 要求")));
  const choice = chosen ?? (growthOptions[0]?.kind==="current" ? growthOptions[0] : preferred ?? growthOptions[0]);
  const placement = choice?.kind==="placement";
  const working = choice?.kind==="current" || placement;
  if (!working && workPlan?.stages[2].steps.length) planned[0].plan = undefined;
  if (choice?.kind!=="project" && projectPlan?.stages[1].steps.length) planned[1].plan = undefined;
  if (choice?.kind!=="skill") planned[4].plan = undefined;
  if (career && choice) {
    const action = (working ? workPlan : choice.kind==="project" ? projectPlan :
      choice.kind==="skill" ? skillPlan : undefined)?.stages.filter(s=>s.steps.length).at(-1);
    const custom = chosen && growth ? [growth.task,growth.check] : undefined;
    if (action && custom) {
      if(chosen?.kind==="project" && growth) {
        const item=source.entries[chosen.entry];
        const topic=item.points[growth.ref.point].replace(/\*\*/g,"").match(/^([^，。；：:]{2,24})[：:]/)?.[1];
        action.title=[item.title,topic].filter(Boolean).join(" · ");
      }
      action.steps = placement ? ["入岗后独立完成任务并通过验收，再按实际成果复评。",...custom] : custom;
    }
    if (!placement && (career.room || career.summerPlacement) && career.campus) {
      career.room = false;
      career.summerPlacement = false;
      career.title = choice.kind==="prepare" ? "先准备面试，再按反馈补强" : r.target.roles.length ? "用现有经历补强主方向" : "先验证现有项目";
      career.decision = "先把一项个人贡献讲清楚，投递时优先展示能复核的结果。";
      if (career.label==="日常实习") career.steps[0] = (r.blockers.length ? "先核对报告标出的关键信息。" : "") + "核对日常岗位的到岗要求，选出最相关的一段经历。";
      career.steps[2] = career.steps[2].split(" 暑期优先争取")[0];
    }
    if (placement && career.summerPlacement)
      career.title = r.target.stage==="日常实习" ? "按到岗周期筛选日常实习，兼顾暑期投递" : "先投暑期实习，入岗后争取核心任务";
    if (career.limited) {
      career.title = "优先投递，准备面试复盘";
      career.steps[1] = "用已有材料梳理一次技术决策和验证过程。";
    } else if (!career.campus && !working && !records.length) {
      career.title = r.target.stage==="转岗" ? "用可迁移的实践说明转岗准备" : "用已有项目说明独立交付能力";
      career.decision = "选择与目标岗位最接近的一项实践，说明自己做了什么、如何验证。";
    }
    // Chapter two carries the detailed trial. Here give the candidate one
    // immediate action, without displacing an eligibility or deadline warning.
    if (custom || (action?.steps.length && !career.depth && !career.limited && !/[？?]/.test(career.steps[1]))) {
      const title = source.entries[choice.entry].title.split(/[|｜]/)[0].trim();
      const detail = custom ? (choice.kind==="prepare" ? custom.join("") : custom[0]) :
        choice.kind==="current" ? "和团队确认正在负责的任务如何验收，保留验证记录。" :
        choice.kind==="skill" ? "准备一个能说明「"+choice.skill+"」的例子，区分做过的事与待验证的部分。" :
        choice.kind==="project" ? "选一次技术取舍，准备对照结果和失败时的处理方式。" : "";
      if (placement) {
        if (detail) career.steps[2] += "入岗后，"+detail;
      } else if (detail) career.steps[1] = (title ? "围绕「"+title+"」，" : "") + detail;
    }
  }
  if (career) {
    applyPitches(career,r.target.roles,applications,[]);
    if (r.target.roles.length && career.activeEntry==null && !career.limited &&
        (!career.campus || career.graduation) && !/核对/.test(career.label) &&
        !career.pitches.some(p=>!p.transfer)) {
      career.title = "先核对目标岗位的核心职责";
    }
  }
  const portfolio = {
    work: established, project: r.target.stage.endsWith("实习"), stageWeight,
    applicableWork,
    independentWork: direct.some(w => w.owned && evidence[w.entry].tasks.some(t => t.mechanism)),
    independentProject, projectFloor, projectedFloor, deliveries,
    transfer: r.target.stage === "转岗" && records.some(w => w.transferable),
  };
  const basis={portfolio,placementStage:placement ? r.target.stage : undefined,denominator,available:sufficient,blocked:!!r.blockers.length,extraPoints};
  const scenarios=forecast(basis,planned,possibleBonus,pending);
  const { core, raw, total } = scenarios[0];
  const portraits = total == null ? [] : portraitOptions(r,f,{jobs:records,projects:best,awards},evidence);
  return {
    career,
    qualityTrace: {
      // v2: totals in tenths, all candidate jobs before deduplication, then scenario scores.
      scoring: [
        [2, Math.round((core ?? 0)*10), Math.round((total ?? 0)*10)],
        ...work.flatMap(l=>l.work ? [[10,l.entry ?? 0,Number(placements.has(l.entry!)),Number(jobs.includes(l)),
          l.work.merit,l.work.reviewed?.merit ?? l.work.merit,l.work.depth,Number(l.work.measured),Number(!!l.work.delivered),Number(l.work.modelDepth!=null)]] : []),
        // Independent model estimate and deterministic weighted score; no resume content.
        ...grades.flatMap(g=>g.overall==null ? [] : [[40,g.entry,g.overall,g.checkValue]]),
        ...directions.map((d,i)=>[30,i,d.coverage ?? 0,...d.abilities.filter(a=>a.scoped).map(a=>Math.round(a.level*100))]),
        ...scenarios.map((s,i)=>[20+i,Math.round((s.total ?? 0)*10),...s.scores.map(v=>v??0)]),
      ],
      projectScores: grades.flatMap(g=>g.scores ? [[g.entry,...g.scores,...(g.scale??[]),g.checkValue,g.method,...(g.support??[])]] : []),
      // entry, model levels, grounded levels, points
      projects: grades.map(g=>[g.entry,...(g.modelLevels ?? r.checks.find(c=>c.entry===g.entry && c.project)?.project?.levels ?? Array(6).fill(0)),...g.levels,g.value]),
      // Keep the original five columns, then fit, quality, delivery, depth and evidence flags.
      work: records.map(w=>[w.entry ?? 0, w.responsibility ?? 4,Number(w.owned),w.ownership ?? 0,w.reviewed?.ownership ?? w.ownership ?? 0,
        w.match,w.quality,w.output ?? 0,w.depth,Number(w.relevant),Number(w.live),Number(w.measured),
        Number(w.integrated),Number(w.modelDepth!=null),w.merit,w.reviewed?.merit ?? w.merit]),
    },
    specialtySummary,
    visualReview: { highlight:layout.highlight, limit:layout.limit,lines: layout.lines, pages:layout.pages, reviewed:layout.reviewed, reasons:layout.reasons },
    educationHint: knownEducation ? undefined : f.pdfSource ?
      "没能确认教育经历，请核对 PDF 里的学校、专业和学历。" : "还没看到教育经历，可以补上学校、专业和学历。",
    layoutBasis: lacksLayout ? f.scanPages?.length ? "扫描页缺少可靠的排版依据，视觉排版未计入综合分。" : "排版依据不足，未计入综合分。请确认原稿预览加载完整后复评。" : "",
    ...base,
    dimensions: base.dimensions.map(({ label, ids }) => ({ label, ids })),
    splitReason,
    projectFocus,
    // Keep the project exercise available even when only a placement is scored.
    projectExercise: !planned[1].plan && !career?.limited && projectPlan?.stages[1].steps.length
      ? {title:projectPlan.stages[1].title, steps:projectPlan.stages[1].steps} : undefined,
    groups: planned,
    overview: overview(history, projects, papers),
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
      const specialties = r.abilities.filter(a => !a.scoped && !a.weight && a.level >= .75 && a.sources.includes(name)).map(a => a.name);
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
        if (abilities.some(a=>a.scoped) || primary.abilities.some(a=>a.scoped)) return current;
        const gain = fit.flatMap(l => l.parts || []).reduce((n,p) =>
          n + Math.max(0, p.max * (stage === 3 && fitPlan?.verifiedSkill === p.name
            ? 1 : affected.includes(p.name) ? level : 0) - p.earned), 0);
        return Math.min(100,Math.round(100*(sum(fit,"earned")+gain)/sum(fit,"max")));
      });
      return {name:name || "目标岗位", specialties, byJD, hasJD:requirements.length>0, available, scores,
        strengths:names(.75,2), verified:abilities.filter(a=>a.level===1 && !a.scoped).map(a=>a.name),
        specialized:abilities.filter(a=>a.scoped && a.level===1).map(a=>a.name),
        core:abilities.filter(a=>a.scoped && a.level>=.9 && a.level<1).map(a=>a.name),transferable:names(.5,.75),
        applied:names(.75,.9),
        pending:abilities.filter(a=>a.label==="未核实实践" && !a.track).map(a=>a.name),
        missing:abilities.filter(a=>a.level<.75 && a.label!=="未核实实践").map(a=>a.name), requirements, jdMatch};
    }),
    scenarios,
    applications, growthOptions,
    strategy:
      total == null
        ? undefined
        : strategy(
            r,
            history,
            contribution?.entry!=null?[f.entries[contribution.entry].title]:[],
            product?.entry!=null?f.entries[product.entry].title:undefined,
          ),
    extra,
    core,
    denominator,
    raw,
    total,
    standing: standing(total),
    portraits, portrait: portraits[0] ?? null,
  };
}
