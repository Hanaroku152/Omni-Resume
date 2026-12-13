import type { Evaluation, Facts } from "./engine";
import { asserted, hasOutcome } from "./claims";
import { policy } from "./profiles";

// Assess the whole entry. A single bullet need not restate the context of its siblings.
export function writing(r: Evaluation, f: Facts) {
  const rules = [
    [
      "STAR 叙事",
      25,
      "场景、职责、行动和结果都有交代。",
      "先写要解决的问题，再区分个人任务、具体做法和实际结果。",
    ],
    [
      "具体性",
      20,
      "动作和对象可辨认。",
      "用一个具体动作和受影响的对象替换抽象词，删掉不影响理解的术语。",
    ],
    [
      "职责与措辞",
      20,
      "未发现明显的措辞与职责落差。",
      "按实际分工写清你决定了什么、团队完成了什么，删除没有依据的范围描述。",
    ],
    [
      "成果与归因",
      15,
      "成果与行动有对应依据。",
      "说明哪项操作带来了什么变化。已有百分比时写清比较对象，没有数据时可写验收结果。",
    ],
    [
      "逻辑与专业表达",
      10,
      "未发现明显的逻辑或指代问题。",
      "按问题、做法和验证的顺序组织，明确指代及方案选择理由。",
    ],
    [
      "精炼与可读性",
      10,
      "未见明显重复或过长的段落。",
      "合并重复内容，拆开不同任务，每条优先交代一个结果。",
    ],
  ] as const;
  const cases = f.entries.map((e, entry) => {
    const points = e.points.map(asserted).filter((t) => t.trim());
    if (!points.length) return [];
    const text = points.join("。");
    const checks = r.checks.filter((c) => c.entry === entry);
    const weak = (id: string) =>
      checks.find((c) => c.id === id && ["partial", "fail"].includes(c.state));
    const context =
      /针对|面对|为了|为解决|需求|背景|场景|痛点|瓶颈|问题|冲突|故障|修复|用户反馈|因.{1,16}导致|challenge|problem/i.test(
        text,
      );
    const task =
      /负责|独立|主导|承担|牵头|目标|分工|受托|协调|交付|owned|led\b/i.test(
        text,
      );
    const action =
      /设计|分析|实现|搭建|开发|修复|调整|改为|调研|走访|访谈|撰写|策划|培训|组织|制作|运营|编写|测试|验证|复现|拆分|对比|制定|优化|改进|实施|上线|跟进|built|developed|designed/i.test(
        text,
      );
    const outcome =
      hasOutcome(text) ||
      /被采纳|已合并|签约|复购|通过验收|采纳|获奖|录用|发表|采用了|减少了|不再出现|客户确认|复用|通过审核|increased|adopted/i.test(
        text,
      );
    const narrative = ["工作实践", "项目"].includes(r.kinds[entry]);
    const missing = [
      !context && "背景",
      !task && "个人任务",
      !action && "具体行动",
      !outcome && "结果",
    ].filter(Boolean);
    const vague = points.find(
      (t) =>
        /赋能|抓手|深度协同|全面赋能|价值闭环|全面提升|沉淀能力|提质增效|全方位|打通全链路|显著提升|大幅改善/.test(
          t,
        ) && !hasOutcome(t),
    );
    const stacked = points.find(
      (t) =>
        t.split(/[、,，+]/).length >= 4 &&
        /技术栈|熟悉|基于|使用|精通/.test(t) &&
        !/为了解决|用于|分别|改为|针对|避免/.test(t) &&
        !hasOutcome(t),
    );
    const inflated = points.find(
      (t) =>
        /行业领先|颠覆性|世界一流|革命性|从零到一主导|千万级|企业级|全栈式|战略级|全权负责|主导.{0,12}架构/.test(
          t,
        ) && !/权衡|选型|对照|评审|取舍|相比|决定|改为|峰值|实测/.test(text),
    );
    const counted = points.find((t) =>
      /\d+\s*(?:个接口|行代码|场活动|篇文章|份报告|次会议|个页面)/.test(t),
    );
    const attribution = weak("C2") || weak("C4");
    const logic = weak("M4");
    const dense = points.find((t) => t.length > policy.longLine);
    function check(value: number, reason = "", quote = points[0]) {
      return { value, reason, quote, entry };
    }
    return [
      narrative
        ? check(
            1 - missing.length / 4,
            missing.length
              ? "这段经历还难以辨认" + missing.join("、") + "。"
              : "",
          )
        : null,
      vague || stacked || weak("W1")
        ? check(
            0.4,
            vague
              ? "抽象措辞没有说明具体变化。"
              : stacked
                ? "工具名称集中出现，难以看出各自解决了什么问题。"
                : "效果描述偏笼统。",
            vague || stacked || weak("W1")?.quote,
          )
        : check(1),
      inflated
        ? check(
            0.4,
            "措辞强调了规模或主导权，文中缺少相应的决策或规模依据。",
            inflated,
          )
        : check(1),
      !narrative
        ? null
        : attribution
          ? check(0.5, "结果缺少对照或归因依据。", attribution.quote)
          : !outcome
            ? check(
                0.25,
                counted
                  ? "数量反映工作量，尚未说明使用效果。"
                  : "尚未交代交付物如何被使用或验收。",
                counted,
              )
            : !action
              ? check(0.5, "有结果，个人动作与变化之间的联系不明确。")
              : check(1),
      logic
        ? check(
            logic.state === "fail" ? 0 : 0.5,
            logic.assessment || "句中主次或指代不够明确。",
            logic.quote,
          )
        : check(1),
      dense || weak("W2")
        ? check(
            0.5,
            dense
              ? "单条描述达 " + dense.length + " 字符，不同任务容易混在一起。"
              : "这段经历存在重复描述。",
            dense || weak("W2")?.quote,
          )
        : check(1),
    ];
  });
  return rules.flatMap(([name, max, good, advice], i) => {
    const items = cases.flatMap((c) => (c[i] ? [c[i]!] : []));
    if (!items.length) return [];
    const worst = items.sort((a, b) => a.value - b.value)[0];
    const earned =
      Math.round(
        (max * 10 * items.reduce((s, v) => s + v.value, 0)) / items.length,
      ) / 10;
    return [
      {
        name,
        max,
        earned,
        reason: worst.reason || good,
        advice,
        entry: worst.entry,
        quote: worst.reason ? worst.quote : undefined,
      },
    ];
  });
}
