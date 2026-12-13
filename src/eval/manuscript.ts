import { asserted } from "./claims";
import { effectPhrase, longPoint } from "./engine";
import { dimensionFor } from "./rubric";
import {
  measure,
  metrics,
  resolveAnchor,
  type EvidenceMark,
  type Anchor,
  type Box,
} from "./anchors";
import type { Resume } from "../flow";
import type { Evaluation } from "./engine";
import type { Comment } from "./judge";

export interface Region {
  id: string;
  kind: string;
  text: string;
  page: number;
  x: number;
  y: number;
  w: number;
  h: number;
}
export type Sheet = {
  image: string;
  privateBoxes?: Box[];
  width: number;
  height: number;
  regions: Region[];
};
export type Note = {
  edit?: {original:string;draft?:string;action:string;order:number};
  title: string;
  review?: string;
  targets?: EvidenceMark[];
  severity?: "优先" | "建议" | "参考";
  rule?: string;
  dimension?: string; dimensions?:string[]; entry?:number;
  body: string;
  lineId?: string;
  page?: number;
  quote?: string;
  type: "建议" | "核对" | "AI" | "亮点";
};

export async function captureManuscript(
  root: HTMLElement,
  doc: Resume,
): Promise<Sheet[]> {
  const papers = Array.from(
    root.querySelectorAll<HTMLElement>(".resume-paper"),
  );
  if (!papers.length) throw Error("未发现简历预览");
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.inert = true;
  host.style.cssText =
    "position:fixed;left:-50000px;top:0;pointer-events:none;width:max-content";
  const copies = papers.map((node) => {
    const copy = node.cloneNode(true) as HTMLElement;
    copy.style.transform = "none";
    copy.style.boxShadow = "none";
    copy
      .querySelectorAll(".selected,.armed,.flash-row")
      .forEach((el) => el.classList.remove("selected", "armed", "flash-row"));
    copy
      .querySelectorAll(
        ".picture-delete,.picture-resize,.moveable-control-box,.picture-page",
      )
      .forEach((el) => el.remove());
    copy
      .querySelectorAll<HTMLElement>(".paper-row,.floating-picture")
      .forEach((el) => {
        el.style.setProperty("outline", "none", "important");
        el.style.setProperty("box-shadow", "none", "important");
      });
    host.append(copy);
    return copy;
  });
  const kinds = new Map(doc.lines.map((l) => [l.id, l.kind]));
  (root.closest(".studio") ?? document.body).append(host);
  try {
    const { exportPaper } = await import("../domExport");
    await document.fonts.ready;
    const out: Sheet[] = [];
    for (const [page, copy] of copies.entries()) {
      await Promise.all(
        Array.from(copy.querySelectorAll("img")).map((img) =>
          img.decode().catch(() => {}),
        ),
      );
      const bounds = copy.getBoundingClientRect();
      const { left, top, width, height } = bounds;
      if (!width || !height) throw Error("页面尺寸不可用");
      const regions = Array.from(
        copy.querySelectorAll<HTMLElement>("[data-edit]"),
      )
        .map((el) => {
          const r = el.getBoundingClientRect(),
            id = el.dataset.edit!;
          const region = {
            id,
            page,
            kind: kinds.get(id) ?? "text",
            text: el.innerText.trim(),
            x: (r.left - left) / width,
            y: (r.top - top) / height,
            w: r.width / width,
            h: r.height / height,
          };
          measure(region, el, bounds);
          return region;
        })
        .filter((r) => r.text);
      // html-to-image rounds fractional font sizes down while cloning.
      // Restore the measured values in the raster copy to preserve line breaks.
      const sizes = new Map<string, number>();
      for (const el of [copy, ...copy.querySelectorAll("*")]) {
        const px = getComputedStyle(el).fontSize;
        if (!sizes.has(px)) sizes.set(px, sizes.size);
        el.setAttribute("data-proof-font", String(sizes.get(px)));
      }
      const css = Array.from(
        sizes,
        ([px, id]) =>
          '[data-proof-font="' + id + '"]{font-size:' + px + "!important}",
      ).join("\n");
      const image = await exportPaper(copy, "png", css);
      if (!image.startsWith("data:image/png")) throw Error("页面图像为空");
      const privateBoxes = Array.from(
        copy.querySelectorAll(".floating-picture,img"),
      ).map((el) => {
        const b = el.getBoundingClientRect();
        return {
          page,
          x: (b.x - left) / width,
          y: (b.y - top) / height,
          w: b.width / width,
          h: b.height / height,
        };
      });
      out.push({ width, height, image, regions, privateBoxes });
    }
    return out;
  } finally {
    host.remove();
  }
}

export function annotate(
  sheets: Sheet[],
  r: Evaluation,
  comments: Comment[],
  findings: {
    lineId?: string;
    page?: number;
    message: string;
    location: string;
  }[],
  entries: { id: string; pointIds?: string[]; points: string[] }[],
) {
  const lines = sheets.flatMap((s) => s.regions);
  const notes: Note[] = [];
  function attach(n: Note, anchors?: Anchor[]) {
    const refs = anchors?.length
      ? anchors
      : n.lineId
        ? [{ id: n.lineId, exact: n.quote }]
        : [];
    const targets = refs.map((ref) => resolveAnchor(lines, ref));
    const first = targets.find((t) => t.boxes.length);
    notes.push({
      ...n,
      dimension: dimensionFor(n.rule),
      targets,
      lineId: first?.id ?? n.lineId,
      page: first?.boxes[0].page ?? n.page,
      severity:
        n.severity ??
        (n.type === "亮点" ? "参考" : n.type === "核对" ? "优先" : "建议"),
      quote:
        n.quote ??
        targets
          .map((t) => t.exact)
          .filter(Boolean)
          .join(" · "),
    });
  }
  const placeholders = findings.filter((item) =>
    /可能含示例日期|请填写|尚未填写/.test(item.message),
  );
  if (placeholders.length)
    attach(
      {
        title: "投递前替换示例信息",
        rule: "A2",
        lineId: placeholders[0].lineId,
        type: "核对",
        body: "请核对示例年份、联系方式和填写提示，投递前替换为真实信息。",
      },
      lines.flatMap((l) =>
        Array.from(
          l.text.matchAll(
            /202X|20XX|X 等奖|[\w.+-]+@example\.com|填写[^。]{1,30}/gi,
          ),
          (m) => ({
            id: l.id,
            exact: m[0],
            prefix: l.text.slice(0, m.index),
            suffix: l.text.slice(m.index! + m[0].length),
          }),
        ),
      ),
    );
  for (const item of findings.filter((x) => !placeholders.includes(x)))
    attach(
      {
        title: item.location,
        rule:
          item.page != null || /超出|页面|分页|页尾|图片/.test(item.message)
            ? "L1"
            : "A4",
        body: item.message,
        lineId: item.lineId,
        page: item.page,
        type: "核对",
      },
      item.lineId
        ? [
            { id: item.lineId, frame: true },
            ...(/单独留在页尾/.test(item.message)
              ? [
                  {
                    id: sheets[(item.page ?? 0) + 1]?.regions[0]?.id,
                    frame: true,
                  },
                ]
              : []),
          ]
        : item.page != null && /没有可见内容/.test(item.message)
          ? [{ area: { page: item.page, x: 0.05, y: 0.04, w: 0.9, h: 0.92 } }]
          : [],
    );
  function locate(entry: number | undefined, quote?: string) {
    if (entry == null) return;
    const e = entries[entry];
    if (!e) return;
    if (!quote) return e.id;
    const ids = e.pointIds?.filter((_, i) => e.points[i].includes(quote)) ?? [];
    return ids.length === 1 ? ids[0] : undefined;
  }
  for (const c of r.checks) {
    if (
      (c.state !== "fail" && c.state !== "partial") ||
      ["A2", "L1"].includes(c.id)
    )
      continue;
    if (c.comments?.length) {
      for (const comment of c.comments) {
        const refs = comment.refs.map((v) => ({
          id:
            v.id ??
            (v.point != null && c.entry != null
              ? entries[v.source ?? c.entry]?.pointIds?.[v.point]
              : undefined),
          exact: v.exact,
          prefix: v.prefix,
          suffix: v.suffix,
          frame: v.frame,
        }));
        attach(
          {
            title: c.title, entry:c.entry, rule: c.id,
            body: comment.note,
            type: "AI",
            severity: c.state === "fail" && r.kinds?.[c.entry??-1]!=="开源贡献" ? "优先" : "建议",
          },
          refs,
        );
      }
      continue;
    }
    const fallback =
      c.id === "A1"
        ? lines[0]
        : c.id === "L2"
          ? lines.find(l=>entries.some(e=>e.pointIds?.some((id,j)=>id===l.id && longPoint(e,j))))
          : undefined;
    const id = c.lineId ?? locate(c.entry, c.quote) ?? fallback?.id;
    const focus =
      c.id === "C4"
        ? effectPhrase(c.quote ?? "")
        : c.id === "W1"
          ? c.quote?.match(/显著提升|大幅改善|极大提高|效果良好|赋能业务/)?.[0]
          : c.id === "C2"
            ? c.quote?.match(
                /(?:提升|提高|降低|减少|缩短|下降|增长).{0,10}\d+(?:\.\d+)?\s*[%％]/,
              )?.[0]
            : undefined;
    let refs: Anchor[] = [];
    if (c.id === "W2" && c.entry != null)
      refs =
        entries[c.entry].pointIds?.flatMap((pid, j) =>
          entries[c.entry!].points[j] === c.quote
            ? [{ id: pid, exact: c.quote }]
            : [],
        ) ?? [];
    if(c.id==="L3" && c.page!=null){
      const page=c.page-1;
      const regions=sheets[page]?.regions;
      if(regions){
        const y=Math.max(0,...regions.map(b=>b.y+b.h))+0.015;
        if(y<0.95)refs=[{area:{page,x:0.05,y,w:0.9,h:0.95-y}}];
      }
    }
    if (c.id === "L2")
      refs = entries.flatMap((e) =>
        e.points.flatMap((_, j) =>
          longPoint(e,j) ? [{ id: e.pointIds?.[j] }] : [],
        ),
      );
    attach(
      {
        title: c.title,
        entry:c.entry, severity: c.state === "fail" || c.id === "L3" ? "优先" : "建议",
        rule: c.id,
        body: c.note,
        lineId: id,
        quote: focus ?? c.quote,
        type: c.id.startsWith("M") ? "AI" : "建议",
      },
      refs,
    );
  }
  for (const c of comments)
    if (c.state !== "unknown")
      attach({
        rule: c.rule ?? "M4",
        title: c.state === "pass" ? "值得保留的写法" : "模型评语",
        type: c.state === "pass" ? "亮点" : "AI",
        lineId: locate(c.entry, c.quote),
        quote: c.quote,
        body: c.note,
      });
  for (const [i] of entries.entries()) {
    const delta = /(?:由|从)\s*\d[^，。；]{0,22}(?:至|到|为)\s*\d/;
    const point = entries[i].points.find((p) => delta.test(asserted(p)));
    const perf = entries[i].points.find(
      (p) => /P9[059]/i.test(asserted(p)) && /连接|并发/.test(p),
    );
    if (point) {
      const result = point.split(/[。，；]/).find((p) => delta.test(asserted(p)));
      attach({
        title: /命中|召回|准确率/.test(result ?? "")
          ? "检索效果有对照"
          : /传输量|流量|加载/.test(result ?? "")
            ? "性能收益有数据支撑"
            : "保留这组前后对照",
        type: "亮点",
        rule: "C1",
        quote: result ?? point,
        lineId: locate(i, point),
        body:
          "“" +
          result +
          "”给出了起点和终点。把测试条件和这组数据放在一起，读者就能判断两次测量是否可比。",
      });
    }
    if (
      perf &&
      !r.checks.some(
        (c) => c.entry === i && c.id === "C3" && c.state === "partial",
      ) &&
      !/计时|起止|端到端|采样|统计窗口/.test(perf)
    )
      attach(
        {
          title: "说明延迟从哪里算起",
          rule: "C3",
          type: "建议",
          quote: metrics(perf).length ? undefined : perf,
          lineId: locate(i, perf),
          body: "已有负载和分位数。读者还无法区分服务端处理耗时与客户端收到消息的耗时。请按真实测试补全「起点 → 终点」和采样时长。",
        },
        metrics(perf).map((exact) => ({ id: locate(i, perf), exact })),
      );
  }
  for (const a of r.abilities) {
    if (a.level >= 0.75 || !a.sources.includes("JD 要求")) continue;
    attach({
      rule: "coverage",
      title: a.name + " · 岗位要求",
      type: "建议",
      lineId: locate(a.entry, a.quote),
      quote: a.quote,
      body:
        a.label === "正文提及"
          ? "经历中提到了这项要求，但没有找到具体用法。可以补上你负责的环节和验证过程。"
          : "未在经历中找到直接支撑。若确实做过，写明在哪个任务中用到它。",
    });
  }
  // Keep original anchor IDs when grouping identical advice across entries.
  const distinct = new Map<string, Note>();
  for (const n of notes) {
    const community = n.type==="AI" && n.entry!=null && r.kinds?.[n.entry]==="开源贡献" && n.lineId;
    const key = community ? JSON.stringify(["pr",n.entry,n.lineId]) : JSON.stringify([
      n.dimension,
      n.title,
      n.body,
      n.severity,
      n.quote || "",
    ]);
    const prior = distinct.get(key);
    if (!prior) distinct.set(key, n);
    else {
      if(community) {
        prior.dimensions=[...new Set([...(prior.dimensions??[prior.dimension!]),n.dimension!])];
        prior.title="说清这次贡献解决的问题";
        prior.body="选一项代表性改动，用一句话交代触发场景和行为变化。保留 PR 链接，其他改动可以合并概括。";
      }
      for (const t of n.targets ?? []) {
        if (
          !prior.targets?.some(
            (x) =>
              x.id === t.id &&
              x.exact === t.exact &&
              x.boxes[0]?.page === t.boxes[0]?.page,
          )
        )
          prior.targets?.push(t);
      }
  }
  }
  const order = new Map(lines.map((l, i) => [l.id, i]));
  const rank = (n: Note) =>
    n.severity === "优先" ? 0 : n.type === "亮点" ? 2 : 1;
  const priority = new Map<string, number>();
  for (const n of distinct.values())
    priority.set(
      n.dimension!,
      Math.min(priority.get(n.dimension!) ?? 3, rank(n)),
    );
  return [...distinct.values()].sort(
    (a, b) =>
      priority.get(a.dimension!)! - priority.get(b.dimension!)! ||
      a.dimension!.localeCompare(b.dimension!, "zh") ||
      rank(a) - rank(b) ||
      (order.get(a.lineId ?? "") ?? Infinity) -
        (order.get(b.lineId ?? "") ?? Infinity),
  );
}

/** Only carry a review status forward for a unique surviving text reference.
 * All actual drawing coordinates come from this run. No old text is exported. */
export function recheckNotes(
  previous: Note[],
  current: Note[],
  sheets: Sheet[],
) {
  const lines = sheets.flatMap((s) => s.regions);
  for (const n of current) {
    const candidates = previous.filter(
      (p) => p.rule === n.rule && p.title === n.title && p.type === n.type,
    );
    if (!candidates.length) {
      n.review = "新增";
      continue;
    }
    const refs = n.targets?.filter((t) => t.kind === "text" && t.exact) ?? [];
    if (!refs.length) continue;
    const matches = candidates.filter(
      (p) =>
        p.targets?.length === refs.length &&
        p.targets.every((old, j) => {
          const ref = refs[j];
          if (
            !old.exact ||
            !ref.boxes.length ||
            old.id !== ref.id ||
            old.exact !== ref.exact
          )
            return false;
          return (
            JSON.stringify(resolveAnchor(lines, old).boxes) ===
            JSON.stringify(ref.boxes)
          );
        }),
    );
    n.review = matches.length === 1 ? "原文仍在" : "需重新核对";
  }
}
