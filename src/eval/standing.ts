// Illustrative reference distribution until a representative cohort is available.
// Same published score always maps to the same estimate, including bonus and caps.
const mean = 65,
  deviation = 12;
export function standing(total: number | null) {
  if (total == null || !Number.isFinite(total) || total < 0 || total > 112)
    return null;
  const z = (total - mean) / deviation;
  // Abramowitz & Stegun 26.2.17, standard normal upper tail.
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const tail =
    (Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI)) *
    t *
    (0.31938153 +
      t *
        (-0.356563782 +
          t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  const percentile =
    Math.round(1000000 * (z === 0 ? 0.5 : z > 0 ? 1 - tail : tail)) / 10000;
  // Compare before display rounding, so e.g. 92 points never qualifies for top 1%.
  const top = (1000000 - Math.round(percentile * 10000)) / 10000;
  // Use the published score after bonuses and caps, independent of the estimated rank.
  const level =
    total >= 100
      ? "极具竞争力"
      : total >= 90
        ? "竞争力卓越"
        : total >= 85
          ? "竞争力突出"
          : total >= 80
            ? "竞争力较强"
            : total >= 75
              ? "颇具竞争力"
              : total >= 65
                ? "具备一定竞争力"
                : total >= 55
                  ? "尚有提升空间"
                  : "仍需积累";
  const position =
    percentile >= 75
      ? "约前 " +
        (top < 0.1
          ? Number(top.toPrecision(1))
          : top < 3.5
            ? Math.round(top * 10) / 10
            : Math.round(top)) +
        "%"
      : percentile < 1
        ? "低于第 1 百分位"
        : "约第 " + Math.round(percentile) + " 百分位";
  return { percentile, level, position };
}
