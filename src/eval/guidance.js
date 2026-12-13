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
    const insight = {
      跨域融合型:
        "你能把后端服务与智能体开发联系起来。" +
        where +
        "中的实践，既涉及" +
        (covers("数据存储") ? "数据如何读写" : "服务如何实现业务功能") +
        "，也涉及" +
        (covers("工具调用")
          ? "智能体如何调用工具"
          : covers("上下文管理")
            ? "智能体如何利用上下文"
            : "如何安排任务步骤") +
        "。这两类经验在把智能体接入业务系统时可以相互补充。",
      研究探索型:
        where +
        "里最能体现你研究思路的，是你如何通过实验或复现检验技术判断。这让读者有机会看清你是怎样得出结论的。",
      独立创造型:
        "从独立实现到后续发布或维护，" +
        where +
        "让人看到你能持续推进一个项目。你对项目的参与覆盖了最初的开发和之后的实际使用环节。",
      产品驱动型:
        "在" +
        where +
        "中，你把用户反馈或使用行为与具体改动联系起来。读者能看出你选择优化方向时，考虑了功能在实际场景中的表现。",
      系统构建型:
        where +
        "体现了你在" +
        shown
          .filter((a) =>
            ["并发处理", "可靠性", "推理优化", "数据管道"].includes(a.name),
          )
          .map((a) => a.name)
          .join("、") +
        "方面的实践。这些经历让人看到你在实现功能时，也考虑了系统运行时的约束。",
      工程实战型:
        "在" +
        where +
        "中，你写到了具体实现以及交付环节。读者可以沿着这段经历，看到你的工作如何从一个开发任务走向实际运行。",
      技术深耕型:
        "从" +
        where +
        "可以看出你在不同任务中反复处理同类技术问题。这样的连续实践让你的专业方向更清晰。",
    };
    strength = insight[profile.label] || strength;
  }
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
  const focus = shown.find(a=>primary && supportsRole(a,primary)) || shown[0];
  const task = focus && short(entries[focus.entry]);
  const missing = required.slice(0,2).map(a=>a.name).join("、");
  const unclear = has("B1","partial") || has("B1","fail");
  const weakFit = field && report.score.groups[4].score != null && report.score.groups[4].score < 55;
  const proof = focus ? focus.name+"有实践依据" : hasProject ? "已有项目经历" : hasWork ? "已有工作经历" : "已列出相关经历";
  const concern = missing ? missing+"缺少应用实例"
    : mismatch ? field+"的对口工作经验仍不明确"
    : weakFit ? field+"的核心任务体现不足"
    : unclear ? "个人贡献还不清晰"
    : !evidence || (agent && !covers("效果评测")) ? "实际效果仍待验证" : "";
  const headline = !result ? report.score.incomplete ? "审阅尚未完成，暂不判断岗位匹配度" : "现有材料不足以判断岗位匹配度"
    : ev.blockers.length && !concern ? "投递前请先核对关键信息"
    : !entries.length ? "还需具体经历来判断岗位匹配度"
    : narrative?.headline && !/候选人|竞争力|排名|录用/.test(narrative.headline) ? narrative.headline
    : concern ? proof+"，"+concern
    : agent && backend ? "具备把智能体接入业务系统的后端工程经验"
    : focus ? (task ? "「"+task+"」体现了你的"+focus.name+"能力" : focus.name+"有实际任务支撑")
    : "从已有交付看你的工作方式";
  add(intro,"h2",headline);
  if (missing) perspective = "岗位明确要求的「"+missing+"」还缺少具体任务支撑。仅凭现有材料，难以判断你能否独立完成这部分工作。";
  else if (mismatch) perspective = "「"+jobs[0].title+"」体现了原岗位的交付经验，但没有写明你在工作中承担过哪些"+field+"任务。"+(hasProject?"目前招聘方主要得从项目中判断你与这个方向的匹配度。":"");
  const preferred = role || field;
  const targetTask = focus && role && supportsRole(focus,role) ? focus.name : "";
  const route = ev.target.stage==="首次实习" ? "从课程、实践或个人作品里选一个完整案例"
    : ev.target.stage==="转岗" ? "从原岗位挑一项能迁移到新方向的任务"
    : ev.target.stage==="社招" ? "选一个由你负责、已经交付的业务案例" : "选一段最贴近岗位的经历";
  const priority = ev.blockers.some(b=>!b.startsWith("岗位实践证据")&&!b.startsWith("全部经历")) ? "投递前先核对「"+ev.blockers[0]+"」，避免关键信息影响筛选。"
    : !result || !entries.length ? "先核对经历正文是否完整，再评估岗位匹配度。"
    : field && !ev.target.needs.length && !ev.abilities.some(a=>a.weight>0 && a.sources.includes(primary)) ? "补充一份"+field+"的职位描述，先对照核心职责筛选案例。当前只根据已有材料判断，未推断该岗位的专业门槛。"
    : missing ? "先核对「"+missing+"」是否做过。做过就写清任务和结果，尚未实践时可先投递更符合现有经验的岗位。"
    : ev.blockers.includes("全部经历缺少可识别的交付或验证") ? route+"，优先列出实际交付物、使用者或验收记录。若尚未交付，先找一位目标用户试用并记录反馈。"
    : mismatch || weakFit ? (role && role!==field ? "可同时考虑"+role+"岗位。" : "")+
        "主投"+field+"时，"+(hasProject ? "把对口项目放在前面，展示一个具体任务和验证结果。" : "优先完成一个能展示核心任务的作品，保留验收结果。")
    : (preferred ? "优先关注"+(targetTask ? "涉及"+targetTask+"的" : "")+preferred+"岗位。" : "先选定一个目标岗位，对照它的主要职责筛选材料。")+
        route+"，"+(unclear ? "区分团队成果和你独立负责的部分。" : "用实际结果说明你的决定带来了什么变化。");
  if (result) {
    const position = add(intro, "div", "", "standing");
    add(position, "strong", "预估" + result.position.replace(/^约/, ""));
    position.title = "根据评分模型估算，未使用真实投递排名";
  }
  const traits = [
    report.score.portrait?.label,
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

  const advice = add(intro,"div","","coverAdvice");
  add(advice,"strong",result ? "投递建议" : "下一步");
  add(advice,"span",report.score.strategy || priority);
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
function interview(host, ev) {
  const narrative = ev.narrative;
  if (narrative) {
    const box = add(host, "article", "", "interview");
    add(box, "h3", "第一印象");
    add(box, "p", narrative.impression);
    const list = add(host, "div", "", "questions");
    for (const item of narrative.interviews) {
      const card = add(list, "article");
      add(card, "h3", short(entries[item.entry]));
      add(card, "blockquote", item.quote);
      add(card, "p", item.why);
      const questions = add(card, "ol");
      for (const q of item.questions) add(questions, "li", q);
    }
    return;
  }
  const first = entries.find((e) => e.points.some((p) => p.trim()));
  if (!first) {
    add(host, "p", "补充一段具体经历后，就能根据原文准备面试追问。");
    return;
  }
  const box = add(host, "article", "", "interview");
  add(box, "h3", "模拟面试官视角");
  const timeline = add(box, "div", "", "reading");
  function column(label, title, body) {
    const col = add(timeline, "div");
    add(col, "small", label);
    add(col, "strong", title);
    add(col, "p", body);
  }

  // Keep the observation and the follow-up bound to the same resume bullet.
  const split = (p) => p.trim().match(/^([^：:。]{2,22})[：:]\s*(.+)$/);
  const excerpt = (p, length) =>
    p.length <= length ? p : p.slice(0, length) + "…";
  const points = first.points.filter((p) => p.trim());
  const opening = split(
    points.find((p) => /主导|负责|独立|牵头/.test(p)) || points[0],
  );
  const role = first.title
    .split(/[｜|]/)
    .slice(0, 2)
    .map((s) => s.trim())
    .join(" · ");
  const intro = (
    opening?.[2] ||
    points.find((p) => /主导|负责|独立|牵头/.test(p)) ||
    points[0]
  ).split(/[。；]|，(?=[^，。]*?(?:从|由)\s*\d)/)[0];
  const personal = /负责|主导|独立|牵头/.test(intro);
  column(
    "招聘负责人 · 第一印象",
    role,
    "「" +
      excerpt(intro, 64) +
      "」" +
      (personal
        ? "我能看出你负责的工作。接下来我想分清，哪些是团队已有的方案，哪些是你推动的改变。"
        : "我会先区分项目目标和你个人的工作。面试时，你会用哪一句话说清自己负责的部分？"),
  );

  const compare = /(?:从|由)\s*\d[^，。；]{0,24}(?:至|到|为)\s*\d/;
  const highlighted = strengths
    .map(({ n }) => n.quote)
    .filter((q) => q && q.length >= 6);
  const score = (p) =>
    (compare.test(p) ? 8 : 0) +
    (highlighted.some((q) => p.includes(q)) ? 4 : 0) +
    (/实测|压测|验证|复现|对照|回归|验收/.test(p) ? 2 : 0) +
    (/\d+(?:\.\d+)?\s*(?:%|ms|秒|分钟|MB)/i.test(p) ? 1 : 0);
  const point = points.slice().sort((a, b) => score(b) - score(a))[0];
  const topic = split(point);
  const body = topic?.[2] || point;
  const result =
    body.split(/[。；，]/).find((s) => compare.test(s)) ||
    highlighted.find((q) => body.includes(q)) ||
    body
      .split(/[。；]/)
      .find((s) => /实测|压测|验证|复现|对照|回归|验收/.test(s));
  const anchor =
    result ||
    body
      .split(/[。；]/)
      .filter(Boolean)
      .at(-1) ||
    body;
  const focus = compare.test(anchor)
    ? "这组前后对照让我看到了变化幅度。我更想知道，你怎么定位到影响这个结果的关键环节。"
    : result
      ? "这句话值得展开。讲清楚你观察到了什么、据此改了什么，才能判断这个结果能否复现。"
      : "我会从这里了解你的判断过程。说出当时的限制和一个被放弃的方案，比再列几个技术名词更有帮助。";
  const quote = intro.includes(anchor)
    ? ""
    : "「" + excerpt(anchor.trim(), 64) + "」";
  column("技术面试官 · 方案取舍", topic?.[1] || short(first), quote + focus);

  if (ev.target.tone === "幼师") {
    column(
      "从你的经历出发",
      topic?.[1] || short(first),
      "当时你先发现了什么问题？能用一个实际例子，讲讲你做了什么、后来又发生了什么变化吗？",
    );
    return;
  }
  if (ev.target.tone === "mean") {
    column(
      "压力追问 · 反例",
      topic?.[1] || short(first),
      compare.test(anchor)
        ? "如果改变请求量或测试样本，结论还成立吗？怎样排除其他改动的影响？如果只能撤回一个改动验证归因，你会选哪一个？"
        : "哪种输入最容易让这个方案失效？如果现有测试都能通过，你会怎样构造反例，证明它在真实场景下仍然可靠？",
    );
    return;
  }
  const probes = [
    [
      /P50|中位数/i,
      /报告生成|生成报告/,
      "报告为什么快了？",
      "从提交请求到首版报告可读，哪一步省的时间最多？换一批复杂度相近的任务，还能复现这个降幅吗？你怎么确认没有牺牲报告准确性？",
    ],
    [
      /P50|中位数/i,
      /耗时|延迟|生成时间/,
      "中位数之外的体验",
      "两次统计的任务复杂度和并发量怎么对齐？如果中位耗时下降，但最慢的那批请求没有改善，你会先查哪一段？",
    ],
    [
      /传输量|流量|带宽/,
      /缩略图|预览|图片/,
      "少传了数据，用户更早看到图了吗？",
      "如果占位图先出现，怎样界定首屏加载完成？在相同网络下，你会拿哪些时间点来判断缩略图方案是否真的改善了体验？",
    ],
    [
      /P9[059]|延迟|耗时/i,
      /延迟|耗时|响应时间/,
      "耗时是怎么量的？",
      "从哪一步开始计时，到哪一步结束？负载增加一倍后，哪个环节最可能先出现排队，你会用什么数据验证？",
    ],
    [
      /召回|检索|重排/,
      /召回|检索|重排/,
      "检索收益来自哪一步？",
      "能举一道原来答错、现在答对的题吗？固定测试集后，怎么区分检索策略和生成模型各自带来的变化？",
    ],
    [
      /重试|去重|幂等/,
      /重试|去重|幂等/,
      "超时后能安全重试吗？",
      "如果服务端已经处理成功，但响应丢了，再次提交会发生什么？你会怎么复现这个场景并验证最终状态？",
    ],
    [
      compare,
      /./,
      "这组变化能归因于你的改动吗？",
      "前后两次测量有哪些条件保持一致？如果只能撤回一项改动来做对照，你会选哪一项，预期看到什么变化？",
    ],
  ];
  const probe = probes.find(
    ([metric, context]) => metric.test(anchor) && context.test(point),
  );
  const others = entries
    .filter((e) => e !== first)
    .flatMap((e) => e.points.map((p) => ({ e, p })));
  const value = others.find(({ p }) =>
    /人天|节省|成本降低|定位时长降低/.test(p),
  );
  if (value) {
    const metric = value.p
      .split(/[。；，]/)
      .find((s) => /人天|节省|成本降低|定位时长降低/.test(s));
    const ask = /人天/.test(metric)
      ? "用什么工时基线估算？扣掉人工复核和失败重跑后，还能节省多少时间？"
      : /成本/.test(metric)
        ? "请求量和任务难度相同时，单次成本如何变化？如何确认质量没有下降？"
        : "问题严重程度和样本量如何对齐？从发现到定位，具体缩短了哪一步？";
    column(
      "业务负责人 · 结果归因",
      short(value.e),
      "「" + excerpt(metric, 52) + "」" + ask,
    );
    if (probe)
      timeline.children[1].querySelector("p").textContent = quote + probe[3];
    return;
  }
  column(
    "业务负责人 · 结果归因",
    probe?.[2] || "怎么验证你的判断？",
    probe?.[3] ||
      "请选一个这项工作中最容易出错的场景。改动前会发生什么？你亲自做了哪一步，又如何确认同样的问题不会再次出现？",
  );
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
  const topic = (p) => p?.match(/^([^：:。；，]{3,28})[：:]/)?.[1];
  const kind =
    { 实习与工作: "工作实践", 项目质量: "项目", 方向覆盖: "岗位匹配" }[
      d.label
    ] || d.label;
  const reading = ev.readings?.find((r) => r.kind === kind);
  add(root, "h3", d.label);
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
  if (reading) item(reading.headline, reading.assessment);
  if (kind === "教育背景") {
    const field = (name) =>
      lines.find((l) => l.name === name && l.earned)?.reason;
    const degree = field("学历"),
      major = field("专业相关性"),
      band = field("院校背景")?.split(" · ")[0],
      rank = field("学业表现");
    const evidence = [band, major, degree, rank].filter(Boolean);
    const role = ev.target.roles[0] || "目标岗位";
    const status = degree?.includes("在读") ? "在读阶段按当前学习进度计分，尚未按已获学位计算。" : "";
    const context = major
      ? major + "提供了专业基础。申请" + role + "时，还需结合相关项目、研究或实际职责判断方向匹配度。"
      : "教育经历能说明学习背景，具体岗位能力还要结合实践判断。";
    return item(evidence.join(" · "), status + context + " 学历按最高可识别阶段计算，短期计划不预设升学。");
  }
  if (kind === "视觉排版") {
    const issue = (id) =>
      status(id)?.state === "partial" || status(id)?.state === "fail";
    const metric = (id) => status(id)?.note.split("。")[0];
    const crowded = issue("D2") || issue("D7"),
      bold = issue("D3"),
      sparse = issue("L3");
    const problems = [
      issue("D1") && "正文字号偏小",
      crowded && "行距不够舒适",
      bold && "加粗较多",
      sparse && "末页留白较多",
      issue("L1") && "页面布局存在异常",
      issue("D9") && "标题样式不统一",
    ].filter(Boolean);
    const visual = model("M3");
    item(
      "",
      visual ||
        (problems.length
          ? voice(
              "你的版面中，" +
                problems.join("、") +
                "，部分信息读起来会有些费力。",
              "你的简历" + problems.join("、") + "，影响快速浏览时的阅读节奏。",
              "你的简历在扫读时有明显阻力。" +
                problems.join("、") +
                "，关键信息更难一眼抓住。",
            )
          : issue("M3")
            ? "你的页面仍有影响扫读的局部细节。"
            : "从当前能测量的项目看，你的版面没有明显的阅读障碍。"),
    );
    const rows = [
      [
        "字体与字号",
        [
          metric("D5")?.split("，")[0].replace("正文首选字体为 ",""),
          metric("D1") && metric("D1").replace("正文中位字号为 ","正文中位字号 ") + (issue("D1") ? "，偏小" : ""),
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
          metric("D3") && metric("D3").replace("加粗文字约占正文的 ","正文加粗占比约 ") + (bold ? "，多处强调分散了注意力" : ""),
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
          status("L3") && (sparse ? metric("L3") : report.sheets?.length>1 && "末页无大面积留白"),
        ],
      ],
    ];
    const groups=[["D1","D5","D6"],["D2","D7","D4"],["D3","D9"],["D8"],["L1","L3"]];
    if(!rows.some(([,values])=>values.some(Boolean)))return;
    const measurements = add(host,"div","","measurements");
    measurements.setAttribute("role","group");
    measurements.setAttribute("aria-label","排版检测明细");
    for (const [i,[name, values]] of rows.entries()) {
      const detail = values.filter(Boolean);
      if (detail.length) {
        const row = add(measurements, "div", "", "visualVerdict");
        add(row, "strong", name);
        if(groups[i].some(issue))row.classList.add("flagged");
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
    if (reading) return;
    const paper = lines[0];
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
    if (reading) return;
    const by = (name) => lines.find((l) => l.name === name)?.parts || [];
    const must = by("必备要求"),
      bonus = by("优先条件");
    const names = (xs) =>
      xs
        .slice(0, 3)
        .map((p) => p.name)
        .join("、");
    const applied = (p) =>
      ev.abilities.some((a) => a.name === p.name && a.level >= 0.75);
    const gaps = (xs) => xs.filter((p) => !applied(p));
    if (!must.length) {
      for (const roleName of ev.target.roles) {
        const hits = ev.abilities.filter(
          (a) =>
            supportsRole(a, roleName) &&
            a.level >= 0.75 &&
            entries[a.entry] &&
            !a.sources.includes("JD 加分"),
        );
        const examples = new Map();
        for (const a of hits) {
          const key = a.entry;
          if (!examples.has(key)) examples.set(key, []);
          examples.get(key).push(a);
        }
        const summary = [...examples]
          .slice(0, 3)
          .map(([index, group], i) => {
            const key = short(entries[index]);
            const task = topic(group[0].quote);
            const source =
              "「" +
              key +
              "」" +
              (task && group.every((a) => topic(a.quote) === task)
                ? "中的“" + task + "”"
                : "");
            return (
              "你在" +
              source +
              (i ? "里还展示了" : "里展示了") +
              group
                .map(
                  (a) =>
                    ({
                      服务开发: "业务功能实现",
                      数据存储: "数据读写",
                      可靠性: "运行稳定性",
                      可观测性: "系统监控与追踪",
                    })[a.name] || a.name,
                )
                .join("、") +
              "方面的经验。"
            );
          })
          .join("");
        if (summary) item(roleName, summary);
      }
    } else {
      const shown = must.filter(applied);
      if (shown.length)
        item("符合要求的实践", names(shown) + "有具体实践支撑。");
    }
    if (gaps(must).length)
      item(
        "必备条件",
        names(gaps(must)) + " 缺少明确的应用场景，尚不能确认你的实践水平。",
      );
    if (bonus.length)
      item(
        "优先条件",
        bonus.map((p) => p.name + "（" + p.reason + "）").join("、") +
          (gaps(must).length ? "。这部分不能替代必备条件。" : ""),
      );
    if (!host.children.length)
      item("", "现有经历还不足以判断你与目标方向的契合程度。");
    return;
  }
  if (kind === "表达质量") {
    for(const l of lines) {
      const source = l.quote && entries[l.entry];
      const snippet = source ? short(source)+" · 「"+l.quote.slice(0,44)+(l.quote.length>44?"…":"")+"」" : "";
      item(l.name, snippet ? snippet+"　"+l.reason : l.reason);
    }
    return;
  }
  const work = kind === "工作实践";
  if (!lines.some((l) => l.entry != null))
    return item(
      "",
      work
        ? "没有识别到实习或工作记录，暂时无法判断你在真实业务中的职责与交付范围。"
        : "目前还没有足够的项目材料来判断你的独立实践水平。",
    );
  const jobs = lines.map(l => l.work).filter(Boolean);
  const offTarget = work && jobs.length && jobs.every(j => !j.relevant);
  if (offTarget) {
    const known = jobs.find(j => ["S+","S","A"].includes(j.platform));
    item("经历与方向的匹配度", (known ? known.title + "的平台背景有辨识度。" : "") +
      "当前经历能说明原岗位的工作内容，但缺少直接承担" + (ev.target.roles[0] || "目标岗位") + "核心任务的证据。这限制了该项得分。");
  }
  if (!reading && !offTarget) {
    const scope = work ? "工作经历" : "项目";
    const strong = d.score >= 80;
    item(
      "",
      work && d.score >= 115
        ? voice(
            "你已经在不同任务里证明了自己，能把技术方案落到真实业务中。",
            "多段相关经历体现了持续交付能力。你能在不同业务场景中承担具体职责，并验证工作成效。",
            "你的优势在于多次交付。即使只看与目标岗位直接相关的工作，也能看到你在复杂任务中的个人贡献。",
          )
        : strong
          ? voice(
              "你的" +
                scope +
                "中有值得肯定的实践细节。" +
                "你能把具体问题和自己的工作联系起来。",
              work
                  ? "你的工作经历能体现具体职责和业务交付，两者之间的联系比较清楚。"
                  : "你的项目已经展现了从问题到实现的完整过程，技术选择有实际场景支撑。",
              "你的" +
                    scope +
                    "有实质内容。我更看重其中可以独立核对的个人决策和验证结果。",
            )
          : voice(
              "你的" +
                scope +
                "已经提供了一些线索，现有内容还不足以看清完整的解决过程。",
              "从你的" +
                scope +
                "中能看到部分实践，独立判断和交付范围仍不够清楚。",
              "你的" + scope + "还没有充分证明独立处理复杂问题的能力。",
            ),
    );
  }
  for (const l of lines.filter((l) => l.entry != null)) {
    const e = entries[l.entry];
    const detail = model(work ? "M6" : "M2", l.entry);
    const result = e.points
      .map((p) => ({
        title: topic(p),
        sentence: p
          .split(/[。；]/)
          .filter(Boolean)
          .at(-1)
          ?.trim(),
      }))
      .find(
        ({ sentence: s }) =>
          s &&
          s.length <= 68 &&
          !/计划|目标|预计|尚未|示例|预期/.test(s) &&
          /\d/.test(s) &&
          /P(?:50|90|95|99)|降至|提高至|提升至|团队.{0,6}使用|缩短至/.test(s),
      );
    const name = l.name;
    if (work && l.work) {
      const position = (e.heading || "")
        .split(/[|｜]/)
        .slice(1)
        .reverse()
        .map((s) => s.trim())
        .find(
          (s) =>
            s.length <= 24 && /开发|算法|工程师|实习生|研发|intern/i.test(s),
        );
      const context = [
        name,
        position && !name.includes(position)
          ? position
          : l.work.type === "工作"
            ? ""
            : l.work.type,
      ]
        .filter(Boolean)
        .join(" · ");
      const judgment =
        l.work.summary +
        (detail ||
          (l.work.live && l.work.measured
            ? "你写明了交付过程和可核对的结果。"
            : l.work.owned
              ? "你在这段工作中承担的职责比较明确。"
              : ""));
      item(context, judgment);
      continue;
    }
    if (detail) {
      item(name, detail);
      continue;
    }
    if (result) {
      const s = result.sentence;
      item(
        name + (result.title ? " · " + result.title : ""),
        "「" +
          s +
          "」" +
          (/P(?:50|90|95|99)/.test(s)
            ? /连接|每秒|负载/.test(s)
              ? "把性能数据和测试负载联系了起来。这个结果有明确的适用条件，不能据此推断持续高负载下的稳定性。"
              : "提供了分位数指标，单凭这项数据还不能判断整体吞吐能力。"
            : /团队/.test(s)
              ? "体现了实际使用范围，说明成果已进入团队工作流程。"
              : "呈现了变化幅度。指标本身还不能区分你的改动与其他因素分别贡献了多少。"),
      );
    } else {
      const task = e.points.map(topic).find(Boolean);
      item(
        name + (task ? " · " + task : ""),
        work
          ? full(l, "个人贡献")
            ? "你承担的职责比较明确，读者能够区分个人动作与团队任务。"
            : "你参与的任务有明确对象，个人负责的决策范围仍不够清晰。"
          : (full(l, "架构取舍")
              ? "你的技术选择有具体约束支撑。"
              : "实现思路比选型依据更清楚。") +
              (part(l, "测试验证")?.reason === "有实际验证场景"
                ? "测试场景使项目效果更容易核对。"
                : "实际使用效果还缺少可核对的验证过程。"),
      );
    }
  }
}
