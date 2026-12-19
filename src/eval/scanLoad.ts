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
  // Tight leading matters most when multiple bullets wrap across several lines.
  const tight = f.lineRatio != null && f.lineRatio > 0
    ? Math.min(1, Math.max(0, (1.4 - f.lineRatio) / 0.25))
    : 0;
  const dense = tight * heavy / rows.length;
  const emphasis = Math.min(.45, Math.max(0, ((f.boldRatio ?? 0) - 20) / 24));
  // Count only measured rows. Compact type and a full page amplify one another.
  const totalRows = rows.reduce((a,b)=>a+b,0);
  const density = Math.min(1,totalRows / (Math.max(1,(f.pageFills?.length ?? 1)-(f.scanPages?.length ?? 0))*24));
  const smallType = compact ? Math.min(1,(9.5-f.bodyPt!) / 1.5) * density : 0;
  // Wrapping, type size, leading and emphasis each belong to one scoring axis.
  const load = Math.min(1, crowded * 0.4 +
    Math.min(0.5, (long / rows.length) * 1.6) +
    (rows.some(n => n >= 6) ? 0.15 : 0));
  return {
    // Combined reading burden only where both small type and wrapping are measured.
    readingLimit: 100 - Math.round(42 * smallType * load * rows.length / all.length),
    emphasis,
    smallType,
    dense,
    load,
    reason:
      "实测 " +
      rows.length +
      " / " +
      all.length +
      " 条，" +
      (heavy ? heavy+" 条至少三行，其中 "+long+" 条超过三行。" : "均在两行以内。") +
      (heavy ? "优先拆开连续长段，保留结果和关键条件。" : ""),
  };
}
