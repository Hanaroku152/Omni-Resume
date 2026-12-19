import {dimensionId} from "./domain/dimensions";
import { entryEvidence } from "./practice";

import { substantiated } from "./claims";
import type { Facts } from "./engine";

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
export function abilityScale(
  f: Facts,
  evidence = f.entries.map((e) => entryEvidence(e)),
) {
  const tasks = evidence.map((e) => e.verified);
  function practice(lines: Evidence[]) {
    // Keep validation, decision and ownership in the same task. Never pool unrelated claims.

    const cases = lines.flatMap((l) => {
      if (l.entry == null || pct(l) < 70) return [];

      return tasks[l.entry].map((task) => {
        const t = task.text;
        const independent = /独立|主导|负责|设计|实现|构建|重构/.test(t) &&
          !/导师主导|团队主导|仅协助|跟随团队/.test(t);
        // Use the track's own validation conditions instead of requiring production traffic.
        const rigorous = task.track && task.track.check.test(t) && independent &&
          task.trade && (task.controlled || task.reproduced);
        // Measured engineering can stand on its own. Require an explicit
        // constraint and a verified result in the same task for each step.
        const boundary = /兼容旧版|跨版本|退化|持平|代价|误报|漏报|资源上限|失败路径|边界条件|泛化/.test(t);
        const external = /下游验证通过|独立复现成功|上游回归通过|跨团队验收通过/.test(t);
        const technical = rigorous ? 10 + (task.depth>=12 ? 5 : 0) +
          (task.accepted ? 5 : 0) + (task.reproduced && task.controlled ? 5 : 0) +
          (boundary && task.depth>=12 ? 10 : 0) +
          (external && boundary && task.depth>=12 ? 15 : 0) : 0;
        const bounded = task.controlled && task.depth>=12 && task.matches.length &&
          !/导师主导|团队主导|仅协助|跟随团队/.test(t) &&
          /本人|主导|负责|实现|重构|改用|分配|替代|设计|构建|拆分/.test(t);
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
        const impact = task.live;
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
          return Math.max(technical, bounded ? 10 : 0);
        if (!(ownership || change)) return Math.max(technical, bounded ? 10 : 0);
        if (!impact) return Math.max(technical, validate && compare ? 20 : 10);
        return Math.max(technical,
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
    // One well-evidenced project can reach the same ceiling as a portfolio.
    return Math.min(50, peak);
  }
  return (label: string, base: number, lines: Evidence[]) => {
    let lift = 0;
    if (dimensionId(label) === "education") return base;
    if (base < 65) return base;
    if (dimensionId(label) === "project") {
      lift = practice(lines);
    } else if (dimensionId(label) === "research") {
      const paper = lines[0];
      if (paper && base >= 85) {
        const primary = paper.parts?.some(
          (p) =>
            p.name === "个人贡献" &&
            /一作|第一作者|first author/i.test(p.reason),
        );
        const full = (name: string) =>
          paper.parts?.some((p) => p.name === name && pct(p) === 100);
        const tested = paper.parts?.some(p=>p.name==="实验设计" && pct(p)>=70);
        if (tested && full("个人贡献") && full("研究方法")) {
          // Attribution and publication alone cannot reach the high research tier.
          lift = Math.min(100-base, (primary ? 4 : 0) + (paper.reason==="已发表" ? 2 : 0));
        }
        if (full("个人贡献") && full("实验设计") && full("研究方法")) {
          lift =
            (primary ? 20 : 5) +
            (full("可复现性") ? 10 : 0) +
            (full("方向相关") ? 10 : 0) +
            (paper.reason === "已发表" ? 10 : 0);
        }
      }
    }
    return Math.min(150, base + lift);
  };
}
