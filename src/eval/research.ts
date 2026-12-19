import type { Entry } from "./engine";
import { asserted } from "./claims";
import type { ProjectReview } from "./projectReview";

// A project experiment is evidence for methods, never for publication.
export function experimentSignals(e: Entry, related: boolean, review?: ProjectReview) {
  const points = e.points.flatMap(p => p.split(/[。；！\n]/)).map(asserted).filter(point =>
    /消融实验|消融对照|对照实验|基线对比|复现实验|ablation|baseline/i.test(point) &&
    /模型|算法|训练|样本|评测集|数据集|测试集|假设|论文|推理|消融|ablation/i.test(point) &&
    /负责|提出|设计|独立|构建|复现|实施|完成|验证|开展|改进/.test(point) &&
    !/仅阅读|阅读论文|未进行|未开展|未设计|拟开展|未做|他人主导/.test(point));
  if (!points.length) return;
  const result = paperSignals({...e, title:"", points}, related);
  const quote = review?.test?.quote;
  if (review && quote && points.some(p => p.includes(quote))) {
    const part = result.parts.find(([name]) => name === "实验设计")!;
    part[2] = Math.min(part[2], [0, 5, 10, 15, 20, 20][review.levels[4]] ?? part[2]);
  }
  return {...result, status: "实验实践"};
}

export function paperSignals(e: Entry, relevant: boolean) {
  const raw = [e.title, ...e.points].join("。");
  const text = raw
    .split(/[，。；,;]/)
    .filter(
      (s) =>
        !/计划|拟开展|预计|将要|尚未开展|未做|未进行|未开展|没有开展|他人主导|导师负责|导师主导|他人负责|仅阅读|计划复现/.test(
          s,
        ),
    )
    .join("。")
    .replace(
      /未(?:被)?(?:正式)?(?:录用|发表|接收|公开)|not accepted|未开源|非第一作者|计划发表|拟投稿|待发表/gi,
      "",
    );
  const status = /已发表|正式发表|published|已刊登/i.test(text)
    ? (["已发表", 20] as const)
    : /已录用|已接收|accepted/i.test(text)
      ? (["已录用", 18] as const)
      : /预印本|arxiv|preprint/i.test(text)
        ? (["预印本", 9] as const)
        : /在投|已投稿|审稿中|under review/i.test(text)
          ? (["审稿中", 6] as const)
          : (["研究进行中或状态不明", 0] as const);
  const author = text.match(
    /共同第一作者|共同一作|并列一作|第一作者|一作|第二作者|其他作者|co.first author|first author/i,
  )?.[0];
  const own = text.match(
    /(?:本人(?:负责|实现|设计|完成|复现)|独立|主导|负责|实现|设计|复现(?!脚本)).{3,36}/,
  )?.[0];
  const method = text.match(
    /(?:提出|改进|发现|研究假设|推导|创新).{4,36}/,
  )?.[0];
  const exp = text.match(
    /(?:消融实验|对照实验|基线|baseline|ablation|实验验证|复现实验)[^。]{0,36}/i,
  )?.[0];
  const data = /数据集|样本|测试集|评测集|置信区间|随机种子|误差分析/.test(text);
  const measured =
    !!exp &&
    /(?:提升|提高|下降|降低|减少|增加|优于|准确率|误差|AUC|F1|结果|从|对比|相比)[^。；]{0,18}\d|置信区间|未见显著差异|无显著差异/i.test(
      text,
    );
  const reproducible =
    /已开源|公开代码|公开数据|复现脚本|github\.com|实验脚本/i.test(text);
  return {
    status: status[0],
    parts: [
      [
        "发表状态",
        20,
        status[1],
        status[0] + " · 按自述，未核验期刊或会议等级",
      ],
      [
        "个人贡献",
        25,
        (own ? 20 : 0) + (author ? 5 : 0),
        author || "未说明署名，不推断作者顺序",
        own,
      ],
      ["研究方法", 20, method ? 20 : 0, "研究问题与方法改进", method],
      [
        "实验设计",
        20,
        (exp ? (measured ? 15 : 9) : 0) + (data && exp ? 5 : 0),
        exp && !measured ? "有实验方案，未见对照结果" : "对照、消融及数据条件",
        exp,
      ],
      ["方向相关", 10, relevant ? 10 : 0, "与所选方向的实践证据对照"],
      ["可复现性", 5, reproducible ? 5 : 0, "代码、数据或复现实验的材料"],
    ] as [string, number, number, string, string?][],
  };
}
export function placement(e: Entry) {
  const label = e.group + " " + e.title;
  return /暑期|暑期转正|summer intern/i.test(label)
    ? "暑期实习"
    : /日常实习/.test(label)
      ? "日常实习"
      : /研究实习|科研实习/.test(label)
        ? "研究实习"
        : /转正实习/.test(label)
          ? "转正导向实习"
          : /专项培养/.test(label)
            ? "专项培养"
            : "";
}
