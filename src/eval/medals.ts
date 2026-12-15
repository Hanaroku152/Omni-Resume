import { academicAwards } from "./academicAwards";
import type { Facts, Evaluation } from "./engine";
import type { WorkRecord } from "./experience";
import type { EntryEvidence } from "./practice";
import { educationRecord } from "./education";
import { academicHonor } from "./honorSchools";
import { projectScope } from "./structure";
import { asserted } from "./claims";

export const tiers = {
  school: [
    ["名校背景", 0],
    ["顶尖学府", 0],
  ],
  grade: [
    ["学业优异", 0.5],
    ["学业翘楚", 1.5],
  ],
  scholarship: [["国家奖学金", 1.5]],
  work: [
    ["名企实习", 1],
    ["顶级名企", 2],
  ],
  code: [
    ["开源贡献者", 1],
    ["核心维护者", 2.5],
  ],
  star: [
    ["人气开源", 1],
    ["高星项目", 2.5],
  ],
  paper: [
    ["科研论文", 1.5],
    ["顶会顶刊", 3],
  ],
  cup: [
    ["竞赛获奖", 0.5],
    ["竞赛巅峰", 2.5],
  ],
  product: [
    ["独立开发者", 1],
    ["万人产品", 2.5],
  ],
  share: [
    ["技术分享", 0.5],
    ["技术影响力", 2],
  ],
  patent: [["授权专利", 1]],
  plan: [["开源计划结项", 1.5]],
} as const;
type Category = keyof typeof tiers;
export const isRareTier = (symbol: Category, index: number) =>
  symbol === "scholarship" || index === 1;
export type Medal = {
  symbol: Category;
  name: string;
  rare: boolean;
  max: number;
  earned: number;
  reason: string;
  occurrences?: string[];
  sourceEntries?: number[];
  entry?: number;
  upgrade?: string;
  progress: number;
};
const valid = (s: string) =>
  !/计划(?!结项|已结项|通过|完成)|拟申请|拟投稿|打算|争取|未获|未拿到|未通过|未结项|未授权|待授权|尚未|目标|预计|预期|模拟|压测|测试数据|填写|20XX|示例|计划达到|希望|力争|尚无|未达到|未达|未上线|待上线|未发布|未实现|未达到|没有达到|尚未合并/.test(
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
  const num = "(\\d[\\d,]*(?:\\.\\d+)?)\\s*([万千k]?)\\+?";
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
      if (change && creditedChanges.has(change) && !contributions.has(key))
        return;
      if (change) creditedChanges.add(change);
      const prior = contributions.get(key);
      if (key && (!prior || prior.max < max))
        contributions.set(key, {
          symbol,
          rare,
          reason,
          entry,
          earned: 0,
          max,
          progress,
          name: !rare && max === 1.5 ? "核心贡献者" : name,
        });
    }
    const bucket = matches.get(name) ?? new Map<string, string>();
    if (key && !bucket.has(key)) bucket.set(key, reason);
    matches.set(name, bucket);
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
      !/负责|开发|实现|优化|设计|构建|搭建|主导|上线|研究|部署|修复|推进|交付|分析|撰写|策划|维护|运营/.test(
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
    const reason =
      header +
      " · " +
      (job.promotion ?? (research ? "研究机构研发" : job.platform + " 档")) +
      " · 同类取最高分";
    workAwards.set(job.entry, { label, reason });
    award("work", rare, reason, job.entry, "", 0, value);
  }
  const awards = (f.awards || "")
    .split("\n")
    .filter(
      (s) =>
        valid(s) &&
        /等奖|金奖|银奖|铜奖|奖学金|冠军|亚军|优秀奖|金牌|银牌|铜牌|Outstanding Winner|获奖/i.test(
          s,
        ),
    );
  for (const s of awards.flatMap((line) => line.split(/[，,；;、|｜]/))) {
    if (s.includes("奖学金")) continue;
    const rare =
      /ICPC.*(?:World Finals|全球总决赛).*?(?:获奖|奖牌|[金银铜]牌)|ICPC.*(?:亚洲|Asia|区域).*金牌|(?:MCM|ICM|数学建模).*Outstanding Winner|Kaggle.*金牌|(?:挑战杯|中国国际大学生创新大赛).*(?:全国|国家级).*(?:特等奖|金奖)/i.test(
        s,
      );
    if (
      rare ||
      /省一等奖|(?:国家级|全国|国赛|国家一等).*(?:奖|冠军|亚军|牌)|(?:省级|省赛|区域赛).*(?:一等奖|特等奖|冠军|金奖|金牌)/.test(
        s,
      )
    )
      award("cup", rare, s);
  }
  const misc = [...(f.distinctions || []), ...(f.awards || "").split("\n")];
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
    if (completed(s)) award("plan", false, s, entry);
    if (
      /专利/.test(s) &&
      /授权|获批|ZL\s*\d{8}/i.test(s) &&
      /发明人|本人|独立发明|共同发明|第[一二三]作者/.test(s) &&
      !/非发明人|非本人|外观设计/.test(s)
    )
      award("patent", false, s, entry);
    if (
      !/技术社区|技术分享|技术博客|技术大会|技术文章|技术账号|技术类|技术公众号|原创文章|原创技术|掘金|QCon|ArchSummit|技术演讲/i.test(
        s,
      )
    )
      return;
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
      );
  }
  misc.forEach((s) => distinction(s));
  f.entries.forEach((e, i) => {
    const fact = evidence[i],
      head = e.heading || e.title,
      title = e.title.split(/[|｜]/)[0].trim();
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
      const accepted =
        /已发表|正式发表|已刊登|已录用|已接收|\bpublished\b|\baccepted\b/i.test(
          all,
        ) && !/未发表|未录用|not accepted|未被录用|拟发表/i.test(all);
      const top =
        /CCF\s*[- ]?A\b|\b(?:NeurIPS|ICML|ICLR|CVPR|ICCV|ACL|EMNLP|SIGCOMM|OSDI|SOSP|Nature|Science)\b/i.test(
          all,
        ) && !/Workshop|研讨会|非主会/i.test(all);
      const lead =
        /一作|第一作者|first author|主导|负责核心/i.test(all) &&
        !/非第一作者|非一作|非本人/.test(all);
      if (
        accepted &&
        (lead || /作者|本人|负责|参与|设计|实验/.test(text)) &&
        (top ||
          /期刊|会议|学报|发表于|SCI|EI收录|CCF|IEEE|ACM|AAAI|IJCAI/i.test(all))
      )
        award(
          "paper",
          top && lead,
          head +
            " · " +
            (top && lead ? "顶级会议或期刊，承担核心科研工作" : "已录用或发表"),
          i,
        );
      return;
    }
    const scope = projectScope(e);
    const personal =
      /个人开源|独立开源|本人主导|个人项目|独立开发|自主开发|主要负责人|创办/.test(
        all,
      ) || scope === "solo";
    const owned =
      personal &&
      !/非个人|非独立|并非独立|他人项目|上游仓库/.test(all) &&
      !fact.upstream &&
      !/社区贡献|上游贡献|参与他人|fork\s+自/i.test(head);
    const starText = (valid(head) ? head : "") + "。" + text;
    const stars = Math.round(quantity(starText, "stars?\\b|星标"));
    const lowerBound =
      /\+\s*stars?|stars?\s*[:：]?\s*[\d,.k]+\+|(?:超过|至少)\s*[\d,.k]+\s*stars?/i.test(
        starText,
      );
    if (
      owned &&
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
      );
    if (
      owned &&
      r.kinds[i] === "项目" &&
      (scope !== "team" || /本人主导|主要负责人/.test(text)) &&
      /上线|发布|实际使用|月活|付费用户|服务企业客户|营收|收入|MAU/i.test(text)
    ) {
      const users = quantity(
        text,
        "累计用户|真实用户|注册用户|累计使用人数|累计真实用户|用户数|活跃用户|月活用户|月活|MAU\\b",
      );
      const monthly = quantity(text, "月活用户|月活|MAU\\b");
      const paid = quantity(text, "付费用户|付费客户");
      const count = Math.max(users, monthly, paid);
      if (
        count >= 100 ||
        monthly >= 50 ||
        paid >= 5 ||
        quantity(text, "企业客户|服务企业客户") > 0 ||
        /(?:收入|营收|销售额).{0,5}[1-9][\d,.]*[万千]?(?:元|美元|人民币)/.test(
          text,
        )
      ) {
        const reason = sentences.find((s) =>
          /用户|月活|MAU|企业客户|收入|营收|销售额/i.test(s),
        );
        award(
          "product",
          count >= 10000,
          title + " · " + (reason || "已有实际使用记录"),
          i,
          count
            ? "距离「万人产品」还差 " + (10000 - count) + " 位用户"
            : "真实用户达到 1 万可升级为「万人产品」",
          count,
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
      !plans.some((s) => {
        const linked = [...s.matchAll(/#\d+/g)].map((m) => m[0]);
        const ids = [...text.matchAll(/#\d+/g)].map((m) => m[0]);
        return linked.length && ids.length
          ? ids.every((id) => linked.includes(id))
          : s.includes(title);
      })
    ) {
      if (fact.adopted) award("code", false, title + " · 有已合并的有效 PR", i);
      else if (!/已拒绝|已关闭|驳回/.test(text)) pending = { name: title };
    }
  });
  // Only the strongest role counts for each repository. Additional repositories
  // share one point, even if their roles are different.
  const repos = [...contributions.values()].sort((a, b) => b.max - a.max);
  const lines = [...winners.values()].filter((m) => m.symbol !== "code");
  const byRole = new Map<boolean, Medal>();
  repos.forEach((m, i) => {
    const points = i === 0 ? m.max : i <= 2 ? 0.5 : 0;
    const prior = byRole.get(m.rare);
    if (!prior)
      byRole.set(m.rare, {
        ...m,
        max: points,
        sourceEntries: m.entry == null ? [] : [m.entry],
      });
    else {
      prior.max += points;
      if (m.entry != null) prior.sourceEntries?.push(m.entry);
      (prior.occurrences ??= [prior.reason]).push(m.reason);
    }
  });
  lines.push(...byRole.values());
  lines.sort((a, b) => Number(b.rare) - Number(a.rare) || b.max - a.max);
  const available = Math.max(0, 12 - lines.reduce((sum, x) => sum + x.max, 0));
  let earned = 0;
  for (const m of lines) {
    const tierName = tiers[m.symbol].find(
      (_, i) => isRareTier(m.symbol, i) === m.rare,
    )![0];
    const sources = matches.get(tierName);
    if (m.symbol !== "code" && !m.occurrences && sources && sources.size > 1)
      m.occurrences = [...sources.values()];
    m.earned = Math.min(12 - earned, m.max);
    earned += m.earned;
    if (m.upgrade) {
      const delta = Math.min(available, tiers[m.symbol][1]![1] - m.max);
      m.upgrade +=
        delta > 0 ? "，升级后可多得 " + delta + " 分。" : "。附加分已达上限。";
    }
  }
  const extra = lines.length
    ? { label: "附加能力", earned, weight: 12, score: earned, lines }
    : null;
  const possibleBonus =
    pending && !winners.has("code") ? Math.min(12, earned + 1) : earned;
  return {
    extra,
    extraPoints: earned,
    workAwards,
    pending,
    possibleBonus,
    awards,
    contribution: winners.get("code"),
    product: winners.get("product"),
  };
}
