import {dimensionId} from "./domain/dimensions";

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
export function abilityScale() {
  return (label: string, base: number, lines: Evidence[]) => {
    let lift = 0;
    if (dimensionId(label) === "education") return base;
    if (base < 65) return base;
    if (dimensionId(label) === "research") {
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
