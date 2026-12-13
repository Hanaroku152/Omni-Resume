import { asserted, substantiated } from "./claims";
import type { Evaluation, Facts } from "./engine";

// Piecewise linear conversion. The radar uses the original ability score.
const knots = [
  [0, 0],
  [80, 80],
  [90, 88],
  [100, 93],
  [110, 96],
  [120, 98],
  [130, 99],
  [150, 100],
];
export function performanceScore(value: number) {
  const x = Math.max(0, Math.min(150, value));
  for (let i = 1; i < knots.length; i++) {
    const [right, b] = knots[i],
      [left, a] = knots[i - 1];
    if (x <= right) return a + ((b - a) * (x - left)) / (right - left);
  }
  return 100;
}
type Evidence = {
  name: string;
  earned: number;
  max: number;
  entry?: number;
  reason: string;
  parts?: Evidence[];
};
const pct = (l: Evidence) => (l.max ? (100 * l.earned) / l.max : 0);
export function abilityScale(r: Evaluation, f: Facts) {
  const strict = r.target.tone === "mean",
    soft = r.target.tone === "幼师";
  const tasks = f.entries.map((e) => e.points.map(asserted));
  const checks = (pattern: RegExp) =>
    r.checks.filter(
      (c) => pattern.test(c.id) && !["unknown", "na"].includes(c.state),
    );
  const successful = (pattern: RegExp) =>
    checks(pattern).filter((c) => c.state === "pass").length;
  function practice(label: string, lines: Evidence[]) {
    // Keep validation, decision and ownership in the same task. Never pool unrelated claims.
    const depth = label === "专业深度";
    const cases = lines.flatMap((l) => {
      if (l.entry == null || pct(l) < 70) return [];

      return tasks[l.entry].map((t) => {
        const ownership = /独立|主导|牵头|负责|自主设计/.test(t);
        const change = /取舍|权衡|替代|改为|相比|改用|对比|瓶颈|为避免/.test(t);
        const edge =
          /并发|分布式|超时|失败|回滚|异常|重试|恢复|冲突|容错|隔离|误差分析|消融/.test(
            t,
          );
        const validate =
          /压测|回归测试|故障注入|对照组|实测|测试集|基准测试|消融实验|A\s*\/\s*B|同房间.{0,24}连接/i.test(
            t,
          );
        const impact =
          /上线(?!前|准备|计划)|投产|日活|日均|团队使用|真实用户|生产环境|落地至|团队日常使用/.test(
            t,
          );
        const compare =
          /(?:从|由).{0,16}\d.{0,12}(?:降至|提升至|提高至|缩短至|到).{0,6}\d|对照组|基线.{0,15}\d/.test(
            t,
          );
        const scale =
          /(?:日活|日均|覆盖|服务|落地至|支撑).{0,8}[1-9][\d,.]*\s*(?:万|亿|个团队|个业务|名用户|家企业)/.test(
            t,
          );
        const novel =
          /原创|自研|首次提出|提出.{0,8}新方法|自主研发|自主设计/.test(t);
        if (
          !substantiated(t) ||
          !edge ||
          !(validate || compare) ||
          !(ownership || /实现|设计|构建|开发|重构/.test(t))
        )
          return 0;
        const mechanism =
          /基于|采用|通过.{2,20}实现|引入|拆分|替换|重构|改为|改用/.test(t);
        if (depth && !(change && mechanism)) return 0;

        if (strict && !(ownership && impact && change && validate && compare))
          return 0;
        if (!soft && !(ownership || change)) return 0;
        if (!depth && !impact) return validate && compare ? 20 : 10;
        return (
          10 +
          5 * Number(ownership) +
          5 * Number(change) +
          5 * Number(compare && validate) +
          10 * Number(impact) +
          10 * Number(impact && scale) +
          5 * Number(novel && compare)
        );
      });
    });
    const peak = Math.max(0, ...cases);
    if (!peak) return 0;
    const sustained =
      lines.filter((l) => l.entry != null && pct(l) >= 80).length >= 2;
    const limit = peak >= 30 ? 50 : 20;
    return Math.min(limit, peak + (sustained ? 5 : 0));
  }
  return (label: string, base: number, lines: Evidence[]) => {
    let lift = 0;
    if (label === "教育背景") {
      const band = lines[0].max ? lines[0].reason.split(" · ")[0] : "";
      const school = new Map([
        ["普通本科", 60],
        ["双一流", 75],
        ["211", 85],
        ["985", 100],
      ]).get(band);
      const edu = f.education || "";
      const rank = edu.match(
        /(?:专业|年级|排名|专业排名|年级排名)\s*[:：]?\s*前?\s*(\d+(?:\.\d+)?)\s*[%％]/,
      );
      const top = rank && +rank[1] > 0 ? +rank[1] : Infinity;
      const gpa = edu.match(
        /(?:绩点|GPA)\s*[:：]?\s*(\d+(?:\.\d+)?)\s*\/\s*([45](?:\.0+)?)\b/i,
      );
      const ratio = gpa && +gpa[1] <= +gpa[2] ? +gpa[1] / +gpa[2] : 0;
      const academic =
        top <= 1
          ? 20
          : top <= 5
            ? 12
            : top <= 10
              ? 7
              : ratio >= 0.95
                ? 10
                : ratio >= 0.9
                  ? 5
                  : 0;
      const degree = lines[2].reason;
      const foundation =
        school == null
          ? (lines[1].max ? (lines[1].earned ? 75 : 60) : 70) +
            (/博士/.test(degree)
              ? 15
              : /硕士|研究生/.test(degree)
                ? 8
                : !lines[2].earned
                  ? -15
                  : 0)
          : school +
            (band === "985" && /清华大学|北京大学/.test(edu) ? 10 : 0) +
            (lines[1].max ? (lines[1].earned ? 5 : -10) : 0) +
            (/博士/.test(degree)
              ? 15
              : /硕士|研究生/.test(degree)
                ? 8
                : !lines[2].earned
                  ? -15
                  : 0);
      return Math.min(150, Math.max(0, foundation + academic));
    }
    if (base < 65) return base;
    if (["项目质量", "专业深度"].includes(label)) {
      lift = practice(label, lines);
    } else if (label === "科研论文") {
      const paper = lines[0];
      if (paper && base >= 85 && /已发表|已录用/.test(paper.reason)) {
        const primary = paper.parts?.some(
          (p) =>
            p.name === "个人贡献" &&
            /一作|第一作者|first author/i.test(p.reason),
        );
        const full = (name: string) =>
          paper.parts?.some((p) => p.name === name && pct(p) === 100);
        if (full("个人贡献") && full("实验设计") && full("研究方法")) {
          lift =
            (primary ? 20 : 5) +
            (full("可复现性") ? 10 : 0) +
            (full("方向相关") ? 10 : 0) +
            (paper.reason === "已发表" ? 10 : 0);
        }
      }
    } else if (label === "岗位匹配" || label === "方向覆盖") {
      if (
        r.abilities.some((a) => a.sources.includes("JD 要求") && a.level < 0.75)
      )
        return Math.min(79, base);
      const core = r.abilities.filter(
        (a) =>
          a.weight > 0 &&
          (!a.sources.includes("JD 加分") || a.sources.includes("JD 要求")),
      );
      const strong = core.filter((a) => a.level === 1);
      if (
        core.length >= 2 &&
        core.every((a) => a.level >= 0.75) &&
        strong.length >= 2
      ) {
        const spread = new Set(strong.map((a) => a.entry)).size;
        const proofs = new Set(strong.map((a) => a.quote).filter(Boolean)).size;
        if (proofs >= 2) lift = Math.min(50, 5 * proofs + 10 * (spread - 1));
      }
    } else if (label === "表达质量" && base >= 95) {
      const clear = tasks.filter((points) =>
        points.some(
          (t) =>
            t.length <= 120 &&
            /主导|独立|负责/.test(t) &&
            substantiated(t) &&
            /\d/.test(t),
        ),
      ).length;
      const claims = tasks.flat().filter(Boolean);
      const concise = claims.length > 0 && claims.every((t) => t.length <= 120);
      if (
        clear >= 2 &&
        concise &&
        !checks(/^M4$/).some((c) => c.state !== "pass")
      )
        lift = Math.min(
          50,
          Math.min(25, 5 * clear) + Math.min(25, 15 * successful(/^M4$/)),
        );
    } else if (
      label === "视觉排版" &&
      base >= 95 &&
      f.stable &&
      !f.layout.length
    ) {
      const measured = new Set(
        checks(/^D\d$/)
          .filter((c) => c.state === "pass")
          .map((c) => c.id),
      ).size;
      if (measured >= 7 && !checks(/^M3$/).some((c) => c.state !== "pass")) {
        lift =
          5 * (measured - 6) +
          (successful(/^M3$/) ? 10 : 0) +
          (f.bodyPt != null &&
          f.bodyPt >= 10 &&
          f.lineRatio != null &&
          f.lineRatio >= 1.35 &&
          f.boldRatio != null &&
          f.boldRatio <= 20
            ? 5
            : 0) +
          (base === 100 ? 10 : 0) +
          (f.pageFills?.length &&
          f.pageFills.every((v) => v >= 0.7 && v <= 0.96)
            ? 10
            : 0);
      }
    }
    return Math.min(150, base + lift);
  };
}
