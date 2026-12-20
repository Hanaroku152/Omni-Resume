import { originalQuote } from "./anchors";
import type {ReviewLimits} from "./scoring/judgment";
import { domainWork, skillInContext } from "./roleEvidence";
import { entryEvidence, trackFor, verifiedDepth } from "./practice";
import { pointRole } from "./structure";
import type { Entry, Evaluation } from "./engine";
import { actorClaims, asserted, substantiated } from "./claims";
import { jobScope } from "./competitionPolicy";
import { classifyEmployer } from "./employer";
import { profiles, specialties, vocabulary, blend, languageOnly } from "./profiles";
import { placement } from "./research";

const titles: Record<string, RegExp> = {
  后端开发: /后端|后台开发|后台研发|服务端|backend|server.side|Java开发/i,
  "Agent 开发": /agent|智能体|AI应用|大模型应用/i,
  大模型应用: /大模型|LLM|AI应用|智能体/i,
  前端开发: /前端|web开发|front.end/i,
  推荐算法: /推荐|搜广推|排序/,
  搜索广告: /搜索|广告算法|搜广推/,
  "AI Infra": /infra|推理引擎|推理系统|训练平台|模型服务|高性能计算/i,
  客户端开发: /客户端|移动开发|Android|iOS/i,
  测试开发: /测试开发|测开|质量工程|SDET/i,
  大模型算法: /大模型算法|预训练|模型训练|LLM算法/i,
};
const compact = (s: string) => s.replace(/\s/g, "");
const action =
  /执行.{0,20}(?:去重|训练|微调|验证|压测|测试)|参与|协助|配合|引入|承担|主导|负责|实现|设计|开发|提供|改为|采用|复现|定位|联调|改用|重构|搭建|构建|优化|解决|编写|部署|上线|维护|训练|修复|验证|提出|独立/;
export function assessWork(e: Entry, r: Evaluation, evidence=entryEvidence(e,r.target.roles[0]), review?:ReviewLimits | ((point?:number)=>ReviewLimits), entry?: number) {
  const header = e.heading || e.title;
  const title = header.split(/[|｜]/)[0].trim();
  const roleText = compact(header.split(/[|｜]/).slice(1).join(" ") || header);
  const ownerReview = entry==null ? undefined : r.checks.find(c=>{
    if(c.entry!==entry || c.id!=="M6" || ![0,1,2,3].includes(c.responsibility??-1) ||
       (c.state!=="pass" && c.state!=="partial")) return false;
    const ref=c.comments?.[0]?.refs[0];
    return ref?.exact && ref.exact===c.quote && (ref.source==null || ref.source===entry) &&
      ref.point!=null && originalQuote(e.points[ref.point]??"",ref.exact);
  });
  const w=ownerReview?.workEvidence;
  const model=w && originalQuote(e.points[w.point]??"",w.quote) ? w : undefined;
  const pendingPlacement = /未入职|拟入职|待入职|尚未到岗|待到岗|仅获录用|仅获\s*offer|实习意向/i.test(header);
  const bullets = model ? (ownerReview?.responsibility ? e.points : []) : (pendingPlacement ? [] : e.points)
    .filter((t) => pointRole(t) === "正文")
    .flatMap(actorClaims)
    .map(asserted)
    .filter(
      (t) =>
        action.test(t.replace(/上线后/g,"")) &&
        !/未参与|未负责|未使用|没有使用|从未|尚未实现/.test(t) &&
        !/^熟悉|^掌握|^了解|^技术栈/.test(t),
    );
  const text = bullets.join("。");
  const type =
    placement({ ...e, title: header }) ||
    (/实习|intern/i.test(e.group + header) ? "实习" : "工作");
  const role = r.target.roles[0] || "";
  const track = trackFor(role);
  const sentences = bullets.flatMap(b=>b.split(/[。；;！\n]/)).filter(Boolean);
  const needs = blend({ ...r.target, roles: [] }).filter((a) => a.weight > 0 && (!role || !languageOnly(a.name)));
  const jdHits = needs.filter(n => sentences.some(t => n.test(t) && skillInContext(n.name,t,role))).length;
  const exact =
    !!role &&
    (Object.hasOwn(titles, role)
      ? titles[role].test(roleText) ||
        (role === "AI Infra" && titles[role].test(title))
      : roleText.toLowerCase().includes(compact(role).toLowerCase()));
  const skills = Object.hasOwn(profiles,role) ? [...profiles[role], ...(specialties[role] ?? [])] : [];
  const matches = model ? r.directions[0]?.abilities.filter(a=>a.entry===entry && a.scoped && a.level>0).map(a=>a.name) ?? [] : skills.filter((name) =>
    sentences.some(t => vocabulary[name].test(t) && skillInContext(name,t,role)),
  );
  const directTasks=(e.directTasks??[]).filter(t=>t.role===role && asserted(e.points[t.index]??"").includes(t.method.replace(/[。；]$/,"")));
  const linked=(s:string)=>directTasks.some(t=>s.includes(t.method.replace(/[。；]$/,"")));
  const specific = model ? model.fit>=13 : bullets.some(linked) || sentences.some(t => domainWork(track?.name ?? role,t,exact));
  const direct = model || track ? specific : !!role && (matches.some(
    n => !["可靠性","工程质量","性能优化","效果评测"].includes(n),
  ) || bullets.some(t => t.includes(role)));
  const fit = direct
    ? exact
      ? 25
      : matches.length >= 2
        ? 22
        : 18
    : exact
      ? 12
      : matches.length
        ? 8
        : 0;
  const general = !role && !needs.length;
  const relevant = model ? general || direct : general || direct || (jdHits > 0 && !track);
  const match = model ? model.fit : general
    ? 18
    : needs.length
      ? Math.round(
          (role ? fit * 0.8 : 0) +
            ((role ? 5 : 25) * jdHits) / needs.length,
        )
      : fit;
  // A strong result on an unrelated task must not substantiate another
  // role. Keep the full employment status separate from scored evidence.
  const inScope = (text:string) => !!model || !direct || !track || linked(text) || domainWork(track.name,text,exact);
  const relevantBullets = bullets.filter(inScope);
  const tasks = bullets.length ? evidence.tasks.filter(t=>inScope(t.text)) : [];
  const verifiedTasks = tasks.filter(t=>t.verified);
  const responsibility=ownerReview?.responsibility;
  // Legacy and offline reviews have no anchored responsibility level.
  const explicit = responsibility==null && relevantBullets.some(t => t.split(/[。；]/).some(clause =>
    !/(?:导师|团队|同事|他人|负责人)(?:独立)?(?:主导|负责|完成|实现|设计)|仅协助|旁听|计划负责|未负责|未主导|不负责|未独立|非本人/.test(clause) &&
    /主导|独立(?:负责|实现|开发|完成|设计|承担)|负责(?!人)|牵头|自主设计/.test(clause)
  ));
  // Implementation can establish personal work without implying leadership.
  const contributed = responsibility==null && tasks.some(t => t.mechanism && t.text.split(/[。；]/).some(part =>
    !/团队|导师|他人|同事|负责人|配合(?:他人|团队|同事|导师)|协助|旁听|参与|跟随|正在学习|尚未|计划(?:实现|开发|完成)|未实现|未负责|未主导|不负责|拟开发|由.+完成/.test(part) &&
    (part.match(/实现|设计|重构|改造|改用|改为|构建|开发|接入|编排|搭建|修复|增加|扩展|重写|完成|引入|编写|部署|优化|训练|评估|微调|回放/g)?.length ?? 0) >= 2
  ));
  const owned = bullets.length > 0 && (responsibility!=null ? responsibility>=2 : explicit || contributed);
  const modelDepth = responsibility ? ownerReview?.designDepth : model ? 0 : undefined;
  const taskDepth = modelDepth ?? verifiedDepth(verifiedTasks);
  const live = model?.live ?? (!!bullets.length && evidence.tasks.some(t=>t.live));
  const deployed = tasks.some(t=>t.live);
  const verified = verifiedTasks.length > 0 || relevantBullets.some(substantiated);
  const measured = model ? model.measured : verifiedTasks.some(task => task.measured) || relevantBullets.some(
    (t) =>
      substantiated(t) &&
      /\d/.test(t) &&
      /降低|缩短|提升|从|降至|提高|故障注入|压测|对照|回归|准确率|延迟|吞吐|覆盖/.test(
        t,
      ),
  );
  // A cross-role judgement must point back to the same measured task.
  // It can support transfer, not a direct role match or a platform uplift.
  const crossRole = !relevant && r.target.stage === "转岗" && entry != null &&
    r.directions[0]?.abilities.find(a => a.scoped && a.weight > 0 && !a.language &&
      a.entry === entry && a.level >= .75 && a.excerpt &&
      verifiedTasks.some(t => t.measured && t.mechanism && t.text.includes(a.excerpt!)));
  if (crossRole && !matches.includes(crossRole.name)) matches.push(crossRole.name);
  const transferable = model ? !relevant && model.fit>0 : !relevant && (crossRole || matches.some(n=>!["效果评测","工程质量"].includes(n))) &&
    owned && measured && evidence.engineering > 0;
  const comparison = bullets.some(t=>/(?:由|从)\s*\d[^。；]{0,28}(?:提高|提升|增长|缩短|降低|下降|减少|降|升)?(?:到|至)\s*\d/.test(t));
  const transferCredit = model ? (transferable ? Math.round(model.fit*7/12) : 0) : transferable ? 3 + Number(evidence.constraints>0) +
    (comparison && evidence.engineering>=.5 ? 3 : 0) : 0;
  // Keep the existing 15-point evidence channels for historical reports
  // and scoped model limits. Each contributes up to 20 to a new placement.
  const scope = model ? undefined : jobScope.find(([re]) => re.test(relevantBullets.join("。"))) ??
    jobScope.find(([re]) => re.test(header.split(/[|｜]/).slice(1).join(" ")));
  const core = scope?.[1] === "核心系统" || (!scope && /核心研发|核心团队/.test(header));
  const team = model ? model.scope : core ? 10 : scope ? scope[2] / 2 : 6;
  const localOwnership = responsibility!=null ? [0,8,13,15][responsibility] : explicit ? 15 : contributed ? 13 : !relevantBullets.length ? 0 :
    relevantBullets.every(t => /(?:^|[：:，。])\s*(?:我|本人)?(?:仅)?(?:协助|配合)(?:导师|团队|同事|他人|负责人|工程师|完成|开发|实现|测试|维护|排查|处理|设计|搭建|推进|优化|训练|编写|构建)/.test(t)) ? 6 : 10;
  // A bounded experiment, reproduced fix or accepted artifact can be a
  // delivery in its own right. Never infer a production launch from it.
  const comparable = (t: typeof evidence.tasks[number]) => t.measured && !t.observational &&
    (!track || t.matches.includes(track) || t.controlled || track.check.test(t.text));
  const validated = verifiedTasks.some(comparable);
  const accepted = verifiedTasks.some(t => t.accepted);
  const reproduced = verifiedTasks.some(t => t.reproduced);
  const delivered = model ? model.delivery>=8 : deployed || validated || accepted || reproduced;
  const integrated = model ? model.delivery>=10 : verifiedTasks.some(t =>
    (t.measured && (t.live || t.accepted)) || comparable(t) || (t.reproduced && t.trade));
  const localOutput = model ? model.delivery : (deployed || validated || reproduced ? 7 : accepted ? 6 : 0) +
    (verified ? 4 : 0) + (measured ? 4 : reproduced ? 3 : 0);
  const quality = localOwnership + taskDepth + localOutput;
  const limits = typeof review === "function" ? review(tasks[0]?.index) : review;
  // M6 partial can describe delivery quality. Its explicit scope already priced ownership.
  const ownership = responsibility!=null ? localOwnership :
    Math.min(localOwnership, Math.round(15*(limits?.ownership ?? 1)));
  const depth = modelDepth ?? Math.min(taskDepth, Math.round(15*(limits?.design ?? 1)));
  const output = model ? localOutput : Math.min(localOutput, Math.round(15*(limits?.validation ?? 1)));
  // Employer recognition is independent of technical proof. The full
  // differential requires a relevant task, not just a logo or an offer.
  const employer = bullets.length ? classifyEmployer(e.employer ? e.employer+" | "+header : header,
    e.group,role,relevantBullets.join("。"),e.points.join("。")) : undefined;
  const tier = employer?.platform;
  const platformPoints = tier === "S+" || tier === "研究机构" ? 15 :
    tier === "S" ? 12 : tier === "A" ? 9 : tier === "B" ? 6 : 4;
  const platformCredit = relevant ? platformPoints : 4;
  const placementLift = relevant && owned && quality >= 20 && /暑期|转正导向/.test(type) ? 2 : 0;
  const raw = platformCredit + team + match * .6 + quality * 4/3 + placementLift;
  const cap = !bullets.length ? 0 : !relevant ? 55 : 100;
  const merit = Math.max(0, Math.min(cap, Math.round(raw)));
  const reduction = quality - (ownership + depth + output);
  const reviewed = reduction > 0 ? {
    ownership, depth, output,
    merit: Math.max(0, merit - Math.round(reduction * 4/3)),
  } : undefined;

  const summary = model && !general
    ? direct ? "本人任务与主方向直接相关。" : model.fit ? "这段经历体现了可迁移的实践能力。" : "尚未确认与主方向直接相关的本人实践。"
    : !text
    ? "未识别到具体职责。"
    : general
      ? "这段经历体现了你在实际工作中的交付范围。"
      : direct
        ? "你在" +
          (matches.slice(0, 2).join("、") || role) +
          "上的实践" +
          (exact ? "直接对应" : "可以迁移到") +
          role +
          "方向。"
        : transferable ? "「"+matches.join("、")+"」有可迁移的工程实践，仍需区分原任务和目标岗位的使用场景。" : jdHits
          ? "你的具体任务与目标岗位的要求有交集。"
          : exact
            ? "岗位名称与目标方向一致，具体任务对核心能力的支撑较少。"
            : "这段实践与目标岗位的直接联系较弱。";
  return {
    title,
    ...(modelDepth!=null && {designQuote:ownerReview?.quote}),
    ...(model && {deliveryQuote:model.quote}),
    transferable,
    transferCredit,
    delivered, integrated, proofIndex: model?.point ?? tasks[0]?.index,
    employer: employer?.employer,
    ongoing: /至今|至现在|(?:^|[-—–~至\s|｜])(?:在职中?|在岗|现在|present|now|current)(?=$|[\s|｜)）])/i.test(header),
    type,
    summary,
    merit,
    match,
    quality,
    ...(reviewed ? { reviewed } : {}),
    output: localOutput,
    measured,
    ...(responsibility!=null ? { responsibility } : {}),
    owned,
    ownership: localOwnership,
    skills: matches,
    live,
    depth: taskDepth,
    ...(modelDepth!=null ? {modelDepth} : {}),
    platform: employer?.platform,
    promotion: employer?.promotion,
    hasWorkEvidence: bullets.length > 0,
    team: scope?.[1],
    relevant,
  };
}
export type WorkRecord = Omit<
  ReturnType<typeof assessWork>,
  "designQuote" | "deliveryQuote" | "ownership" | "skills" | "output" | "ongoing" | "transferable" | "transferCredit" | "delivered" | "integrated" | "employer" | "proofIndex"
> & { entry: number; ongoing?: boolean; transferable?: boolean; transferCredit?: number; delivered?: boolean; integrated?: boolean; proofIndex?: number; employer?: string; output?:number; ownership?: number; skills?: string[] };
// Merge split assignments at the same employer before counting placements.
// Gaps and transitions between internships and full-time jobs remain distinct.
export function placementRepresentatives(records: WorkRecord[], entries: Entry[], rotations?: import("./perspective").Portfolio["rotations"]) {
  const periods = records.map(w => {
    const e = entries[w.entry];
    const header = e.heading || e.title;
    const dates = [...header.matchAll(/(20\d{2})[年./-](1[0-2]|0?[1-9])(?!\d)/g)]
      .map(m => Number(m[1])*12 + Number(m[2]));
    const name = w.employer || e.employer || header.split(/[｜|]/)[0].trim();
    const identity = (w.employer || e.employer || /公司|集团|研究院|实验室|企业/.test(name))
      ? name.replace(/\s/g,"") : "#"+w.entry;
    const key = identity + (w.type === "工作" ? "/job" : "/intern");
    return {w, key, start: dates[0], end: w.ongoing ? Infinity : dates[1]};
  }).sort((a,b)=>a.key.localeCompare(b.key) || (a.start ?? Infinity)-(b.start ?? Infinity));
  const keep = new Set<number>();
  let last: typeof periods[number] | undefined;
  const priority = new Map(records.map((w,i)=>[w,i]));
  for (const period of periods) {
    const previous = last;
    const distinct = previous && rotations?.some(pair=>pair[0].entry!==pair[1].entry &&
        pair.every(ref => (ref.entry===previous.w.entry || ref.entry===period.w.entry) &&
          entries[ref.entry].points[ref.point]?.includes(ref.quote)));
    if (distinct || !last || period.key !== last.key || (last.end != null && period.start != null && period.start > last.end+1)) {
      last = period;
    } else {
      if (priority.get(period.w)! < priority.get(last.w)!) {
        keep.delete(last.w.entry);
        last.w = period.w;
      }
      last.end = Math.max(last.end ?? 0,period.end ?? 0);
    }
    keep.add(last.w.entry);
  }
  return keep;
}

export function directWork(w: WorkRecord) {
  return w.relevant && w.match >= 14 && w.hasWorkEvidence !== false;
}
export function provenWork(w: WorkRecord) {
  return directWork(w) && w.owned && w.quality >= 25 &&
    w.delivered !== false;
}

export function workScore(records: WorkRecord[], stage: string) {
  const [best, ...rest] = records;
  if (!best?.merit) return 0;
  const earned = (w: WorkRecord) => w.reviewed?.merit ?? w.merit;
  const strong = (w: WorkRecord) =>
    directWork(w) && w.quality >= 30;
  const excellent = (w: WorkRecord) =>
    strong(w) && w.owned && w.depth >= 10 && (w.integrated ?? (w.measured && w.live));
  const allInterns = records.every((w) => w.type !== "工作");
  // Later hiring stages call for more independent delivery. The same proof
  // should reduce the gap, even when the applicant has only one placement.
  // Model delivery already contributes up to 20 points to merit. Stage
  // experience counts independent assignments, not a second delivery grade.
  const proven = records.filter(w => w.modelDepth == null ? provenWork(w) :
    w.relevant && w.owned && w.hasWorkEvidence !== false).length;
  const penalty = stage === "社招" && allInterns ? 20 :
    Math.max(0, (stage === "暑期实习" ? 5 : stage === "应届校招" ? 10 : 0) - 3 * proven);
  const covered = new Set(best.skills);
  const additional = rest.reduce((sum, w, i) => {
    if (!w.relevant) return sum + (best.relevant && w.transferable ? Math.round((w.transferCredit ?? 0) / (i+1)) : 0);
    // Avoid a cliff just below the strong-work threshold.
    const evidence = Math.min(1, w.match / 14, w.quality / 30, w.merit / 75);
    const repeated = w.skills?.length && w.skills.every((s) => covered.has(s));
    w.skills?.forEach((s) => covered.add(s));
    // Preserve credit for a distinct verified delivery even when the skill overlaps.
    const factor =
      (0.38 + 0.62 * evidence ** 2) *
      (repeated && !w.depth && !w.measured && !w.delivered ? 0.5 : 1) *
      (w.owned ? 1 : .65);
    return sum + Math.round((i ? 15 : 21) * (earned(w) / 100) * factor);
  }, 0);
  const legacyPeak =
    (excellent(best) ? 10 : strong(best) && best.depth >= 10
      ? best.delivered ? 5 : 1 : 0) +
    (excellent(best) && best.merit === 100 && /暑期|转正导向/.test(best.type)
      ? 2
      : 0);
  // Model grades already include depth and verification. Avoid paying
  // the same evidence again at the 8/10 delivery thresholds.
  const peak = best.modelDepth == null ? legacyPeak : 0;
  const legacy = records.filter(w=>w.modelDepth==null);
  const sustained = legacy.length === 3 && legacy.every(excellent) ? 5 :
    Math.max(0, legacy.filter(w => provenWork(w) && w.depth >= 9).length - 1) * 2;
  return Math.max(
    0,
    Math.min(150, earned(best) + peak + additional + sustained - penalty),
  );
}
