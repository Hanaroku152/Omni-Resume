import type { Decision } from "./engine";
export function inspectType(root: HTMLElement): Decision[] {
  const rows = Array.from(
    root.querySelectorAll<HTMLElement>(
      ".resume-paper :is(.row-bullet,.row-ordered,.row-text:not(.row-contact),.row-section)",
    ),
  )
    .filter((el) => el.textContent?.trim())
    .map((el) => {
      const ink = el.querySelector<HTMLElement>(".ink") || el;
      const css = getComputedStyle(ink),
        size = parseFloat(css.fontSize);
      return {
        id:
          el.dataset.edit ||
          el.closest<HTMLElement>("[data-edit]")?.dataset.edit,
        heading: el.classList.contains("row-section"),
        size,
        face: css.fontFamily.split(",")[0].replace(/["']/g, ""),
        spacing: (parseFloat(css.letterSpacing) || 0) / size,
        ratio: parseFloat(css.lineHeight) / size,
        weight: Number(css.fontWeight),
        color: css.color,
        text: ink.textContent || "",
      };
    })
    .filter((x) => x.size > 0);
  const body = rows.filter((x) => !x.heading),
    heads = rows.filter((x) => x.heading);
  if (!body.length) return [];
  const result: Decision[] = [];
  const check = (
    id: string,
    title: string,
    note: string,
    issue?: (typeof rows)[number],
  ) =>
    result.push({
      id,
      title,
      note,
      area: "视觉设计",
      state: issue ? "partial" : "pass",
      lineId: issue?.id,
    });
  const spacing = body.find((x) => x.spacing < -0.05 || x.spacing > 0.18);
  check(
    "D4",
    "正文字距",
    spacing
      ? "该段字距约 " +
          spacing.spacing.toFixed(2) +
          " em。先恢复常规字距，检查笔画粘连和断词。"
      : "未发现极端压缩或拉宽的字距。",
    spacing,
  );
  const faces = [...new Set(body.map((x) => x.face))];
  check(
    "D5",
    "字体一致性",
    "正文首选字体为 " +
      faces.slice(0, 3).join("、") +
      (faces.length > 2 ? "，建议统一同级段落的字体。" : "。"),
    faces.length > 2 ? body.find((x) => x.face === faces[2]) : undefined,
  );
  const sizes = [...new Set(body.map((x) => Math.round(x.size * 1.5) / 2))];
  check(
    "D6",
    "字号一致性",
    "正文使用 " +
      sizes.length +
      " 档字号" +
      (sizes.length > 2 ? "，同级段落尽量统一。" : "。"),
    sizes.length > 2
      ? body.find((x) => Math.round(x.size * 1.5) / 2 === sizes[2])
      : undefined,
  );
  const loose = body.find((x) => x.ratio > 2.1 || x.ratio < 1.1);
  if (body.some((x) => Number.isFinite(x.ratio)))
    check(
      "D7",
      "局部行距",
      loose
        ? "该段行高是字号的 " +
            loose.ratio.toFixed(2) +
            " 倍，和相邻段落对照后调整。"
        : "未发现局部行距异常。",
      loose,
    );
  const mixed = body.flatMap((r) =>
    [
      ...r.text.matchAll(
        /[\u4e00-\u9fff]([ \u2009\u00a0]?)[A-Za-z]{2,}|[A-Za-z]{2,}([ \u2009\u00a0]?)[\u4e00-\u9fff]/g,
      ),
    ].map((m) => ({ row: r, space: !!(m[1] || m[2]) })),
  );
  if (mixed.length >= 4) {
    const spaces = mixed.filter((m) => m.space).length;
    const inconsistent = Math.min(spaces, mixed.length - spaces) >= 2;
    check(
      "D8",
      "中英文混排",
      "中英文相邻处 " +
        mixed.length +
        " 处，其中 " +
        spaces +
        " 处有空格。" +
        (inconsistent
          ? "同类术语两侧的留空方式不一致，建议统一。"
          : "未见明显混用。"),
      inconsistent
        ? mixed.find((m) => m.space === spaces < mixed.length / 2)?.row
        : undefined,
    );
  }
  if (heads.length > 1) {
    const style = (x: (typeof rows)[number]) =>
      [x.size, x.weight, x.color, x.face].join("|");
    const mismatch = heads.find((x) => style(x) !== style(heads[0]));
    check(
      "D9",
      "章节风格",
      mismatch
        ? "同级标题的字号、字重、颜色或字体不一致，检查是否有意区分。"
        : "同级标题的字体、字号、字重和颜色一致。",
      mismatch,
    );
  }
  return result;
}
