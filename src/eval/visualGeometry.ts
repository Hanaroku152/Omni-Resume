import type { Sheet, Region } from "./manuscript";
import { visualRows } from "./anchors";
import { ink } from "./visualInk";
import type { RuleId, Observation } from "./visualRules";

const lists = (r: Region) => ["bullet", "ordered"].includes(r.kind);
const heading = (r: Region) => ["section", "entry"].includes(r.kind);
const median = (n: number[]) =>
  [...n].sort((a, b) => a - b)[Math.floor(n.length / 2)];
const dateEnd = /(?:20\d{2}[./年-]\d{1,2}月?|至今|现在)$/;
// Editor-only geometry lives with the snapshot, never in outbound review data.
const decorations = new WeakMap<
  Region,
  { divider?: number; offset?: number; images: number }
>();
export function measureDecorations(r: Region, el: HTMLElement, page: DOMRect) {
  const rect = el.getBoundingClientRect(),
    css = getComputedStyle(el);
  const images = Array.from(el.querySelectorAll("img"));
  const icon = images.find((i) => i.width > 0 && i.height > 0);
  const line = visualRows(r)[0];
  const box = icon?.getBoundingClientRect();
  const offset =
    box && line && box.height < rect.height * 1.25
      ? Math.abs(
          (box.top + box.height / 2 - page.top) / page.height -
            (line.y + line.bottom) / 2,
        ) /
        (line.bottom - line.y)
      : undefined;
  const divider =
    r.kind === "section" && parseFloat(css.borderBottomWidth) > 0
      ? (rect.right - page.left) / page.width
      : undefined;
  decorations.set(r, { offset, divider, images: images.length });
}
export function layoutMeasurements(sheets: Sheet[], scanPages: number[] = []) {
  const result: Observation[] = [];
  sheets.forEach(({ regions }, index) => {
    const page = index + 1;
    const add = (id: RuleId, loss: number, note: string, r?: Region) =>
      result.push({ id, loss, note, page, anchor: r?.id });
    const lines = regions
      .map((r) => ({ r, rows: visualRows(r) }))
      .filter((x) => x.rows.length);
    if (!lines.length) return;
    const scanned = scanPages.includes(page);
    const bodyText = (r: Region) => lists(r) || r.kind === "text";
    if (!scanned) {
      const meta = lines.map(({ r }) => ({ r, ...decorations.get(r) }));
      const icons = meta.filter((m) => m.offset != null);
      if (icons.length) {
        const off = icons.find((m) => m.offset! > 0.45);
        add(
          "icon",
          off ? 0.25 : 0,
          off ? "图标与首行文字中心偏差较大。" : "图标与文字中心接近。",
          off?.r,
        );
      }
      if (meta.some((m) => m.images))
        add("assets", 0, "已检查行内图片加载状态。");
      const dividers = meta.filter((m) => m.divider != null);
      if (dividers.length >= 3) {
        const edge = median(dividers.map((m) => m.divider!));
        const bad = dividers.find((m) => Math.abs(m.divider! - edge) > 0.03);
        add(
          "divider",
          bad ? 0.2 : 0,
          bad ? "同级分隔线右端未对齐。" : "同级分隔线右端一致。",
          bad?.r,
        );
      }
      const last = lines.at(-1)!.r;
      const body = lines.filter(({ r }) => bodyText(r));
      const flat = lines.flatMap(({ r, rows }) =>
        rows.map((row) => ({ ...row, r })),
      );
      const clip = flat.find(
        (l) =>
          l.x < -0.003 || l.y < -0.003 || l.right > 1.003 || l.bottom > 1.003,
      );
      if (clip) add("clip", 1, "文字越过纸张边界，请核对导出页。", clip.r);
      const byY = flat.slice().sort((a, b) => a.y - b.y);
      let overlap: Region | undefined;
      for (let i = 0; i < byY.length && !overlap; i++) {
        const a = byY[i];
        for (let j = i + 1; j < byY.length && byY[j].y < a.bottom; j++) {
          const b = byY[j];
          if (
            a.r.id !== b.r.id &&
            Math.min(a.bottom, b.bottom) - b.y >
              0.48 * Math.min(a.bottom - a.y, b.bottom - b.y) &&
            Math.min(a.right, b.right) - Math.max(a.x, b.x) > 0.04 &&
            !a.r.text.includes(b.r.text) &&
            !b.r.text.includes(a.r.text)
          ) {
            overlap = b.r;
            break;
          }
        }
      }
      if (lines.length > 1 && (!overlap || overlap.id !== clip?.r.id))
        add(
          "overlap",
          overlap && overlap.id !== clip?.r.id ? 0.6 : 0,
          overlap ? "两行文字区域明显重叠，请核对。" : "未发现明显文字重叠。",
          overlap,
        );
      const continuing = sheets[index + 1]?.regions.find(
        (r) => r.id === last.id,
      );
      if (index < sheets.length - 1 && !scanPages.includes(page + 1)) {
        if (heading(last))
          add("orphan", 0.5, "标题单独留在页末，建议与正文同页。", last);
        else if (continuing && visualRows(continuing).length === 1)
          add("orphan", 0.2, "段落仅最后一行跨页。", last);
        else add("orphan", 0, "未见页末孤立标题或跨页孤行。");
        const next = sheets[index + 1].regions[0];
        if (continuing) add("split", 0, "跨页段落可追溯到同一条经历。");
        else if (next && !heading(last) && lists(next) && lists(last))
          add("split", 0, "下一页从列表开始，请核对经历归属。", next);
      }
      const heads = lines.filter((l) => l.r.kind === "section");
      const entries = lines.filter((l) => l.r.kind === "entry");
      const aligned = (
        id: RuleId,
        items: typeof lines,
        edge: (item: (typeof lines)[number]) => number,
        label: string,
      ) => {
        if (items.length < 3) return;
        // Separate intentional columns before comparing baselines.
        if (
          id === "left" &&
          items.some((l) => l.rows[0].x > 0.45) &&
          items.some((l) => l.rows[0].x < 0.35)
        ) {
          for (const right of [false, true])
            aligned(
              id,
              items.filter((l) => l.rows[0].x > 0.45 === right),
              edge,
              label,
            );
          return;
        }
        const positions = items.map(edge),
          base = median(positions);
        if (
          positions.filter((x) => Math.abs(x - base) < 0.008).length <
          items.length * 0.66
        )
          return;
        const bad = items.find((l) => Math.abs(edge(l) - base) > 0.025);
        add(
          id,
          bad?.r?.id ? 0.2 : 0,
          bad ? label + "偏离同级基准线。" : label + "基本一致。",
          bad?.r,
        );
      };
      aligned(
        "left",
        heads.length >= 3 ? heads : entries,
        (l) => l.rows[0].x,
        "标题左边界",
      );
      const dated = entries.filter(
        (l) =>
          l.rows.length === 1 &&
          dateEnd.test(l.rows[0].text) &&
          l.rows[0].right > 0.75,
      );
      aligned("date", dated, (l) => l.rows[0].right, "日期右边界");
      const wrapped = body.filter((l) => lists(l.r) && l.rows.length > 1);
      const misplaced = wrapped.find((l) =>
        l.rows.slice(1).some((row) => Math.abs(row.x - l.rows[0].x) > 0.048),
      );
      if (wrapped.length)
        add(
          "indent",
          misplaced?.r.id ? 0.2 : 0,
          misplaced
            ? "续行与首行缩进相差超过页宽的 4.8%。"
            : "列表续行缩进稳定。",
          misplaced?.r,
        );
      const breaks = wrapped.filter((l) =>
        l.rows
          .slice(1)
          .some(
            (row, i) =>
              /^[，。；、！？：）】]/.test(row.text) ||
              (/\d$/.test(l.rows[i].text) && /^[%％]/.test(row.text)) ||
              [
                "SpringBoot",
                "JavaScript",
                "TypeScript",
                "PostgreSQL",
                "Kubernetes",
                "Redis",
                "P99",
              ].some((term) =>
                Array.from({ length: term.length - 1 }, (_, k) => k + 1).some(
                  (split) =>
                    l.rows[i].text.endsWith(term.slice(0, split)) &&
                    row.text.startsWith(term.slice(split)),
                ),
              ),
          ),
      );
      const tail = wrapped.find((l) => l.rows.at(-1)!.text.length <= 2);
      if (wrapped.length)
        add(
          "breaks",
          breaks.length > 1 ? 0.4 : breaks.length ? 0.2 : 0,
          breaks.length
            ? "检查行首标点或被拆开的术语、百分号。"
            : tail
              ? "末行仅一两个字符，可微调换行。"
              : "未见明显断行问题。",
          breaks[0]?.r ?? tail?.r,
        );
      if (body.length >= 3) {
        const crowded = flat
          .filter((l) => bodyText(l.r))
          .reduce((n, l) => n + (l.bottom - l.y) * (l.right - l.x), 0);
        add(
          "density",
          Math.min(0.8, Math.max(0, (crowded - 0.5) * 2.4)),
          "正文文字框约占页面 " + Math.round(crowded * 100) + "%。",
        );
        const edge = Math.min(
          ...flat
            .filter((l) => bodyText(l.r))
            .flatMap((l) => [l.x, 1 - l.right]),
        );
        if (edge >= 0)
          add(
            "margin",
            Math.min(0.6, Math.max(0, (0.026 - edge) * 22)),
            "正文最窄侧边距约为页宽的 " + Math.round(edge * 100) + "%。",
          );
        const cluster = lines.find(
          (l, i) =>
            lists(l.r) &&
            l.rows.length >= 4 &&
            lines
              .slice(i + 1, i + 3)
              .filter((x) => lists(x.r) && x.rows.length >= 4).length === 2,
        );
        if (cluster)
          add(
            "cluster",
            0.4,
            "连续三条至少四行，可把每条的结论提前。",
            cluster.r,
          );
        else add("cluster", 0, "未出现连续三条四行以上的要点。");
      }
      const blocks = lines.flatMap(({ r, rows }, i) => {
        const before = lines[i - 1],
          after = lines[i + 1];
        if (
          !heading(r) ||
          !before ||
          !after ||
          heading(before.r) ||
          heading(after.r)
        )
          return [];
        const up = rows[0].y - before.rows.at(-1)!.bottom,
          down = after.rows[0].y - rows.at(-1)!.bottom;
        return up >= 0 && down >= 0 ? [{ r, up, down }] : [];
      });
      const detached = blocks.find((b) => b.down > b.up * 2 + 0.012);
      if (blocks.length)
        add(
          "gap",
          detached ? 0.25 : 0,
          detached
            ? "标题与下文的距离明显大于与上文的距离。"
            : "标题与下文间隔正常。",
          detached?.r,
        );
    }
    const colored = lines.flatMap(({ r }) => {
      const c = ink.get(r);
      return c ? [{ r, ...c }] : [];
    });
    for (const id of ["contrast", "secondary"] as const) {
      const samples = colored.filter((c) =>
        id === "contrast"
          ? bodyText(c.r)
          : c.r.kind === "entry" && dateEnd.test(c.r.text.trim()),
      );
      if (!samples.length) continue;
      const low = samples.filter((c) => c.ratio < 2.8);
      const ratio = Math.min(...samples.map((c) => c.ratio));
      add(
        id,
        low.length ? Math.min(1, (2.8 - ratio) * 0.67) : 0,
        "抽样文字与背景的最低对比度约 " + ratio.toFixed(1) + "∶1。",
        low[0]?.r,
      );
    }
    const gray = colored.filter((c) => c.ratio >= 2.8);
    const faint = gray.find((c) => c.gray < 0.13);
    if (gray.length)
      add(
        "gray",
        faint?.r.id ? 0.4 : 0,
        faint
          ? "转为灰度后文字与底色过于接近。"
          : "抽样文字转为灰度后仍可辨认。",
        faint?.r,
      );
    const accents = colored.filter((c) => c.r.kind === "section");
    if (accents.length >= 3) {
      const center = [0, 1, 2].map((i) => median(accents.map((c) => c.fg[i])));
      const odd = accents.find(
        (c) => Math.hypot(...center.map((v, i) => v - c.fg[i])) > 0.65,
      );
      add(
        "accent",
        0,
        odd ? "章节标题用色不同，请确认是否有意区分。" : "同级标题用色接近。",
        odd?.r,
      );
    }
  });
  return result;
}
