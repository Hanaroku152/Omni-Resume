import {reviewAnchor} from "./scoring/judgment";
import { taskGroups, projectScope, contributionAction } from "./structure";
import { hasConcreteNeed, type Evaluation, type Facts } from "./engine";
import { hasOutcome, observableDelivery } from "./claims";

// Assess the whole entry. A single bullet need not restate the context of its siblings.
export function writing(r: Evaluation, f: Facts) {
  const rules = [
    [
      "STAR 叙事",
      20,
      "场景、职责、行动和结果都有交代。",
      "先写要解决的问题，再区分个人任务、具体做法和实际结果。",
    ],
    [
      "具体性",
      10,
      "动作和对象可辨认。",
      "用一个具体动作和受影响的对象替换抽象词，删掉不影响理解的术语。",
    ],
    [
      "职责与措辞",
      15,
      "未发现明显的措辞与职责落差。",
      "按实际分工写清你决定了什么、团队完成了什么，删除没有依据的范围描述。",
    ],
    [
      "成果与归因",
      20,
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
      25,
      "未见明显重复或过长的段落。",
      "合并重复内容，拆开不同任务，每条优先交代一个结果。",
    ],
  ] as const;
  const narratives: string[][] = [];
  let baselineGaps = 0;
  let unverified = 0;
  const cases = f.entries.map((e, entry) => {
    const tasks = taskGroups(e.points);
    const points = tasks.flatMap((t) => t.lines);
    if (!points.length) return [];
    const text = points.join("。");
    const checks = r.checks.filter((c) => c.entry === entry);
    const weak = (id: string) =>
      checks.find((c) => c.id === id && ["partial", "fail"].includes(c.state));
    const narrative = ["工作实践", "项目"].includes(r.kinds[entry]);
    const scope = r.kinds[entry] === "项目" ? projectScope(e) : undefined;
    const stories = tasks.map(({ context: background, lines }) => {
      const text = lines.join("。");
      const context =
        !!background || lines.some(hasConcreteNeed) ||
        /漏读|过期|跳错页|超时|为避免|为方便|针对|面对|为了|为解决|需求|背景|场景|痛点|弱网|断网|中断|瓶颈|问题|冲突|故障|修复|用户反馈|因.{1,16}导致|challenge|problem/i.test(
          text,
        );
      const task =
        /负责|独立|主导|承担|牵头|目标|分工|受托|协调|交付|owned|led\b/i.test(
          text,
        );
      const action = lines.some(contributionAction) ||
        /改用|校验|写入|订阅|广播|解耦|绑定|比对|设计|分析|实现|搭建|开发|修复|调整|改为|调研|走访|访谈|撰写|策划|培训|组织|制作|运营|编写|测试|验证|复现|提取|抽取|提炼|重传|重试|记录|追踪|索引|生成|解析|切分|聚合|重构|标注|训练|部署|拆分|对比|制定|优化|改进|实施|上线|跟进|built|developed|designed/i.test(
          text,
        );
      const outcome =
        hasOutcome(text) || lines.some(observableDelivery) ||
        /(?:中断|断网|失败|重连|超时).{0,16}(?:只|仅|自动)(?:需|会)?(?:重传|重试|恢复|重发)|被采纳|已合并|签约|复购|通过验收|采纳|获奖|录用|发表|采用了|减少了|不再出现|客户确认|复用|点击.{1,20}可(?:以)?(?:跳转|查看|定位|恢复)|通过审核|increased|adopted/i.test(
          text,
        );
      const missing = [
        !context && "背景",
        !task &&
          scope !== "solo" &&
          !(
            action &&
            (scope === "unknown" || /改用|改为|排查|校验|联调/.test(text))
          ) &&
          "个人任务",
        !action && "具体行动",
        !outcome && "结果",
      ].filter(Boolean);
      return { missing, action, outcome, anchor: lines[0] };
    });
    const { missing, anchor } = stories
      .slice()
      .sort((a, b) => b.missing.length - a.missing.length)[0];
    const outcome = stories.some((t) => t.outcome);
    const action = stories.some((t) => t.action && t.outcome);
    const vague = points.find(
      (t) =>
        /赋能|抓手|深度协同|全面赋能|价值闭环|全面提升|沉淀能力|提质增效|全方位|打通全链路|显著提升|大幅改善/.test(
          t,
        ) && !hasOutcome(t),
    );
    const stacked = points.find(
      (t) =>
        // Count adjacent tool names, not separate clauses describing the solution.
        /(?:[A-Za-z][\w.#-]*\s*[、,，+]\s*){2,}[A-Za-z][\w.#-]*/.test(t) &&
        /技术栈|熟悉|基于|使用|精通/.test(t) &&
        !/为了解决|用于|分别|改为|针对|避免|实现|解决|负责|处理/.test(t) &&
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
    const baseline = weak("C2");
    const attribution = baseline || weak("C4");
    if (narrative) {
      for (const story of stories)
        narratives.push(
          story.missing.filter((v): v is string => typeof v === "string"),
        );
      if (baseline) baselineGaps++;
      else if (attribution) unverified++;
    }
    const loads = points.map(readingLoad).sort((a,b)=>b.cost-a.cost);
    const dense = loads[0];
    const opinion = weak("M4");
    // Pure length complaints share the existing reading-load criterion.
    const logic = opinion && reviewAnchor(opinion,entry,e.points)>=0 &&
      !(dense.cost && /过长|冗长|段落密度|超过三行/.test(opinion.note) && !/指代|歧义|主次|逻辑/.test(opinion.note)) ? opinion : undefined;
    const cost = Math.min(1, .4*dense.cost + .6*loads.reduce((n,l)=>n+l.cost,0)/loads.length + .25*loads.filter(l=>l.cost>=.5).length/loads.length);
    function check(value: number, reason = "", quote = points[0]) {
      return { value, reason, quote, entry };
    }
    return [
      narrative
        ? check(
            1 -
              stories.reduce((n, t) => n + t.missing.length, 0) /
                (4 * stories.length),
            missing.length
              ? "这段描述还没交代清楚" + missing.join("、") + "。"
              : "",
            anchor,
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
          ? check(
              0.5,
              baseline
                ? "这项变化缺少比较基准。"
                : "还看不出这项效果是怎么验证的。",
              attribution.quote,
            )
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
      dense.cost || weak("W2")
        ? check(
            1 - Math.max(cost, weak("W2") ? .5 : 0),
            dense.cost ? dense.reason : "这段经历存在重复描述。",
            dense.cost ? dense.text : weak("W2")?.quote,
          )
        : check(1),
    ];
  });
  const lines = rules.flatMap(([name, max, good, advice], i) => {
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
        // Only the quoted task is addressed by this suggestion.
        repairShare: (1 - worst.value) / items.length,
        reason: worst.reason || good,
        advice:
          name === "STAR 叙事" && worst.reason
            ? worst.reason.replace(
                "这段描述还没交代清楚",
                "结合这项任务，交代清楚",
              )
            : name === "成果与归因" &&
                /最终一致|缓存一致/.test(worst.quote || "")
              ? "如果测过同步延迟或更新失败后的恢复过程，写明测试结果。否则只写已经实现的同步方式。"
              : advice,
        entry: worst.entry,
        quote: worst.reason ? worst.quote : undefined,
      },
    ];
  });
  const star = lines.find((l) => l.name === "STAR 叙事");
  if (!star) return lines;
  const count = narratives.length;
  const gaps = ["结果", "个人任务", "具体行动", "背景"]
    .map((name) => ({
      name,
      missing: narratives.filter((parts) => parts.includes(name)).length,
    }))
    .sort((a, b) => b.missing - a.missing);
  const most = gaps[0];
  const complete = star.earned / star.max >= 0.8 && most.missing <= count / 2;
  const overall = complete
    ? "整体符合 STAR 原则"
    : star.earned / star.max >= 0.55
      ? "部分符合 STAR 原则"
      : "整体叙述不够完整";
  const weak = (name: string) =>
    lines.some((l) => l.name === name && l.earned < l.max);
  let detail = "";
  if (!complete && most.missing) {
    const gap = {
      结果: "做了什么有交代，实际效果还不清楚",
      个人任务: "个人承担的任务还不够明确",
      具体行动: "缺少解决问题的具体过程",
      背景: "还不容易看出这些工作要解决什么问题",
    };
    detail = gap[most.name as keyof typeof gap];
    if (
      most.name === "结果" &&
      gaps.find((g) => g.name === "具体行动")!.missing >= count / 2
    )
      detail = "具体做法和结果都交代得较少";
  } else if (baselineGaps || unverified) {
    const action =
      !weak("具体性") && !weak("逻辑与专业表达") ? "做法具体，" : "";
    detail =
      action +
      (baselineGaps >= unverified
        ? "部分成果没写清比较基准"
        : "部分成果与个人行动的联系不够清楚");
  } else if (weak("职责与措辞"))
    detail = "部分职责描述超出了现有材料能支持的范围";
  else if (weak("具体性")) detail = "部分表述偏抽象，具体做法还不够鲜明";
  else if (weak("逻辑与专业表达")) detail = "部分语句的逻辑关系还不够清楚";
  else if (weak("精炼与可读性")) detail = "部分描述稍显冗长";
  else if (most.missing) detail = "部分经历对" + most.name + "的交代还不够完整";
  else detail = "任务、行动和结果都交代得很清楚";
  const summary = overall + "，" + detail;
  return lines.map((l) =>
    l === star ? { ...l, summary, overallStar: complete } : l,
  );
}

// Content only. Reflowing text cannot change the writing grade.
export function readingLoad(text: string) {
  const width = text.replace(/[\x00-\x7f]{2}/g,"x").length;
  const clauses = text.split(/[，；,。]/).filter(s => s.trim().length >= 4);
  const terms = new Set(text.match(/[A-Za-z][A-Za-z0-9.+#-]{2,}/g)).size;
  const outcome = text.search(/(?:降低|降至|提高|提升|缩短|成功率|准确率|延迟|耗时|吞吐|转化率|CTR|P95)[^，。；]{0,14}\d/i);
  const buried = width > 85 && outcome > text.length * .7;
  const complex = width > 88 && clauses.length >= 5;
  const jargon = width > 85 && terms >= 6 && clauses.length >= 3;
  const cost = Math.min(.8, (width > 160 ? .25 : width > 120 ? .16 : width > 95 ? .08 : 0) +
    (complex ? .25 : 0) + (jargon ? .15 : 0) + (buried ? .2 : 0));
  return {text, cost, reason: buried ? "关键结果靠后，先写变化，再交代做法。" :
    complex ? "一条里有多步操作，建议按任务拆开，保留关键取舍。" :
    jargon ? "技术名称集中，优先保留能解释方案的术语。" : "单条描述较长，建议删去重复背景。"};
}
