import type {ReviewLimits} from "./scoring/judgment";
import { entryEvidence } from "./practice";
import { pointRole } from "./structure";
import type { Entry, Evaluation } from "./engine";
import { asserted, substantiated } from "./claims";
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
export function assessWork(e: Entry, r: Evaluation, evidence=entryEvidence(e,r.target.roles[0]), limits?:ReviewLimits) {
  const header = e.heading || e.title;
  const title = header.split(/[|｜]/)[0].trim();
  const roleText = compact(header.split(/[|｜]/).slice(1).join(" ") || header);
  const bullets = e.points
    .filter((t) => pointRole(t) === "正文")
    .map(asserted)
    .filter(
      (t) =>
        action.test(t) &&
        !/未参与|未负责|未使用|没有使用|从未|尚未实现/.test(t) &&
        !/^熟悉|^掌握|^了解|^技术栈/.test(t),
    );
  const text = bullets.join("。");
  const employer = classifyEmployer(e.employer ? e.employer+" | "+header : header,e.group,r.target.roles[0] ?? "",text);
  const scope = jobScope.find(([re]) => re.test(header.split(/[|｜]/).slice(1).join(" ") + " " + text));
  const type =
    placement({ ...e, title: header }) ||
    (/实习|intern/i.test(e.group + header) ? "实习" : "工作");
  const main = r.target.roles[0] || "";
  const needs = blend({ ...r.target, roles: [] }).filter((a) => a.weight > 0 && (!main || !languageOnly(a.name)));
  const jdHits = needs.filter((n) => bullets.some((t) => n.test(t))).length;
  const fits = r.target.roles.slice(0,1)
    .map((role) => {
      const exact =
        !!role &&
        (Object.hasOwn(titles, role)
          ? titles[role].test(roleText) ||
            (role === "AI Infra" && titles[role].test(title))
          : roleText.toLowerCase().includes(compact(role).toLowerCase()));
      const skills = Object.hasOwn(profiles, role) ? [...profiles[role], ...(specialties[role] ?? [])] : [];
      const matches = skills.filter((name) =>
        bullets.some((t) => vocabulary[name].test(t)),
      );
      const direct =
        (matches.length >= 2 && matches.some(n=>specialties[role]?.includes(n))) ||
        matches.some(
          (n) => !["可靠性", "工程质量", "性能优化", "效果评测"].includes(n),
        ) || bullets.some((t) => t.includes(role));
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
      return {
        role,
        exact,
        matches,
        points: fit,
        direct,
      };
    })
    .sort((a, b) => b.points - a.points);
  const best = fits[0];
  const general = !main && !needs.length;
  const relevant = general || !!best?.direct || jdHits > 0;
  const match = general
    ? 18
    : needs.length
      ? Math.round(
          (main ? best.points * 0.8 : 0) +
            ((main ? 5 : 25) * jdHits) / needs.length,
        )
      : best?.points || 0;
  // Attribution is local to the action, never inferred from an employer or a result alone.
  const explicit = bullets.some(t => t.split(/[。；]/).some(clause =>
    !/(?:导师|团队|同事|他人|负责人)(?:独立)?(?:主导|负责|完成|实现|设计)|仅协助|旁听|计划负责|未负责|未主导|不负责|未独立|非本人/.test(clause) &&
    /主导|独立(?:负责|实现|开发|完成|设计|承担)|负责(?!人)|牵头|自主设计/.test(clause)
  ));
  // Implementation can establish personal work without implying leadership.
  const contributed = evidence.tasks.some(t => t.mechanism && t.text.split(/[。；]/).some(part =>
    !/团队|导师|他人|同事|负责人|配合|协助|旁听|参与|跟随|学习|尚未|计划|未实现|未负责|未主导|不负责|拟开发|由.+完成/.test(part) &&
    (part.match(/实现|设计|重构|改造|改用|改为|构建|开发|接入|编排|搭建|修复|增加|扩展|重写|完成|引入|编写|部署|优化|训练|评估|微调|回放/g)?.length ?? 0) >= 2
  ));
  const owned = explicit || contributed;
  const live = evidence.tasks.some(t=>t.live);
  const detail = evidence.best;
  const verified = detail?.verified || bullets.some(substantiated);
  const measured = evidence.verified.some(task => task.measured) || bullets.some(
    (t) =>
      substantiated(t) &&
      /\d/.test(t) &&
      /降低|缩短|提升|从|降至|提高|故障注入|压测|对照|回归|准确率|延迟|吞吐|覆盖/.test(
        t,
      ),
  );
  const transferable = !relevant && !!best?.matches.length && owned && measured && evidence.engineering > 0;
  const comparison = bullets.some(t=>/(?:由|从)\s*\d[^。；]{0,28}(?:提高|提升|增长|缩短|降低|下降|减少|降|升)?(?:到|至)\s*\d/.test(t));
  const transferCredit = transferable ? 3 + Number(evidence.constraints>0) +
    (comparison && evidence.engineering>=.5 ? 3 : 0) : 0;
  const core =
    scope?.[1] === "核心系统" ||
    /核心研发|核心团队/i.test(header);
  // The employer tier is awarded exclusively by scoreMedals.
  const baseline = 11;
  const team = core ? 10 : scope ? scope[2] / 2 : 6;
  const localOwnership = explicit ? 15 : contributed
    ? 13
    : !bullets.length
      ? 0
      : bullets.every(t => /(?:^|[：:，。])\s*(?:我|本人)?(?:协助|配合)(?:导师|团队|同事|他人|负责人|工程师|完成|开发|实现|测试|维护|排查|处理|设计|搭建|推进)/.test(t))
        ? 6
        : 10;
  const ownership = Math.min(localOwnership, Math.round(15*(limits?.ownership ?? 1)));
  const depth = Math.min(evidence.depth, Math.round(15*(limits?.design ?? 1)));
  const validated = owned && evidence.verified.some(t=>t.controlled && t.depth>=12);
  const accepted = owned && evidence.verified.some(t=>t.accepted);
  const reproduced = owned && evidence.verified.some(t=>t.reproduced);
  const localOutput = (live ? 7 : accepted ? 6 : validated || reproduced ? 5 : 0) + (verified ? 4 : 0) + (measured ? 4 : reproduced ? 3 : 0);
  const output = Math.min(localOutput, Math.round(15*(limits?.validation ?? 1)));
  // Eligibility, placement and delivery tiers depend on observed work.
  // Capping an item must not also push the same evidence below a tier.
  const quality = localOwnership + evidence.depth + localOutput;
  const placementLift =
    relevant && owned && quality >= 20 && /暑期|转正导向/.test(type) ? 3 : 0;
  // Verified deliveries can still reach 100 regardless of employer.
  const integrated = evidence.verified.some(t=>t.measured && t.live);
  const delivery = verified && owned && live && measured
    ? integrated ? detail?.observational ? 4 : 9 : 3
    : relevant && accepted ? 4 : relevant && (validated || reproduced) ? 3 : 0;
  const raw = baseline + delivery + team + match + quality + placementLift;
  const cap = !bullets.length
    ? 0
    : !relevant
      ? 55
      : quality < 20
        ? 65
        : quality < 30
          ? 85
          : 100;
  const merit = Math.max(0, Math.min(cap, Math.round(raw)));
  const reduction = quality - (ownership + depth + output);
  const reviewed = reduction > 0 ? {
    ownership, depth, output,
    merit: Math.max(0, Math.min(cap, Math.round(raw - reduction))),
  } : undefined;
  const role = best?.role || "目标岗位";
  const summary = !text
    ? "未识别到具体职责。"
    : general
      ? "这段经历体现了你在实际工作中的交付范围。"
      : best?.direct
        ? "你在" +
          (best.matches.slice(0, 2).join("、") || role) +
          "上的实践" +
          (best.exact ? "直接对应" : "可以迁移到") +
          role +
          "方向。"
        : transferable ? "「"+best.matches.join("、")+"」有可迁移的工程实践，仍需区分原任务和目标岗位的使用场景。" : jdHits
          ? "你的具体任务与目标岗位的要求有交集。"
          : best?.exact
            ? "岗位名称与目标方向一致，具体任务对核心能力的支撑较少。"
            : "这段实践与目标岗位的直接联系较弱。";
  return {
    title,
    transferable,
    transferCredit,
    delivery,
    ongoing: /至今|至现在|(?:^|[-—–~至\s|｜])(?:在职中?|在岗|现在|present|now|current)(?=$|[\s|｜)）])/i.test(header),
    type,
    summary,
    merit,
    match,
    quality,
    ...(reviewed ? { reviewed } : {}),
    output: localOutput,
    measured,
    owned,
    ownership: localOwnership,
    skills: best?.matches ?? [],
    live,
    depth: evidence.depth,
    platform: employer?.platform,
    promotion: employer?.promotion,
    hasWorkEvidence: bullets.length > 0,
    team: scope?.[1],
    relevant,
  };
}
export type WorkRecord = Omit<
  ReturnType<typeof assessWork>,
  "ownership" | "skills" | "output" | "ongoing" | "transferable" | "transferCredit" | "delivery"
> & { entry: number; ongoing?: boolean; transferable?: boolean; transferCredit?: number; delivery?: number; output?:number; ownership?: number; skills?: string[] };
export function workScore(records: WorkRecord[], stage: string) {
  const [best, ...rest] = records;
  if (!best?.merit) return 0;
  const earned = (w: WorkRecord) => w.reviewed?.merit ?? w.merit;
  const strong = (w: WorkRecord) =>
    w.relevant && w.match >= 14 && w.quality >= 30 && w.merit >= 75;
  const excellent = (w: WorkRecord) =>
    strong(w) && w.measured && w.owned && w.depth >= 10 && w.live;
  const allInterns = records.every((w) => w.type !== "工作");
  // Later hiring stages call for more independent delivery. The same proof
  // should reduce the gap, even when the applicant has only one placement.
  const proven = records.filter(w => w.relevant && w.owned && w.depth > 0 && (w.measured || w.live)).length;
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
      (repeated && !w.depth && !w.measured && !w.live ? 0.5 : 1);
    return sum + Math.round((i ? 15 : 21) * (earned(w) / 100) * factor);
  }, 0);
  const peak =
    (excellent(best) ? 10 : strong(best) && best.depth >= 10
      ? best.live ? 5 : 1 : 0) +
    (excellent(best) && best.merit === 100 && /暑期|转正导向/.test(best.type)
      ? 2
      : 0);
  const sustained = records.length === 3 && records.every(excellent) ? 5 :
    Math.max(0, records.filter(w => w.relevant && w.owned && w.depth >= 9 && w.match >= 14 && (w.measured || w.live)).length - 1) * 2;
  return Math.max(
    0,
    Math.min(150, earned(best) + peak + additional + sustained - penalty),
  );
}
