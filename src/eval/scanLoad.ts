import type { Facts } from "./engine";

// Require measured wrapping, never guess visual density from the character count.
export function scanLoad(f: Facts) {
  const all = f.entries.flatMap((e) =>
    e.points.map((_, i) => e.pointRows?.[i] ?? 0),
  );
  const rows = all.filter((n) => Number.isFinite(n) && n > 0);
  if (!f.stable || rows.length < 3) return;
  const long = rows.filter((n) => n > 3).length;
  const compact = f.bodyPt != null && f.bodyPt > 0 && f.bodyPt < 9.5;
  const heavy = rows.filter((n) => n >= 3).length;
  const crowded = Math.max(0, (heavy / rows.length - 0.3) / 0.7);
  const load = Math.min(
    1,
    crowded * (compact ? 0.8 : 0.4) +
      Math.min(0.5, (long / rows.length) * 1.6) +
      (rows.some((n) => n >= 6) ? 0.15 : 0),
  );
  return {
    load,
    reason:
      "实测 " +
      rows.length +
      " / " +
      all.length +
      " 条，" +
      heavy +
      " 条至少三行，其中 " +
      long +
      " 条超过三行。" +
      (compact && heavy ? "字号较紧凑。" : "") +
      (load ? "优先拆开连续长段，保留结果和关键条件。" : "长段占比较低。"),
  };
}
