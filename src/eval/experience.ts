import { pointRole } from "./structure";
import type { Entry, Evaluation } from "./engine";
import { asserted, substantiated } from "./claims";
import { platforms, jobScope } from "./competitionPolicy";
import { profiles, vocabulary, blend } from "./profiles";
import { placement } from "./research";

const titles: Record<string, RegExp> = {
  后端开发: /后端|服务端|backend|server.side|Java开发/i,
  "Agent 开发": /agent|智能体|AI应用|大模型应用/i,
  大模型应用: /大模型|LLM|AI应用|智能体/i,
  前端开发: /前端|web开发|front.end/i,
  推荐算法: /推荐|搜广推|排序/,
  搜索广告: /搜索|广告算法|搜广推/,
  "AI Infra": /infra|推理引擎|训练平台/i,
  客户端开发: /客户端|移动开发|Android|iOS/i,
  大模型算法: /大模型算法|预训练|模型训练/,
};
const compact = (s: string) => s.replace(/\s/g, "");
const action =
  /承担|主导|负责|实现|设计|开发|提供|改为|采用|复现|定位|联调|改用|重构|搭建|构建|优化|解决|编写|部署|上线|维护|训练|修复|验证|提出|独立/;
export function assessWork(e: Entry, r: Evaluation) {
  const header = e.heading || e.title;
  const title = header.split(/[|｜]/)[0].trim();
  const roleText = compact(header.split(/[|｜]/).slice(1).join(" ") || header);
  const bullets = e.points.filter(t=>pointRole(t)==='正文')
    .map(asserted)
    .filter(
      (t) =>
        action.test(t) &&
        !/未参与|未负责|未使用|没有使用|从未|尚未实现/.test(t) &&
        !/^熟悉|^掌握|^了解|^技术栈/.test(t),
    );
  const text = bullets.join("。");
  const platform = platforms.find(([re]) => re.test(header.trim()));
  const scope = jobScope.find(([re]) => re.test(header + " " + text));
  const type =
    placement({ ...e, title: header }) ||
    (/实习|intern/i.test(e.group + header) ? "实习" : "工作");
  const main = r.target.roles[0] || "";
  const needs = blend({ ...r.target, roles: [] }).filter((a) => a.weight > 0);
  const jdHits = needs.filter((n) => bullets.some((t) => n.test(t))).length;
  const fits = r.target.roles
    .map((role, i) => {
      const exact =
        !!role &&
        (Object.hasOwn(titles, role)
          ? titles[role].test(roleText)
          : roleText.toLowerCase().includes(compact(role).toLowerCase()));
      const skills = Object.hasOwn(profiles, role) ? profiles[role] : [];
      const matches = skills.filter((name) =>
        bullets.some((t) => vocabulary[name].test(t)),
      );
      const direct =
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
        points: Math.max(0, fit - (i ? 3 : 0)),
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
  const owned = /主导|独立|负责|牵头|自主设计/.test(text);
  const live =
    /上线(?!前|准备|计划)|投产|日活|日均|团队使用|生产环境|落地|交付|部署/.test(
      text,
    );
  const verified = bullets.some(substantiated);
  const measured = bullets.some(
    (t) =>
      substantiated(t) &&
      /\d/.test(t) &&
      /降低|缩短|提升|从|降至|提高|故障注入|压测|对照|回归|准确率|延迟|吞吐|覆盖/.test(
        t,
      ),
  );
  const complexity = [
    /并发|分布式|多仓|跨端|多实例|负载|高峰|多模型/,
    /一致性|幂等|冲突|补偿|重试|恢复|容错|异常|隔离|回滚/,
    /调度|编排|异步|分片|队列|索引|协议|解耦|架构/,
    /压测|评测|实验|训练|消融|召回|推理|蒸馏|微调|排障/,
  ].filter((re) => re.test(text)).length;
  const trade = /改为|改用|对照|相比|瓶颈|权衡|替代|取舍|故障注入/.test(text);
  const core =
    scope?.[1] === "核心系统" ||
    /核心研发|核心团队|AI\s*Lab|研究院/i.test(header);
  const elite = platform?.[1] === "S" && core && complexity >= 2;
  const specialist = platform?.[1] === "基础模型" || platform?.[1] === "研究机构";
  // A specialist employer only carries its full signal for aligned work.
  const prestige = elite ? 20 : !platform ? 11 :
    specialist && (!relevant || !/模型|算法|研究|训练|推理|评测|实验|论文|科研|Agent/i.test(roleText + text))
      ? 18 : platform[2];
  const team = core ? 10 : scope ? scope[2] / 2 : 6;
  const ownership = owned ? 15 : bullets.length ? 10 : 0;
  const depth = Math.min(15, complexity * 5 + (trade ? 4 : 0));
  const output = (live ? 7 : 0) + (verified ? 4 : 0) + (measured ? 4 : 0);
  const quality = ownership + depth + output;
  const placementLift =
    relevant && owned && quality >= 20 && /暑期|转正导向/.test(type) ? 3 : 0;
  const raw = prestige + team + match + quality + placementLift;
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
        : jdHits
          ? "你的具体任务与目标岗位的要求有交集。"
          : best?.exact
            ? "岗位名称与目标方向一致，具体任务对核心能力的支撑较少。"
            : "这段实践与目标岗位的直接联系较弱。";
  return {
    title,
    type,
    summary,
    merit,
    match,
    quality,
    measured,
    owned,
    live,
    depth,
    platform: elite ? "S+" : platform?.[1],
    team: scope?.[1],
    relevant,
  };
}
export type WorkRecord = ReturnType<typeof assessWork> & { entry: number };
export function workScore(records: WorkRecord[], stage: string) {
  const [best, ...rest] = records;
  if (!best?.merit) return 0;
  const strong = (w: WorkRecord) =>
    w.relevant && w.match >= 14 && w.quality >= 30 && w.merit >= 75;
  const excellent = (w: WorkRecord) =>
    strong(w) && w.measured && w.owned && w.depth >= 10 && w.live;
  const allInterns = records.every((w) => w.type !== "工作");
  const penalty =
    stage === "暑期实习"
      ? 5
      : stage === "应届校招"
        ? 10
        : stage === "社招" && allInterns
          ? 20
          : 0;
  const additional = rest.reduce((sum, w, i) => {
    if (!w.relevant) return sum;
    // Avoid a cliff just below the strong-work threshold.
    const evidence = Math.min(1, w.match / 14, w.quality / 30, w.merit / 75);
    const factor = 0.38 + 0.62 * evidence ** 2;
    return sum + Math.round((i ? 15 : 21) * (w.merit / 100) * factor);
  }, 0);
  const peak =
    (excellent(best) ? 10 : strong(best) && best.depth >= 10 ? 5 : 0) +
    (excellent(best) && best.merit === 100 && /暑期|转正导向/.test(best.type)
      ? 2
      : 0);
  const sustained = records.length === 3 && records.every(excellent) ? 5 : 0;
  return Math.max(
    0,
    Math.min(150, best.merit + peak + additional + sustained - penalty),
  );
}
