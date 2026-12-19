import { competitions } from "./achievements/competitions";
import { coveredByProgram, ownMetrics, publication, repositoryKey } from "./achievements/outcomes";
import type { ProjectGrade } from "./projectQuality";
import { academicAwards } from "./academicAwards";
import type { Facts, Evaluation } from "./engine";
import type { WorkRecord } from "./experience";
import type { EntryEvidence } from "./practice";
import { educationRecord } from "./education";
import { academicHonor } from "./honorSchools";
import { projectScope } from "./structure";
import { asserted } from "./claims";

import { bonusLimit,tiers,medalId,isRareTier,type Category,type Medal } from "./achievements/catalog";
export {tiers, isRareTier, type Medal} from "./achievements/catalog";
const valid = (s: string) =>
  !/计划(?!结项|已结项|通过|完成)|拟申请|申请中|拟投稿|未结题|拟授权|未受邀|未获批|未结项|待结项|未完成|他人获得|拟获|候选|打算|争取|未获|未拿到|未通过|未结项|未授权|待授权|尚未|目标(?!检测|识别|跟踪)|预计|预期|模拟|压测|测试数据|填写|20XX|示例|计划达到|希望|力争|尚无|未达到|未达|未上线|待上线|未发布|未实现|未达到|没有达到|尚未合并/.test(
    s,
  );
const program =
  /Google Summer of Code|\bGSoC\b|开源之夏|\bOSPP\b|Outreachy|LFX Mentorship/i;
const completed = (s: string) =>
  program.test(s) &&
  valid(s) &&
  /已结项|通过考核|完成结项|通过最终评估|顺利结项|成功结项|通过最终考核/.test(
    s,
  );
function quantity(text: string, label: string) {
  const num = "(\\d[\\d,]*(?:\\.\\d+)?)\\s*([万千k]?)\\+?(?![\\d.]|\\s*[%％])";
  const re = new RegExp(
    "(?:" +
      label +
      ")\\s*(?:达到|达|超过|突破|累计|约|为|[:：])?\\s*" +
      num +
      "|" +
      num +
      "\\s*(?:名|位|个|次|家)?(?:付费的)?(?:" +
      label +
      ")",
    "gi",
  );
  return Math.max(
    0,
    ...Array.from(
      text.matchAll(re),
      (m) =>
        Number((m[1] || m[3]).replaceAll(",", "")) *
        ({ 万: 10000, 千: 1000, k: 1000 }[(m[2] || m[4] || "").toLowerCase()] ??
          1),
    ),
  );
}
export function scoreMedals(
  f: Facts,
  r: Evaluation,
  evidence: EntryEvidence[],
  jobs: WorkRecord[],
  grades: ProjectGrade[] = [],
) {
  const winners = new Map<Category, Medal>();
  const workAwards = new Map<number, { label: string; reason: string }>();
  const creditedChanges = new Set<string>();
  const contributions = new Map<string, Medal>();
  const matches = new Map<string, Map<string, string>>();
  let pending: { name: string } | undefined;
  function award(
    symbol: Category,
    rare: boolean,
    reason: string,
    entry?: number,
    hint = "",
    progress = 0,
    value?: number,
  ) {
    const tier = tiers[symbol].find(
      (_, index) => isRareTier(symbol, index) === rare,
    )!;
    const [name, nominal] = tier;
    const max = value ?? nominal;
    // Count independent evidence before selecting the one scoring winner.
    const source = entry == null ? undefined : f.entries[entry];
    const identity =
      symbol === "code" && entry != null && evidence[entry].repository
        ? evidence[entry].repository!
        : source
          ? source.heading || source.title
          : reason;
    const key = identity.normalize("NFKC").replace(/\s+/g, "").toLowerCase();
    if (symbol === "code") {
      const change =
        entry == null ? "" : evidence[entry].body.replace(/[\s，。；]/g, "");
      const repository = repositoryKey(identity.split(/[|｜]/)[0], change);
      if (change && creditedChanges.has(change) && !contributions.has(repository))
        return;
      if (change) creditedChanges.add(change);
      const prior = contributions.get(repository);
      if (key && (!prior || prior.max < max))
        contributions.set(repository, {
          symbol,
          rare,
          reason,
          entry,
          earned: 0,
          max,
          progress,
          name: !rare && max === 1.5 && entry != null && evidence[entry].contributor ? "核心贡献者" : name,
        });
    }
    const award = medalId({symbol,rare});
    const bucket = matches.get(award) ?? new Map<string, string>();
    if (key && !bucket.has(key)) bucket.set(key, reason);
    matches.set(award, bucket);
    const old = winners.get(symbol);
    if (old && (old.max > max || (old.max === max && old.progress >= progress)))
      return;
    winners.set(symbol, {
      symbol,
      rare,
      name:
        symbol === "work" &&
        !rare &&
        entry != null &&
        !/实习/.test(
          [
            f.entries[entry].group,
            f.entries[entry].heading,
            f.entries[entry].title,
          ].join(" "),
        )
          ? "名企经历"
          : name,
      max,
      earned: 0,
      reason,
      entry,
      progress,
      upgrade: !rare && hint ? hint : undefined,
    });
  }
  const school =
    r.target.school !== false &&
    academicHonor(educationRecord(f.education || "").source);
  if (school) award("school", school.rare, school.basis);
  const { grade, scholarship } = academicAwards(f.education, f.awards);
  if (grade) award("grade", grade.rare, grade.reason);
  if (scholarship) award("scholarship", true, "国家奖学金 · 多次获奖只计一次");
  for (const job of jobs) {
    const e = f.entries[job.entry],
      header = e.heading || e.title,
      body = evidence[job.entry].body;
    if (
      !job.merit ||
      job.hasWorkEvidence === false ||
      !job.platform ||
      !["S+", "S", "A", "研究机构"].includes(job.platform) ||
      /外包|培训|校园大使|派遣/.test(header + e.group) ||
      !/执行.{0,20}(?:去重|训练|微调|验证|压测|测试)|负责|开发|实现|优化|设计|构建|搭建|主导|上线|研究|部署|修复|推进|交付|分析|撰写|策划|维护|运营/.test(
        body,
      )
    )
      continue;
    const research = job.platform === "研究机构";
    if (
      research &&
      !/研发|模型|算法|科研|训练|推理|实验|评测|Agent/i.test(body)
    )
      continue;
    const rare = job.platform === "S+" || research;
    const value = rare ? 2 : job.platform === "A" ? 0.5 : 1;
    const label = rare
      ? "顶级名企"
      : /实习/.test(header + e.group)
        ? "名企实习"
        : "名企经历";
    const reason = header;
    workAwards.set(job.entry, { label, reason });
    award("work", rare, reason, job.entry, "", 0, value);
  }
  const contests = competitions(f);
  const awards = contests.map(c => c.reason);
  for (const {reason, points} of contests)
    award("cup", points >= 2.5, reason, undefined, "", 0, points);
  const misc = [...(f.distinctions || []), f.awards || ""].flatMap(line =>
    line.split(/[。\n；;]/).filter(Boolean));
  const plans = [
    ...misc,
    ...f.entries.flatMap((e) =>
      e.points.map((p) => (e.heading || e.title) + " " + p),
    ),
  ].filter(completed);
  function distinction(s: string, entry?: number) {
    if (
      !valid(s) ||
      /未发表|未录用|仅参会|计划参加|未受邀|未参与|未入选/.test(s)
    )
      return;
    if (completed(s) && !/导师项目|指导他人|担任导师|作为导师|评审专家|非本人|辅导学生|他人结项/.test(s))
      award("plan", false, s, entry);
    if (
      /专利/.test(s) &&
      /授权|获批|ZL\s*\d{8}/i.test(s) &&
      /发明人|独立发明|共同发明|本人(?:独立|共同)发明|本人.{0,8}获.{0,8}专利授权/.test(s) &&
      !/非发明人|非本人|外观设计|不是发明人|他人专利|仅协助|导师为发明人|非专利发明人|仅为申请人/.test(s)
    )
      award("patent", false, s, entry, "", 0, /第一发明人|独立发明/.test(s) && /发明专利/.test(s) ? 1.5 : /实用新型/.test(s) ? 0.5 : 1);
    if (
      !/技术社区|技术分享|技术博客|技术大会|技术文章|技术账号|技术类|技术公众号|原创文章|原创技术|掘金|QCon|ArchSummit|技术演讲/i.test(
        s,
      )
    )
      return;
    if (/所在平台|公司账号|他人账号|团队账号|转载|转发他人|代运营|仅参会|旁听|竞品|对标/.test(s)) return;
    const views = quantity(s, "阅读量|阅读"),
      fans = quantity(s, "粉丝数|粉丝");
    const talk = /主讲|受邀.*(?:分享|演讲|讲师)|担任.*(?:讲师|嘉宾)/.test(s);
    const rare =
      views >= 1e6 ||
      fans >= 1e4 ||
      (talk && /QCon|ArchSummit|全国性|国际性/i.test(s));
    if (rare || views >= 1e4 || fans >= 1000 || talk)
      award(
        "share",
        rare,
        s,
        entry,
        fans / 10000 > views / 1e6
          ? "距离「技术影响力」还差 " + (10000 - fans) + " 位粉丝"
          : views
            ? "距离「技术影响力」还差 " + (1e6 - views) + " 次阅读"
            : "技术账号达到 1 万粉丝可升级为「技术影响力」",
        Math.max(views / 1e6, fans / 10000),
        rare ? 2 : views >= 100000 || fans >= 5000 || talk ? 1 : 0.5,
      );
  }
  misc.forEach((s) => distinction(s));
  f.entries.forEach((e, i) => {
    const fact = evidence[i],
      head = e.heading || e.title,
      title = e.title.split(/[|｜]/)[0].trim();
    const hints = (f.achievementEvidence ?? []).filter(([ref,,q]) => {
      const [entry, point] = ref.split(".").map(Number);
      return entry === i && (point == null ? head : e.points[point])?.includes(q);
    });
    const external = hints.filter(([,k]) => k === "externalResult").map(([, ,q]) => q);
    const has = (key: string) => hints.some(([,k,q]) =>
      key === k && !external.some(other => other.includes(q) || q.includes(other)));
    const sentences = e.points
      .flatMap((p) =>
        p.split(/[。；\n]|，(?=压测|模拟|计划|预计|目标|测试数据)/),
      )
      .filter(valid);
    const text = sentences.map(asserted).join("。"),
      all = head + "。" + text;
    if (!title || !text.replace(/[。\s]/g, "")) return;
    for (const s of sentences) distinction(head + " · " + s, i);
    if (r.kinds[i] === "科研论文") {
      const paper = publication(head, e.points.join("。"), has("paperLead"));
      if (paper && !external.some(q => /录用|发表|接收|作者|一作|accepted|published/i.test(q)))
        award("paper", paper.rare, head + " · " + (paper.rare ? "承担核心科研工作" : "已录用或发表"), i, "", 0, paper.points);
      return;
    }
    const scope = projectScope(e);
    const personal =
      /个人开源|独立开源|本人主导|个人项目|独立开发|自主开发|主要负责人|创办/.test(
        all,
      ) || scope === "solo";
    const owned =
      (personal || has("productOwner")) &&
      !/非个人|非独立|并非独立|他人项目|上游仓库/.test(all) &&
      !fact.upstream &&
      !/社区贡献|上游贡献|参与他人|fork\s+自/i.test(head);
    const metrics = ownMetrics(sentences.map(asserted), external);
    const starText = [...ownMetrics(valid(head) ? [head] : [], external), ...metrics].join("。");
    const stars = Math.floor(quantity(starText.replace(/⭐️?|★/g," Stars: ").replace(/颗星/g," Stars"), "stars?\\b|星标"));
    const lowerBound =
      /\+\s*stars?|stars?\s*[:：]?\s*[\d,.k]+\+|(?:超过|至少)\s*[\d,.k]+\s*stars?/i.test(
        starText,
      );
    if (
      owned && personal &&
      r.kinds[i] !== "工作实践" &&
      stars >= 100 &&
      /开源|github\.com|stars?/i.test(all) &&
      !/仅参与|Fork 自/i.test(head)
    )
      award(
        "star",
        stars >= 1000,
        title + " · " + stars + (lowerBound ? "+" : "") + " Stars",
        i,
        lowerBound
          ? "达到 1000 Stars 可升级为「高星项目」"
          : "距离「高星项目」还差 " + (1000 - stars) + " Stars",
        stars,
        stars >= 10000 ? 3 : stars >= 1000 ? 2.5 : stars >= 500 ? 1.5 : 1,
      );
    if (
      owned &&
      r.kinds[i] === "项目" &&
      (scope !== "team" || /本人主导|主要负责人/.test(text) || has("productOwner")) &&
      /上线|发布|实际使用|月活|付费用户|服务企业客户|营收|收入|MAU/i.test(text)
    ) {
      const usage = metrics.join("。");
      const users = quantity(
        usage,
        "累计用户|真实用户|注册用户|累计使用人数|累计真实用户|用户数|活跃用户|月活用户|月活|MAU\\b",
      );
      const monthly = quantity(usage, "月活用户|月活|MAU\\b");
      const paid = quantity(usage, "付费用户|付费客户");
      const count = Math.max(users, monthly, paid);
      if (
        count >= 100 ||
        monthly >= 50 ||
        paid >= 5 ||
        quantity(usage, "企业客户|服务企业客户") > 0 ||
        /(?:收入|营收|销售额).{0,5}[1-9][\d,.]*[万千]?(?:元|美元|人民币)/.test(
          usage,
        )
      ) {
        const reason = metrics.find(s => count && quantity(s, "累计用户|真实用户|注册用户|累计使用人数|累计真实用户|用户数|活跃用户|月活用户|月活|MAU\\b|付费用户|付费客户") === count)
          ?? metrics.find(s => /企业客户|收入|营收|销售额/.test(s));
        award(
          "product",
          count >= 10000,
          title + " · " + (reason || "已有实际使用记录"),
          i,
          count
            ? "距离「万人产品」还差 " + (10000 - count) + " 位用户"
            : "真实用户达到 1 万可升级为「万人产品」",
          count,
          monthly >= 100000 ? 3 : count >= 10000 ? 2.5 : monthly >= 1000 || paid >= 100 ? 2 : count >= 1000 ? 1.5 : 1,
        );
      }
    }
    if (owned || fact.personal || !fact.community) return;
    const pr = fact.hasPR;
    const substantive = fact.implementation;
    const repo = fact.repository || title;
    const responsibility = fact.upstream && fact.open && !program.test(all);
    if (
      responsibility &&
      fact.maintainer &&
      (fact.verified.length ||
        /长期负责核心模块|持续维护|回归测试|合入主干/.test(text))
    )
      award("code", true, repo + " · 维护职责与具体实现", i);
    else if (responsibility && fact.contributor && fact.verified.length)
      award(
        "code",
        false,
        repo + " · 核心模块贡献，有实现与验证记录",
        i,
        "",
        1,
        1.5,
      );
    else if (
      pr &&
      substantive &&
      !program.test(all) &&
      !coveredByProgram(plans, repo, text)
    ) {
      if (external.some(q => /PR|pull|合并|采纳|提交/i.test(q)) ||
        /(?:同事|导师|队友|他人)(?:的|提交的?)?\s*PR\s*#?\d+\s*(?:已合并|被采纳)/i.test(text)) return;
      if (fact.adopted) {
        const grade = grades.find(g => g.entry === i && g.evaluated);
        const tested = grade && grade.levels[1] >= 3 && grade.levels[3] >= 2 && grade.levels[4] >= 2;
        award("code", false, repo + " · 已合并" + (tested ? "，有实现与验证记录" : ""), i, "", 0, tested ? 1.5 : 1);
      }
      else if (!/已拒绝|已关闭|驳回|未采纳|拒绝合并|未通过|已撤销|已放弃|rejected|closed/i.test(fact.body)) pending = { name: title };
    }
  });
  // Only the strongest role counts for each repository. Additional repositories
  // share one point, even if their roles are different.
  const repos = [...contributions.values()].sort((a, b) => b.max - a.max);
  const lines = [...winners.values()].filter((m) => m.symbol !== "code");
  for (const [i, m] of repos.entries()) {
    const points = i === 0 ? m.max : i <= 2 ? 0.5 : 0;
    const prior = lines.find(line => medalId(line) === medalId(m));
    if (prior) {
      prior.max += points;
      (prior.occurrences ??= [prior.reason]).push(m.reason);
      if (m.entry != null) prior.sourceEntries!.push(m.entry);
    } else {
      lines.push({...m, max: points, sourceEntries: m.entry == null ? [] : [m.entry]});
    }
  }
  lines.sort((a, b) => Number(b.rare) - Number(a.rare) || b.max - a.max);
  // Apply the ceiling to the total. Sorting or adding another award must
  // never erase a previously earned distinction.
  const earned = Math.min(bonusLimit, lines.reduce((sum, x) => sum + x.max, 0));
  for (const m of lines) {
    const sources = matches.get(medalId(m));
    if (m.symbol !== "code" && sources && sources.size > 1)
      m.occurrences = [...sources.values()];
    m.earned = m.max;
    if (earned === bonusLimit) delete m.upgrade;
  }
  const extra = lines.length
    ? { label: "附加能力", earned, weight: bonusLimit, score: earned, lines }
    : null;
  const possibleBonus =
    pending && !winners.has("code") ? Math.min(bonusLimit, earned + 1) : earned;
  return {
    extra,
    extraPoints: earned,
    workAwards,
    pending: possibleBonus > earned ? pending : undefined,
    possibleBonus,
    awards,
    contribution: winners.get("code"),
    product: winners.get("product"),
  };
}
