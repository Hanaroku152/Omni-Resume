export function standing(total: number | null) {
  if (total == null || !Number.isFinite(total) || total < 0 || total > 112)
    return null;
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
  // Illustrative normal reference: 80 ≈ top 20%, 90 ≈ top 5%.
  // No user population data. Use the published score including bonuses.
  const z = (total - 69.5) / 12.5;
  // Standard normal upper tail, Abramowitz & Stegun 26.2.17.
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const tail = Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI) * t *
    (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  const percent = tail * 100;
  const position = z >= 0
    ? "前 " + (percent < 1 ? 1 : Number(percent.toFixed(percent < 10 ? 1 : 0))) + "%"
    : percent < 1 ? "后 1%" : "超过 " + Math.round(percent) + "%";
  return { level, position };
}
