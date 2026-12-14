// Keep original wording and punctuation intact. Never parse resume or model text as HTML.
function emphasizeReport(root) {
  for (const p of root.querySelectorAll("p, .questions li")) {
    const text = p.textContent;
    if (
      text.length < 32 ||
      p.childElementCount ||
      p.closest(".quality, .proofPage, .pointDetail")
    )
      continue;
    const limit = Math.min(24, Math.floor(text.length * 0.43));
    const metric = text.match(
      /(?:P(?:50|90|95|99)\s*延迟(?:为|约)?\s*|(?:由|从)\s*\d+(?:\.\d+)?\s*(?:MB|GB|ms|s|秒|分钟|%)?\s*(?:降至|提升至|提高至|缩短至)\s*|降低|下降|提升|减少|加粗文字约占正文的|正文中位字号为|单条描述长达)\s*\d+(?:\.\d+)?\s*(?:MB|GB|ms|s|秒|分钟|%|pt|个字符)/i,
    )?.[0];
    const phrases = text
      .split(/[。！？；，：\n]/)
      .map((s) =>
        s
          .trim()
          .replace(
            /^(?:以及|但我还看不出|能看出你同时关注|相比之下|不过|因此|这说明|我更关心|你已经写清了|更重要的是|你的\s*)/,
            "",
          ),
      )
      .filter(
        (s) =>
          s.length >= 6 &&
          s.length <= limit &&
          !/[「」“”]/.test(s) &&
          !/^(?:相比|例如|如果|当你|在此|对于|从实习到|面试官可能|这段经历中)/.test(
            s,
          ),
      );
    const relevance = (s) =>
      /证据|不足|缺少|尚未|不能|更难|较少|难以|不够|优势|价值|可靠|核心|关键|体现|能力|决定|验证|实际|结果|实现|取舍|说服力|风险|受限|清晰/.test(
        s,
      )
        ? 2
        : /项目|工程|技术|工作|方案|设计|实践|经验|判断/.test(s)
          ? 1
          : 0;
    const key =
      metric && metric.length <= limit
        ? metric
        : phrases.sort(
            (a, b) => relevance(b) - relevance(a) || b.length - a.length,
          )[0];
    if (!key) continue;
    const offset = text.indexOf(key);
    const emphasis = document.createElement("strong");
    emphasis.className = "keyPhrase";
    emphasis.textContent = key;
    p.replaceChildren(
      text.slice(0, offset),
      emphasis,
      text.slice(offset + key.length),
    );
  }
}
// Shared by the cover, manuscript and score detail. Indices also identify live editor anchors.
const notesByIndex = (report.notes || []).map((n, i) => ({ n, i }));
const strengths = notesByIndex.filter(({ n }) => n.type === "亮点");
const issues = notesByIndex
  .filter(({ n }) => n.type !== "亮点")
  .sort(
    (a, b) => Number(b.n.severity === "优先") - Number(a.n.severity === "优先"),
  );
const resolved = new Set();
// Shared skills alone cannot establish practice in a second discipline.
function supportsRole(a, role) {
  if (!a.sources.includes(role)) return false;
  const ev = report.evaluation;
  const rolesFor = (skill) =>
    ev.target.roles.filter((r) => skill.sources.includes(r));
  if (rolesFor(a).length < 2) return true;
  return ev.abilities.some(
    (other) =>
      other.entry === a.entry &&
      other.level >= 0.75 &&
      other.sources.includes(role) &&
      rolesFor(other).length === 1,
  );
}
function renderCover(intro, meta, ev) {
  const shown = ev.abilities.filter((a) => a.level >= 0.75 && entries[a.entry]);
  const supports = (role) => shown.some((a) => supportsRole(a, role));
  const backend = supports("后端开发");
  const agent = supports("Agent 开发");
  const covers = (name) => shown.some((a) => a.name === name);
  const seen = new Set(shown.map((a) => a.entry));
  const has = (id, state) =>
    ev.checks.some((c) => c.id === id && c.state === state);
  const evidence = has("C1", "pass");
  const role = ev.target.roles.find(supports);
  const hasWork = ev.kinds.includes("工作实践");
  const hasProject = ev.kinds.includes("项目");
  const mixed =
    [...seen].some((i) => ev.kinds[i] === "工作实践") &&
    [...seen].some((i) => ev.kinds[i] === "项目");
  let strength = role
    ? "从" +
      (mixed ? "实习和项目" : hasWork ? "工作实践" : "项目经历") +
      "中，可以看出你在" +
      shown
        .filter((a) => supportsRole(a, role))
        .slice(0, 2)
        .map((a) => a.name)
        .join("和") +
      "方面的实际经验。" +
      (evidence ? "具体的交付结果让读者更容易判断你的工作价值。" : "")
    : evidence
      ? "经历中能看到你交付的成果，读者可以据此判断你参与了哪些实际工作。"
      : "目前的描述还难以让读者判断，你独立承担了哪些任务，以及工作最终带来了什么变化。";
  if (backend && agent) {
    const system = covers("可靠性")
      ? "服务在异常情况下能否可靠运行"
      : covers("并发处理")
        ? "系统如何应对并发请求"
        : "服务如何支撑实际业务";
    const ai = covers("效果评测")
      ? "如何判断智能体的输出是否可靠"
      : covers("上下文管理")
        ? "智能体如何利用已有信息完成任务"
        : "智能体如何完成具体任务";
    strength =
      "从" +
      (mixed ? "实习到项目" : "已有经历中") +
      "，能看出你同时关注" +
      system +
      "，以及" +
      ai +
      "。这让你在需要把智能体接入现有业务系统的岗位上更有说服力。";
  } else if (!entries.length) {
    strength =
      "当前没有识别到完整的实习或项目正文，还无法判断你的优势和适合的岗位。";
  }
  const required = ev.abilities.filter(
    (a) => a.sources.includes("JD 要求") && a.level < 0.75,
  );
  let perspective = required.length
    ? "简历对所做工作的描述，比对岗位必备能力的展示更充分。招聘方能看出你解决问题的思路，却未必能判断你对目标岗位常用技术的熟悉程度。"
    : has("B1", "partial") || has("B1", "fail")
      ? "目前，团队做成了什么比你个人作了哪些决定更清楚。这会影响读者对你独立承担任务能力的判断。"
      : agent && !covers("效果评测")
        ? "相比智能体的实现过程，简历对实际使用效果的说明较少。面试官可能更想知道，你如何判断它是否真正帮到了用户。"
        : has("C2", "partial") || has("C4", "partial")
          ? "技术方案写得比成果归因更清楚。读者能理解做法，却不容易分辨哪些改善来自你的关键决策。"
          : has("L2", "partial")
            ? "经历中的细节比较密集，读者快速浏览时容易错过你最重要的贡献。"
            : role && seen.size > 1
              ? "多段经历对同一方向形成了相互印证，读者容易看出你希望继续深入的领域。"
              : "";
  const profile = report.score.portrait;
  const sources =
    profile?.entries.map((i) => short(entries[i])).filter(Boolean) || [];
  if (profile && sources.length) {
    const where = sources.map((name) => "「" + name + "」").join("和");
    const lead = profile.entries[0];
    const review = report.score.entryReviews.find(r=>r.entry===lead);
    const comparison = entries[lead].points.flatMap(point=>{
      if (/预计|计划|目标为|期望|未能|未达到/.test(point)) return [];
      const topic = point.match(/^([^，。；：:]{2,16})[：:]/)?.[1];
      const result = point.split(/[。；]/).map(t=>t.trim()).find(t=>
        t.length<=58 && /(?:由|从)\s*\d[^，。；]{0,20}(?:降至|提高至|提升至|缩短至|增至)\s*\d/.test(t));
      return topic && result ? [{topic,result}] : [];
    })[0];
    const insight = {
      实践派: comparison
        ? "在「"+sources[0]+"」的"+comparison.topic+"任务中，你用前后对比说明了改动的效果。"+comparison.result.replace(/^[^：:]{2,16}[：:]\s*/,"")+"。"
        : review ? "「"+sources[0]+"」这段经历中，"+review.text : strength,
      科研派: where+"展示了你的研究过程。实验条件和方法的选择，是理解这段研究最有价值的线索。",
      实干派: where+"中具体的实现细节，能让读者看出你是怎样把需求做成可用功能的。",
      开源派: where+"中有可追溯的开源贡献。具体的修改和维护记录比仓库热度更能说明你做过什么。",
      产品派: where+"把实际用户和功能改动联系起来，能看出你在考虑产品交付后的使用体验。",
      全能派: where+"分别展示了实际工作和项目开发中的成果，两类经历相互印证。",
      深耕派: where+"里的技术实践有一条共同主线，能看出你在不同任务中持续积累的经验。",
    };
    strength = insight[profile.label] || strength;
  }
  if (profile?.label==="学院派" && !evidence) strength="教育背景是这份简历里比较突出的部分。课程和研究经历中，最能说明岗位能力的是你亲手解决过的问题。";
  if (profile?.label==="竞赛派") strength="竞赛成绩是这份简历的亮点。评审还会关注你在比赛中如何分析问题、选择方案和验证结果。";
  const narrative = ev.narrative;
  if (!narrative && entries.length) {
    if (ev.target.tone === "mean" && role) {
      if (!required.length && agent && !covers("效果评测"))
        perspective =
          "你已经写清了智能体如何运行，但我还看不出它在哪些任务上比原有流程更可靠。功能跑通只能证明实现，不能单独证明效果。";
      if (!perspective)
        perspective =
          "最值得追问的是你亲自做了哪些决定，以及这些决定如何改变了结果。";
    } else if (ev.target.tone === "幼师" && role) {
      strength = "你已经有了值得肯定的实践积累。" + strength;
    }
  }
  const result = report.score.standing;
  const primary = ev.target.roles[0];
  const field = primary || (ev.target.needs.length ? "目标岗位" : "");
  const jobs = report.score.groups[0].lines.flatMap(l=>l.work?[l.work]:[]);
  const mismatch = field && (ev.target.needs.some(n=>!n.bonus) || ev.abilities.some(a=>a.weight>0 && a.sources.includes(primary))) && jobs.length && jobs.every(j=>!j.relevant && j.merit>0);
  const missing = required.slice(0,2).map(a=>a.name).join("、");
  const title = add(intro,"h2");
  if (result && profile) {
    title.append("你是一个" + result.level + "的");
    const tail = add(title,"span","","candidateType");
    add(tail,"span","「"+profile.label+"」","portraitLabel");
    tail.append("候选人");
  } else {
    title.textContent = report.score.incomplete ? "审阅尚未完成，暂不判断岗位匹配度" : "还需更多经历来判断岗位匹配度";
  }
  if (missing) perspective = "岗位明确要求的「"+missing+"」还缺少具体任务支撑。仅凭现有材料，难以判断你能否独立完成这部分工作。";
  else if (mismatch) perspective = "「"+jobs[0].title+"」体现了原岗位的交付经验，但没有写明你在工作中承担过哪些"+field+"任务。"+(hasProject?"目前招聘方主要得从项目中判断你与这个方向的匹配度。":"");
  if (result) {
    const position = add(intro, "div", "", "standing");
    add(position, "strong", "预估" + result.position.replace(/^约/, ""));
    position.title = "根据评分模型估算，未使用真实投递排名";
  }
  const traits = [
    covers("可靠性") && "系统可靠性",
    covers("效果评测") && "效果验证",
    covers("并发处理") && "并发处理",
    covers("实验设计") && "实验分析",
    covers("工具调用") && "工具集成",
    covers("性能优化") && "性能优化",
    covers("数据存储") && "数据存储",
    ...shown
      .filter(
        (a) =>
          !a.sources.some((s) => s.startsWith("JD ")) &&
          ![
            "可靠性",
            "效果评测",
            "并发处理",
            "实验设计",
            "工具调用",
            "性能优化",
            "数据存储",
          ].includes(a.name),
      )
      .map((a) => a.name),
  ]
    .filter(Boolean)
    .slice(0, 3);
  if (traits.length) {
    const list = add(intro, "div", "", "profileTraits");
    for (const tag of traits) add(list, "span", tag);
  }

  if (
    !narrative &&
    ev.target.tone === "mean" &&
    (report.score.total ?? 0) < 81 &&
    entries.length &&
    perspective
  ) {
    add(intro, "p", perspective);
    add(intro, "p", strength);
  } else {
    add(intro, "p", narrative?.strength || strength);
    if (entries.length && (narrative || perspective))
      add(intro, "p", narrative?.improvement || perspective);
  }

  const sample =
    has("A2", "partial") || issues.some(({ n }) => n.rule === "A2");
  const reasons = [...ev.blockers];
  if (sample) reasons.push("仍有示例信息，请替换后再投递");
  if (!entries.length) reasons.push("未识别到经历正文");
  if (!report.sheets?.length) reasons.push("原稿截图缺失");
  if (report.score.incomplete) reasons.push("部分审阅未完成，暂不显示总分");
  else if (report.score.total == null) reasons.push("评分证据不足");
  if (!reasons.length) return;
  const tag = add(meta, "details", "", "quality");
  const label = report.score.incomplete
    ? "部分完成"
    : ev.blockers.length
      ? "投递前需核对"
      : sample
        ? "含示例信息"
        : "需补充检查";
  add(tag, "summary", label);
  const box = add(tag, "div");
  reasons.forEach((reason) => add(box, "div", reason));
  document.addEventListener("click", (event) => {
    if (!tag.contains(event.target)) tag.open = false;
  });
  tag.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      tag.open = false;
      tag.querySelector("summary").focus();
    }
  });
}
function noteHelp(card, n) {
  if (n.type === "亮点") return;
  const hints = {
    A2: ["逐项确认", "联系方式能否收到回复？年份、奖项和技能是否都已替换？"],
    B2: [
      "补充背景",
      "原方案在哪种情况下遇到什么限制？只保留影响技术选择的那一条约束。",
    ],
    B3: ["补充取舍", "当时还考虑过什么方案？用一个真实约束解释最终选择。"],
    B4: ["补充边界", "找一个真实发生的失败场景，说明如何发现、恢复和验证。"],
    L3: [
      "调整顺序",
      "先删减重复的产品介绍，保留个人决策和验证结果，再检查分页。",
    ],
    B1: [
      "责任范围",
      "把自己负责的模块和团队共同交付的部分分开，写清你做出的关键决定。",
    ],
    C1: ["验证过程", "选一次真实验收，说明输入条件、期望行为和实际观察结果。"],
    C2: [
      "对照条件",
      "注明比较的版本或周期，说明两次测量的负载和环境是否一致。",
    ],
    C3: [
      "延迟口径",
      "交代测量的起止点、采样时长和实际负载，区分平均值与分位数。",
    ],
    L2: [
      "拆分建议",
      "第一句交代问题和你做的决定。另起一条写如何验证，以及最终结果。",
    ],
    D1: [
      "打印核对",
      "按实际大小预览 PDF。若小字难读，优先删减重复描述，再调大字号。",
    ],
  };
  if (n.rule === "C4" && /去重/.test(n.title))
    hints.C4 = [
      "先确认",
      "上传同一文件前后，实际对象数有变化吗？没有测试数据时，只描述复用已有对象的条件。",
    ];
  if (hints[n.rule]) {
    const el = add(card, "div", "", "advice");
    add(el, "small", hints[n.rule][0]);
    add(el, "p", hints[n.rule][1]);
  }
}
function roleReading(host, r) {
  const roles = r.target.roles;
  if (!roles.length && !r.abilities.length) {
    add(
      host,
      "p",
      "本次为通用评测。选择求职方向或添加岗位要求后，可查看已有经历与目标岗位之间的差距。",
    );
    return;
  }
  const groups = add(host, "div", "", "roleReading");
  const prompts = {
    服务开发: "一个接口的职责、请求流程和异常返回",
    数据存储: "读写路径、数据规模和一致性取舍",
    并发处理: "峰值负载、瓶颈和压测前后的延迟",
    可靠性: "故障场景、恢复策略和验证结果",
    可观测性: "一次用日志、指标或链路追踪定位故障的过程",
    任务编排: "任务如何拆分、失败后从哪一步恢复",
    工具调用: "工具选择条件、参数校验和失败处理",
    上下文管理: "上下文如何取舍，以及对成本或准确率的影响",
    效果评测: "测试集、对照方案和评测结果",
    检索增强: "检索结果如何用于回答，以及引用如何验证",
    性能优化: "优化前后的测量条件和用户体验变化",
    在线实验: "分组方式、实验周期与核心指标的变化",
    数据质量: "异常样本的识别、修复和复查方式",
  };
  const directions = roles.map((role) => [
    role,
    r.abilities.filter((a) => supportsRole(a, role)),
  ]);
  const jd = r.abilities.filter((a) =>
    a.sources.some((s) => s.startsWith("JD ")),
  );
  if (jd.length) directions.push(["岗位要求", jd]);
  function matrix(label, headers, rows) {
    if (!rows.length) return;
    const area = add(host, "div", "", "comparison");
    const table = add(area, "table");
    add(table, "caption", label);
    const header = add(add(table, "thead"), "tr");
    for (const title of headers) add(header, "th", title).scope = "col";
    const body = add(table, "tbody");
    for (const [name, ...cells] of rows) {
      const line = add(body, "tr");
      add(line, "th", name).scope = "row";
      cells.forEach((value) => add(line, "td", value || "—"));
    }
  }
  function topicsFor(hits) {
    const topics = new Map();
    for (const hit of hits) {
      const topic = hit.quote?.match(/^([^：:。]{2,20})[：:]/)?.[1] || "";
      if (!topics.has(topic)) topics.set(topic, []);
      topics.get(topic).push(hit.name);
    }
    return [...topics]
      .map(([topic, names]) =>
        topic ? topic + "（" + names.join("、") + "）" : names.join("、"),
      )
      .join("、");
  }
  if (roles.length > 1) {
    const rows = entries
      .map((entry, i) => [
        short(entry),
        ...roles.map((role) =>
          topicsFor(
            r.abilities.filter(
              (a) => a.entry === i && a.level >= 0.75 && supportsRole(a, role),
            ),
          ),
        ),
      ])
      .filter((row) => row.slice(1).some(Boolean));
    matrix("同一段经历，投不同方向时突出什么", ["经历", ...roles], rows);
  }
  matrix(
    "岗位要求逐项核对",
    ["岗位要求", "证据强度", "对应原文"],
    jd.map((a) => [
      (a.sources.includes("JD 加分") ? "优先 · " : "必备 · ") + a.name,
      a.label,

      entries[a.entry] && a.quote
        ? short(entries[a.entry]) + " · " + (a.excerpt || a.quote)
        : a.label === "仅技能栏"
          ? "可补充一次实际应用"
          : "暂未找到对应经历",
    ]),
  );
  for (const [role, items] of directions) {
    const el = add(groups, "div");
    add(el, "h3", role);
    add(el, "h4", items === jd ? "已有依据" : "适合在哪里");
    const byEntry = new Map();
    for (const a of items.filter((a) => a.level >= 0.75 && entries[a.entry])) {
      if (!byEntry.has(a.entry)) byEntry.set(a.entry, []);
      byEntry.get(a.entry).push(a);
    }
    if (!byEntry.size)
      add(
        el,
        "p",
        items === jd
          ? "暂未找到与这些要求对应的具体做法。"
          : "简历里暂未找到能直接支撑这一方向的实践。",
      );
    if (roles.length <= 1 && items !== jd)
      for (const [index, hits] of [...byEntry].sort(
        (a, b) => b[1].length - a[1].length,
      )) {
        const line = add(el, "p");
        add(line, "strong", short(entries[index]));
        line.append("　" + topicsFor(hits));
      }
    const strongest = [...byEntry].sort(
      (a, b) =>
        Math.max(...b[1].map((h) => h.rank)) -
        Math.max(...a[1].map((h) => h.rank)),
    )[0];
    if (strongest) {
      const [idx, hits] = strongest;
      const selected = hits.slice().sort((a, b) => b.rank - a.rank)[0];
      const review = r.checks.find(
        (c) =>
          c.id === "M5" &&
          c.entry === idx &&
          c.state === "pass" &&
          c.note.includes(selected.name),
      );
      add(
        el,
        "p",
        review?.note ||
          (items === jd
            ? "「" +
              short(entries[idx]) +
              "」中有" +
              selected.name +
              "的应用实例" +
              (selected.sources.includes("JD 加分") ? "，可作为加分项。" : "。")
            : ""
          ).trim() ||
          "投递时建议优先展开「" +
            short(entries[idx]) +
            "」的" +
            selected.name +
            "，讲清" +
            (Object.hasOwn(prompts, selected.name)
              ? prompts[selected.name]
              : "个人负责的环节及验证方式") +
            "。",
      );
    }
    const gaps = items.filter(
      (a) => a.level < 0.75 && items === jd && a.sources.includes("JD 要求"),
    );
    // Attribute a gap only to the same paragraph as the demonstrated skill.
    const evidence =
      !gaps.length &&
      r.checks.find(
        (c) =>
          ["C2", "C3", "C4"].includes(c.id) &&
          c.state === "partial" &&
          c.quote &&
          byEntry
            .get(c.entry)
            ?.some(
              (a) =>
                a.weight > 0 &&
                a.quote &&
                entries[c.entry].points.some(
                  (p) => p.includes(a.quote) && p.includes(c.quote),
                ),
            ),
      );
    add(el, "h4", gaps.length ? "还差在哪里" : "建议补强", "roleGap");
    if (evidence) {
      const fragment = evidence.quote.match(
        /(?:提升|提高|降低|减少|缩短|下降|增长).{0,10}\d+(?:\.\d+)?\s*[%％]/,
      )?.[0];
      const topic = evidence.quote.match(/^([^：:。]{2,22})[：:]/)?.[1];
      add(
        el,
        "p",
        "「" +
          short(entries[evidence.entry]) +
          "」" +
          (topic ? "的" + topic : "") +
          (evidence.id === "C2" && fragment
            ? "写了「" +
              fragment +
              "」。补一句和哪个版本或时间段相比，保留相对值即可。"
            : " · " + evidence.note),
      );
      continue;
    }
    const applied = items.filter((a) => a.level === 0.75 && a.weight > 0);
    if (!gaps.length && applied.length) {
      const a =
        applied.find((x) => Object.hasOwn(prompts, x.name)) || applied[0];
      const scene = entries[a.entry]
        ? "在「" + short(entries[a.entry]) + "」里，"
        : "";
      const hint = Object.hasOwn(prompts, a.name)
        ? prompts[a.name]
        : "你承担的环节和一次真实验收";
      add(
        el,
        "p",
        scene + "「" + a.name + "」有做法。可以用一个例子说明" + hint + "。",
      );
      continue;
    }

    if (!gaps.length) {
      add(
        el,
        "p",
        strongest && items.some((a) => a.weight > 0)
          ? "可用「" +
              short(entries[strongest[0]]) +
              "」的" +
              strongest[1][0].name +
              "说明" +
              (Object.hasOwn(prompts, strongest[1][0].name)
                ? prompts[strongest[1][0].name]
                : "一项关键决策及验证方法") +
              "。具体缺口还需对照岗位描述。"
          : "没有需要核对的必备条件。",
      );
      continue;
    }
    for (const [label, subset] of [
      ["正文提到「#」，但没有写清具体做法。", gaps.filter((a) => a.level > 0)],
      ["「#」只出现在技能栏。", gaps.filter((a) => a.label === "仅技能栏")],
      [
        "暂未找到能体现「#」的经历。",
        gaps.filter((a) => !a.level && a.label !== "仅技能栏"),
      ],
    ]) {
      if (subset.length)
        add(
          el,
          "p",
          label.replace("#", () => subset.map((a) => a.name).join("、")),
        );
    }
    const gap = gaps.find((a) => Object.hasOwn(prompts, a.name)) || gaps[0];
    const hint = Object.hasOwn(prompts, gap.name)
      ? prompts[gap.name]
      : "你负责的任务、具体做法和验证结果";
    add(el, "p", "如有相关实践，可补充" + hint + "。");
  }
}

function quickTake(host, text) {
  if (!text) return;
  add(host, "div", /[。！？]$/.test(text) ? text : text + "。", "quickTake");
}

function experienceTake(lines, reviews, work, headline) {
  const lead = lines.find(l => l.entry != null);
  const job = lead?.work;
  if (work && job?.merit) {
    const e = entries[lead.entry];
    const core = job.owned && e.points.some(p =>
      !/未参与|不负责|未负责|未涉及|协助|旁听|熟悉|非核心|非.*核心|未主导|计划|拟负责/.test(p) &&
      /(?:主导|负责|独立设计|独立开发)[^，。；]{0,14}核心(?:业务|链路|模块|系统)/.test(p));
    const place = { "S+": "大厂", S: "大厂", A: "知名企业", "基础模型": "基础模型公司", "研究机构": "研究机构" }[job.platform] || "";
    const experience = /实习/.test(job.type) ? "实习" : "工作";
    if (!job.relevant) return place ? "这段"+place+experience+"有分量，和目标岗位的联系却偏弱" : "最突出的一段经历和目标岗位还有距离";
    if (core) return "这段"+place+experience+"很有分量，你直接承担了核心任务";
    if (place && job.owned && job.quality >= 30)
      return "这段"+place+experience+"很扎实，能看出你承担的具体责任";
    if (place && !job.owned) return place+"经历很亮眼，但还看不清你具体负责哪一块";
  }
  if (headline) return headline;
  if (!lead) return work ? "这段经历还看不出具体交付" : "项目介绍还看不出实现深度";
  if (work) {
    const strong = lines.filter(l=>l.work?.owned && l.work.relevant && l.work.quality>=30);
    if (strong.length>1) return "多段对口经历都有明确交付，实战积累很扎实";
    if (job?.owned && job.measured) return "这段经历挺扎实，你做的改动有实实在在的效果";
    if (job?.owned) return "你负责哪一块很清楚，实际效果还不够突出";
    return "能看出团队做了什么，个人贡献还不够突出";
  }
  const named = short(entries[lead.entry]);
  const subject = named.length <= 14 ? "「"+named+"」" : "最突出的项目";
  const solid = (l,key) => l.parts?.some(p=>p.name===key && p.max && p.earned===p.max);
  if (reviews.every(r=>r.text.includes("重合较多"))) return "题材和功能都很常见，个人设计还没显出差异";
  if (lines.length>1 && lines.every(l=>l.parts?.some(p=>p.name==="测试验证" && p.earned>=p.max*.8)))
    return "这些项目都有具体测试结果，能看出方案在什么条件下有效";
  if (solid(lead,"技术难度") && solid(lead,"架构取舍")) return subject+"有技术含量，难点和方案取舍都讲清了";
  if (solid(lead,"测试验证")) return subject+"最有说服力，有具体的验证结果";
  if (solid(lead,"使用价值")) return subject+"有实际使用记录，这点很加分";
  if (solid(lead,"架构取舍")) return subject+"打动人的地方是讲清了为什么这么设计";
  return solid(lead,"实际需求") ? subject+"要解决的问题很清楚，技术取舍还不突出" : "项目做了什么能看懂，为什么值得做还不清楚";
}

function directionPanel(host, phase) {
  const rows = report.score.directions;
  const measured = rows.filter(r => r.scores[phase] != null);
  const best = measured.slice().sort((a,b)=>b.scores[phase]-a.scores[phase])[0];
  const current = !phase;
  const label = phase ? ["","当天","数周","数月"][phase]+"后预估" : "当前匹配度";
  if (current) {
    const main = rows[0];

    const distinct = measured.length>1 && best.scores[0]>0 && measured.filter(r=>r.scores[0]===best.scores[0]).length===1;
    if (!measured.length) quickTake(host,"现有材料还不足以判断岗位匹配度");

    else if (!main.available) quickTake(host,"主方向还需要填写岗位的必备要求");
    else if (distinct && !main.byJD && measured.every(r=>!r.byJD)) quickTake(host,"现有经历与「"+best.name+"」最匹配");
    else if (main.strengths.length && main.missing.length) quickTake(host,"「"+main.strengths[0]+"」是亮点，「"+main.missing[0]+"」的实践还不明显");
    else if (main.strengths.length) quickTake(host,"主方向的核心要求都有实践支撑");
    else quickTake(host,"目前还看不出主方向的核心实践");
  }
  const list = add(host,"div","","fitList");
  list.setAttribute("aria-label",label);
  for(const [index,r] of rows.entries()){
    const score = r.scores[phase];
    const line = add(list,"div","","fitLine");
    const title = add(line,"div","","fitTitle");
    const name = add(title,"strong",r.name);
    if (!index && report.evaluation.target.roles.length) {
      const star = add(name,"span"," ★");
      star.setAttribute("aria-label","主方向");
    }
    if(score==null){
      if(r.available){ add(title,"small","缺少经历"); continue; }
      add(title,"small","待补充要求");
      add(line,"p",index?"将这个方向设为主方向并填写岗位要求后，可单独评估。":"填写目标岗位的必备要求后，可根据实际经历判断匹配度。");
      continue;
    }
    const value=add(title,"b");
    if(score>r.scores[0]) add(value,"small",r.scores[0]+"% → ");
    value.append(score+"%");
    const track=add(line,"div","","fitTrack");
    add(track,"i").style.width=score+"%";
    if(current){
      const evidence = [];
      if(r.verified.length) evidence.push(r.verified.join("、")+"有结果验证");
      if(r.applied.length) evidence.push(r.applied.join("、")+"写清了做法，验证结果还不明确");
      if(r.missing.length) evidence.push("尚未看到"+r.missing.join("、")+"的应用实例");
      add(line,"p",evidence.join("。")+"。");
    }
  }
  const main = rows[0];
  if(current && main?.requirements.length){
    const jd = add(host,"div","","jdCheck");
    add(jd,"strong","职位要求核对");
    add(jd,"small",main.byJD ? "自定义方向按必备项评估" : "单独核对，不计入方向匹配度");
    for(const q of main.requirements){
      const row=add(jd,"div");
      add(row,"span",q.name+(q.optional?"（优先）":"（必备）"));
      const state=q.applied?"有实践":q.evidence==="仅技能栏"?"仅技能栏":q.evidence==="正文提及"?"仅提及":"待确认";
      add(row,"span",state,q.applied?"met":"");
    }
  } else if(rows.length>1 && measured.length) add(host,"div","★ 为主方向，各方向独立评估。","fitFoot");
}
function renderCompetition(root, d) {
  const ev = report.evaluation,
    tone = ev.target.tone || "经典";
  const voice = (kind, classic, strict) =>
    tone === "mean" ? strict : tone === "幼师" ? kind : classic;
  const lines = d.lines.filter((l) => l.max > 0);
  const status = (id) =>
    ev.checks.find((c) => c.id === id && !["unknown", "na"].includes(c.state));
  const model = (id, i) =>
    ev.checks.find(
      (c) =>
        c.id === id &&
        c.entry === i &&
        !["unknown", "na"].includes(c.state) &&
        c.assessment,
    )?.assessment;
  const part = (l, name) => l.parts?.find((p) => p.name === name);
  const full = (l, n) => {
    const p = part(l, n);
    return p?.max > 0 && p.earned === p.max;
  };
  const kind =
    { 实习与工作: "工作实践", 项目质量: "项目", 方向匹配度: "岗位匹配" }[
      d.label
    ] || d.label;
  const reading = ev.readings?.find((r) => r.kind === kind);
  add(root, "h3", kind === "岗位匹配" ? "方向匹配度" : d.label);
  const host = add(root, "div", "", "scoreReason");
  const displayed = new Set();
  function item(title, text) {
    if (text && displayed.has(text) && !["工作实践", "附加能力"].includes(kind))
      return;
    if (text) displayed.add(text);
    const box = add(host, "div", "", "readingPoint");
    if (title) add(box, "strong", title);
    if (text) add(box, "p", text);
  }
  const headline = reading?.headline && !/核心业务|大厂|核心团队|头部企业|顶尖/.test(reading.headline) ? reading.headline : "";
  if (kind === "教育背景") {
    const field = (name) =>
      lines.find((l) => l.name === name && l.earned)?.reason;
    const degree = field("学历"),
      major = field("专业相关性"),
      band = field("院校背景")?.split(" · ")[0],
      rank = field("学业表现");
    const evidence = [band, major, degree, rank].filter(Boolean);
    const role = ev.target.roles[0] || "目标岗位";
    const practice = ev.abilities.find(a=>a.level>=.75 && supportsRole(a,role) && entries[a.entry]);
    quickTake(host,major ? (practice ? "专业对口，也有拿得出手的实践" : "专业背景对口，实践深度还得看具体经历") :
      practice ? "比起专业名称，实际做过的工作更能说明你适合"+role :
      evidence.length ? "学历信息已有体现，和目标岗位的联系还不明显" : "教育信息有限，暂时看不出专业匹配度");
    const profile = add(host,"div","","educationFacts");
    for (const fact of evidence) add(profile,"span",fact);
    if (practice) item("", "「"+short(entries[practice.entry])+"」里的"+practice.name+"实践与"+role+"直接相关。");
    return;
  }
  if (kind === "视觉排版") {
    const issue = (id) =>
      status(id)?.state === "partial" || status(id)?.state === "fail";
    const metric = (id) => status(id)?.note.split("。")[0];
    const problems = [
      ["L1","版面有越界或分页问题，扫读容易被打断"],
      ["D1","正文字号偏小，读长段落有点费劲"],
      ["D2","行距偏紧，连续几行挤在一起不好读"],
      ["D7","局部行距忽宽忽窄，读起来有些跳"],
      ["L2","有些条目超过三行，重点容易被埋住"],
      ["D3","加粗用得有点多，真正的重点反而不显眼"],
      ["D9","标题样式不统一，章节层次不够清楚"],
      ["D6","同级正文字号不一，读起来有些跳"],
      ["D5","正文字体不够统一，版面显得有点杂"],
      ["D4","字距不太自然，正文读起来有点费劲"],
      ["D8","中英文间距不统一，细节有些乱"],
      ["L3","末页空得有点多，内容分布不够均衡"],
    ];
    const problem = problems.find(([id])=>issue(id));
    const visual = model("M3")?.trim();
    const brief = visual && visual.length<=32 && !/先看到|最先|首先看到|第一眼看到|顺序定位|率先|[。！？].+/.test(visual);
    const comfortable = ["D1","D2"].every(id=>status(id)?.state==="pass");
    quickTake(host, problem ? problem[1] :
      brief ? visual :
      issue("M3") ? "扫读时不太容易抓住重点" :
      comfortable ? voice("字号和行距都挺合适，读起来很舒服","字号和行距都很合适，正文读起来很顺","字号、行距都合适，排版没拖后腿") :
      "排版信息有限，暂时看不出整体阅读效果");
    const rows = [
      [
        "字体与字号",
        [
          metric("D5")?.split("，")[0].replace("正文首选字体为 ",""),
          metric("D1") && metric("D1").replace("正文中位字号为 ","正文中位字号 "),
          status("D6") &&
            (issue("D6") ? "同级正文字号变化较多" : "字号统一"),
        ],
      ],
      [
        "行距与字距",
        [
          metric("D2")?.replace("正文行高约为字号的 ","行高约 "),
          status("D7") &&
            (issue("D7") ? "局部行距偏离常规范围" : "行距稳定"),
          status("D4") && (issue("D4") ? metric("D4") : "字距正常"),
        ],
      ],
      [
        "层级与强调",
        [
          status("D9") &&
            (issue("D9") ? "同级标题的样式有差异" : "同级标题样式一致"),
          metric("D3") && metric("D3").replace("加粗文字约占正文的 ","正文加粗占比约 ") + (issue("D3") ? "，多处强调分散了注意力" : ""),
        ],
      ],
      [
        "中英文混排",
        [
          status("D8") &&
            metric("D8").replace(/中英文相邻处 (\d+) 处，其中 (\d+) 处有空格/,(_,total,spaces)=>total===spaces?total+" 处中英文交界均留有空格":total+" 处交界中有 "+spaces+" 处留有空格") +
              (issue("D8") ? "，间距不统一" : ""),
        ],
      ],
      [
        "页面分布",
        [
          status("L1") &&
            (issue("L1") ? "存在布局异常" : "未见明显越界或孤立标题"),
          status("L3") && (issue("L3") ? metric("L3") : report.sheets?.length>1 && "末页无大面积留白"),
        ],
      ],
    ];
    if (status("L2")) rows.push(["单条长度",[status("L2").note]]);
    const groups=[["D1","D5","D6"],["D2","D7","D4"],["D3","D9"],["D8"],["L1","L3"],["L2"]];
    if(!rows.some(([,values])=>values.some(Boolean)))return;
    const measurements = add(host,"div","","measurements");
    measurements.setAttribute("role","group");
    measurements.setAttribute("aria-label","排版检测明细");
    const flagged = groups.map(ids=>ids.some(issue));
    const visible = [...rows.entries()].filter(([,row])=>row[1].some(Boolean));
    const count = visible.filter(([i])=>flagged[i]).length;
    add(measurements,"h4","排版检测明细 · "+visible.length+" 组"+(count?"，"+count+" 组待调整":""));
    for (const [i,[name, values]] of visible.sort(([a],[b])=>Number(flagged[b])-Number(flagged[a]))) {
      const detail = values.filter(Boolean);
      if (detail.length) {
        const row = add(measurements, "div", "", "visualVerdict");
        add(row, "strong", name);
        if(flagged[i])row.classList.add("flagged");
        const failed=groups[i].some(id=>status(id)?.state==="fail");
        add(row.firstChild,"small",failed?"需修正":flagged[i]?"可优化":groups[i].some(id=>status(id)?.state==="pass")?"正常":"仅供参考");
        add(row, "span", detail.join(" · "));
      }
    }
    return;
  }
  if (kind === "附加能力") {
    const absent = Object.entries(d.caps).filter(([name,max])=>max && !lines.some(l=>l.name===name));
    for (const l of lines) {
      const category = add(host, "h4", l.name, "bonusCategory");
      add(category, "span", l.earned + " / " + l.max);
      if (l.name === "开源贡献")
        for (const c of l.parts) {
          item(
            c.name,
            full(c, "采纳与影响")
              ? "你写明了社区采纳情况，外部协作有了具体的交付记录。"
              : part(c, "采纳与影响")?.earned
                ? "你列出的 PR 能追溯到具体提交。现有材料还不能确认合并状态。"
                : part(c, "技术贡献")?.max
                  ? "你的社区改动体现了在已有代码中定位和处理问题的经验。"
                  : "你的仓库有关注或维护记录。这给项目增加了社区层面的佐证，但不能据此推断实际用户规模。",
          );
        }
      else if (l.name === "科研论文")
        item(
          l.parts[0].name,
          "这项研究为你的工程经历补充了研究视角。简历所列状态为" +
            l.reason +
            "。",
        );
      else if (l.name === "竞赛荣誉")
        item(
          l.parts.map((p) => p.quote).join("、"),
          /成员|团队|队员/.test(l.parts[0].quote)
            ? "你有团队竞赛的获奖记录。奖项体现团队成绩，个人技术贡献还需要看具体分工。"
            : "这项荣誉为你的学习和实践经历提供了额外佐证。",
        );
      else if (l.name === "独立产品")
        item(
          l.quote,
          l.reason + "。",
        );
      else item("", l.quote);
    }
    if(absent.length) item("未计分项目",absent.map(([name,max])=>name+" 0 / "+max).join("　·　"));
    if(!d.caps.科研论文) item("","科研论文已在主维度评估，不重复加分。");
    return;
  }
  if (kind === "科研论文") {
    const paper = lines[0];
    quickTake(host,headline || (!paper ? "暂时没有可以判断研究贡献的论文记录" :
      full(paper,"实验设计") ? "研究结论有对照实验支撑，说服力不错" : "研究方向看得出来，实验依据还不够清楚"));
    if (reading) return item("",reading.assessment);
    if (!paper)
      return item(
        "没有识别到论文记录",
        voice(
          "你已有的项目也能体现探索能力，但当前没有足够材料判断你的研究产出。",
          "在你选择的方向上，论文是独立考察项。现有材料无法判断你的研究贡献和发表情况。",
          "你的研究产出缺少论文支撑。项目实现和实验结果不能直接证明论文发表或学术创新。",
        ),
      );
    return item(
      paper.name + " · " + paper.reason,
      full(paper, "实验设计")
        ? "你交代了实验对照和数据条件，研究结论有可供核对的基础。"
        : "你的研究经历已有记录，但对照实验和数据条件还不足以判断改进幅度。",
    );
  }
  if (kind === "岗位匹配") {
    directionPanel(host,0);
    return;
  }
  if (kind === "表达质量") {
    const names = {"STAR 叙事":"STAR 叙事","具体性":"表达具体性","职责与措辞":"职责与措辞","成果与归因":"成果归因","逻辑与专业表达":"逻辑与指代","精炼与可读性":"精炼程度"};
    const labels = {
      "STAR 叙事":["叙述完整","叙述不完整"],
      "具体性":["动作明确","表述笼统"],
      "职责与措辞":["措辞稳妥","范围待核实"],
      "成果与归因":["结果明确","依据不足"],
      "逻辑与专业表达":["逻辑清楚","指代待厘清"],
      "精炼与可读性":["简洁","略显冗长"]
    };
    const gaps = lines.filter(l=>l.earned<l.max).sort((a,b)=>b.max-b.earned-(a.max-a.earned));
    const focus = {
      "STAR 叙事":"有些任务缺少上下文，读者不易判断实际贡献",
      "具体性":"技术名词抢了风头，具体解决的问题反而不突出",
      "职责与措辞":"有些表述说得很满，个人分工却不够清楚",
      "成果与归因":"结果写出来了，哪些变化是你带来的还不清楚",
      "逻辑与专业表达":"句子主次不够分明，技术选择的理由容易被漏掉",
      "精炼与可读性":"一条里塞了太多信息，重点有点难找"
    };
    const gap = gaps[0];
    const task = gap?.quote?.match(/^([^，。；：:]{2,18})[：:]/)?.[1];
    const shared = gaps.find(l=>l.name==="成果与归因" && l.entry===gap.entry && l.quote===gap.quote);
    const specific = task && entries[gap.entry] && (shared || gap.name==="STAR 叙事")
      ? "「"+short(entries[gap.entry])+"」的"+task+"，"+(shared || gap).reason.replace(/^这段描述还没交代清楚/,"还没交代清楚")
      : "";
    quickTake(host, headline || specific || (!lines.length ? "可评估的经历太少，暂时看不出表达质量" :
      focus[gaps[0]?.name] || "做了什么、怎么做、结果如何，一眼就能看明白"));
    const grid=add(host,"dl","","writingGrid");
    for(const l of lines) {
      const row=add(grid,"div");
      const issue=l.earned<l.max;
      add(row,"dt",names[l.name]||l.name);
      add(row,"dd",labels[l.name]?.[Number(issue)] || (issue?"待完善":"清晰"),issue?"needsWork":"");
    }
    return;
  }
  const work = kind === "工作实践";
  const reviews = report.score.entryReviews?.filter(r=>r.work===work && entries[r.entry]) || [];
  if (!reviews.length) return quickTake(host,work
    ? "暂时没有可评估的实习或工作记录。"
    : "暂时没有可评估的项目记录。");
  quickTake(host,experienceTake(lines,reviews,work,headline));
  const platforms = {"S+":"头部企业","S":"头部企业","A":"知名企业","B":"中型企业","C":"小型企业","基础模型":"基础模型公司","研究机构":"研究机构"};
  for (const review of reviews) {
    const e=entries[review.entry];
    const box=add(host,"div","","readingPoint experienceReview");
    const header=add(box,"div","","reviewTitle");
    add(header,"strong",short(e));
    if(work && platforms[review.platform]) add(header,"span",platforms[review.platform]);
    const summary = reviews.length===1 && reading && !model(work?"M6":"M2",review.entry) ? reading.assessment : "";
    add(box,"p",summary || review.text);
  }
}
