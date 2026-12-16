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
  return {level};
}
