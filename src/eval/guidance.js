// Keep original wording and punctuation intact. Never parse resume or model text as HTML.
function emphasizePhrase(p, key) {
  const text = p.textContent;
  if (!key || !text.includes(key)) return;
  const offset = text.indexOf(key);
  const strong = document.createElement("span");
  strong.className = "keyPhrase";
  strong.textContent = key;
  p.replaceChildren(text.slice(0, offset), strong, text.slice(offset + key.length));
}
function emphasizeReport(root) {
  for (const p of root.querySelectorAll("p, .questions li")) {
    const text = p.textContent;
    if (p.closest(".brief") && p.dataset.summary === "ai") continue;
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
    emphasizePhrase(p, key);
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
  if (report.score.specialtySummary) strength = profile?.label==="开源派" ? "你的开源贡献集中在具体的模块实现与验证上。"+report.score.specialtySummary : report.score.specialtySummary;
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
  const missing = [...required].sort((a,b)=>Number(!!a.language)-Number(!!b.language)).slice(0,2).map(a=>a.name).join("、");
  const title = add(intro,"h2");
  if (result && profile) {
    title.append("你是一个" + result.level + "的");
    const tail = add(title,"span","","candidateType");
    add(tail,"span","「"+profile.label+"」","portraitLabel");
    tail.append("候选人");
  } else {
    title.textContent = report.score.incomplete ? "审阅尚未完成，暂不判断岗位匹配度" : "还需更多经历来判断岗位匹配度";
  }
  const priorityNote = report.notes?.find(n=>n.type==="建议" && n.title && n.body &&
    ["技术合理性","成果说服力"].includes(n.dimension));
  if (missing && !required.every(a=>a.language)) perspective = "岗位要求的「"+missing+"」暂未找到对应实践。投递前核对一下，是否有相关经历还没写出来。";
  else if (missing && priorityNote && report.score.directions?.[0]?.available && report.score.groups[4].score >= 75) {
    const entry = entries[priorityNote.entry];
    perspective = (entry ? "「"+short(entry)+"」" : "") + priorityNote.title.replace(/[。！？]$/,"") + "。"+priorityNote.body;
  }
  else if (missing) perspective = jobs.some(j=>j.relevant)
    ? "岗位要求「"+missing+"」。如果实际用过，在对应任务里注明即可。使用其他语言完成的工作也能说明工程能力。"
    : "岗位要求「"+missing+"」。可在相关项目中注明实际使用的语言和承担的任务。";
  else if (mismatch) perspective = "「"+jobs[0].title+"」体现了原岗位的交付经验，但没有写明你在工作中承担过哪些"+field+"任务。"+(hasProject?"目前招聘方主要得从项目中判断你与这个方向的匹配度。":"");
  if (result && !profile) add(intro,"strong",result.level,"standing");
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
    const summary = (text, key) => {
      const p = add(intro, "p", text);
      if (!narrative) return;
      // Never let general keyword scoring override a cover assessment.
      p.dataset.summary = "ai";
      emphasizePhrase(p, key);
    };
    const jobs=report.score.groups?.[0]?.lines?.filter(l=>l.work?.relevant && l.work.depth>0) || [];
    const breadth=jobs.length>=2 ? jobs.map(l=>l.name).join("、")+"的"+jobs.length+"段经历都有具体实现与验证记录。" : "";
    summary((narrative && breadth && !narrative.strength.includes("段") ? breadth : "")+(narrative?.strength || strength), narrative?.strengthKey);
    const dense = entries.filter(e=>e.pointRows?.some(n=>n>=4));
    const globalIssue=dense.length>=2 && !ev.blockers?.length && !report.notes?.some(n=>n.severity==="优先") &&
      report.score.groups?.some(g=>g.label==="表达质量" && g.lines.some(l=>l.name==="精炼与可读性" && l.earned<l.max));
    if(globalIssue && !/错误|失真|矛盾|冲突|不一致|泄漏|夸大|冒领/.test(narrative?.improvement||""))
      add(intro,"p","先精简「"+dense.slice(0,2).map(short).join("」和「")+"」里超过三行的描述。把个人负责的改动和结果放在前面，保留关键测试条件，把方案比较留到面试再讲。");
    else if (entries.length && (narrative || perspective))
      summary(narrative?.improvement || perspective, narrative?.improvementKey);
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
function roleReading(host, r) {
  const plan = report.score?.career;
  const roles = r.target.roles;
  const layout = document.createElement("div");
  layout.className = "jobGuide";
  const groups = add(layout, "div", "", "roleReading");
  if (plan) {
    const block = add(host,"section","","careerPlan");
    const context = [plan.asOf,plan.label];
    if(plan.campus) context.push(plan.graduation
      ? (plan.estimated ? "预计 "+plan.graduation.slice(0,4)+" 届" : plan.graduation+" 毕业") + " · "+(Number(plan.graduation.slice(0,4))-1)+" 年秋招"
      : "毕业月份未知，需核对招聘批次");
    if(plan.limited) context.push("近期仅准备投递和面试");
    add(block,"div",context.join(" · "),"careerMeta");
    add(block,"h3",plan.title);
    add(block,"p",plan.route);
    if(plan.room || (plan.depth && plan.campus)) add(block,"p",plan.decision);
    if(plan.depth && report.score.strategy && (plan.room || !plan.campus)) add(block,"p",report.score.strategy);
    const leads = (report.score.directions||[]).filter(d=>roles.includes(d.name)).map(d=>{
      const best=r.abilities.filter(a=>a.level>=.75 && entries[a.entry] && supportsRole(a,d.name))
        .sort((a,b)=>b.rank-a.rank)[0];
      return best && {name:d.name,entry:best.entry,skill:best.name};
    }).filter(Boolean);
    const advice=r.advice;
    if(advice && entries[advice.ref.entry]?.points[advice.ref.point]?.includes(advice.ref.quote)){
      add(block,"h3","面试前，先准备「"+short(entries[advice.ref.entry])+"」");
      add(block,"p",advice.action);
      add(block,"p","可以暂缓 · "+advice.defer);
      add(block,"p","试着回答 · "+advice.question);
    }
    const separate = leads.length>1 && new Set(leads.map(x=>x.entry)).size>1;
    if(separate) add(block,"p","可以准备两版简历，保留相同的事实和数据。"+leads.slice(0,2).map(x=>x.name+"版先写「"+short(entries[x.entry])+"」的"+x.skill).join("，")+"。");
    const timeline = add(layout,"aside","","jobTimeline");
    add(timeline,"h3","接下来怎么准备");
    const list = add(timeline,"ol");
    plan.steps.forEach((text,i)=>{
      const row=add(list,"li");
      add(row,"b",["今天","接下来几周","未来几个月"][i]);
      add(row,"p",text);
    });
    if(plan.campus) add(timeline,"small","招聘批次和截止时间以企业公告为准。");
  }
  host.append(layout);
  let collapsed = [];
  window.addEventListener("beforeprint", () => {
    collapsed = [...host.querySelectorAll(".roleReading details:not([open]), .jobMatrix:not([open])")];
    collapsed.forEach(item => item.open = true);
  });
  window.addEventListener("afterprint", () => collapsed.forEach(item => item.open = false));
  if (!roles.length && !r.abilities.length) {
    add(
      host,
      "p",
      "本次为通用评测。选择求职方向或添加岗位要求后，可查看已有经历与目标岗位之间的差距。",
    );
    return;
  }
  if(r.candidates?.length){
    const hints=add(host,"section","","careerPlan");
    add(hints,"h3","值得核对的经历");
    add(hints,"div","以下关联尚未确认，不额外计分。若确实承担了相关任务，可补充自己的具体做法。","careerMeta");
    for(const item of r.candidates.slice(0,3)){
      const line=add(hints,"p");
      add(line,"strong",item.name+" · ");
      line.append(item.quote);
    }
  }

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
    资源与通信: "显存或通信瓶颈、测量负载和优化代价",
    模型系统: "推理路径、调度策略和固定硬件下的吞吐与尾延迟",
    交互体验: "用户操作路径、边界状态和交互测试结果",
    界面开发: "页面状态、组件边界和用户可见的变化",
    测试设计: "缺陷触发条件、测试数据和关键断言",
    缺陷定位: "复现步骤、根因及回归结果",
    工程质量: "失败样例、检查机制和回归范围",
    特征工程: "特征来源、时间切分和防止数据泄漏的方法",
    召回排序: "候选集、排序基线和离线或线上指标",
    模型训练: "训练数据、策略选择和独立评测结果",
    实验设计: "对照组、消融变量和结果边界",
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
    const fold = add(host, "details", "", "jobMatrix");
    add(fold,"summary",label);
    fold.open = headers[0] === "岗位要求";
    const area = add(fold, "div", "", "comparison");
    const table = add(area, "table");
    table.setAttribute("aria-label", label);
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
    const el = add(groups, "details");
    el.open = directions.length <= 2 || role === roles[0] || items === jd;
    const heading = add(el, "summary");
    if(items !== jd) add(heading, "small", role === roles[0] ? "主方向" : "备选方向");
    add(heading, "strong", role);
    const match = report.score.directions?.find(d => d.name === role);
    if(items !== jd && match?.scores[0] != null)
      add(heading, "span", (match.byJD ? "岗位要求匹配 " : "方向分 ") + match.scores[0] + " 分");
    const focus = report.score.projectFocus?.find(f=>f.name===role);
    if (focus) {
      add(el,"h4","篇幅有限时优先保留");
      const picks = focus.picked.map(({entry,skills},i)=>
        (i ? "用" : "重点写") + "「" + short(entries[entry]) + "」" +
        (i ? "补充" : "中的") + skills.slice(0,2).join("、"));
      add(el,"p",picks.join("，") + "。其他项目中重复的功能介绍可以精简。");
    }
    add(el, "h4", items === jd ? "已有依据" : "简历里先讲什么");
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
          (roles.length>1 ? "投"+role+"时，把「" : "先讲「") +
            short(entries[idx]) +
            "」的" +
            selected.name +
            (roles.length>1 ? "放在前面，讲清" : "，讲清") +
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
    const applied = items.filter(a => a.level === .75 && a.weight > 0);
    if (!gaps.length && !evidence && !applied.length) continue;
    add(el, "h4", gaps.length ? "还差在哪里" : "还可以补什么", "roleGap");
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
    if (!gaps.length) {
      const a =
        applied.find((x) => Object.hasOwn(prompts, x.name)) || applied[0];
      const scene = entries[a.entry]
        ? "在「" + short(entries[a.entry]) + "」里，"
        : "";
      const topic = a.quote?.match(/^([^：:。]{2,22})[：:]/)?.[1];
      const result = a.name === "服务开发" ? "一次异常请求下接口实际返回了什么"
        : a.name === "数据存储" ? "如何检查更新后的数据是否正确"
        : a.name === "可靠性" ? "故障重放后系统是否恢复到预期状态"
        : "用什么实际结果判断这项改动有效";
      add(el,"p",scene+"「"+(topic || a.name)+"」已写出做法。如有验证记录，可用一句话说明"+result+"。");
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

function experienceTake(lines, reviews, work) {
  const lead = lines.find(l => l.entry != null);
  const job = lead?.work;
  if (work && reviews.length>1) return report.score.overview?.work || "多段工作经历的职责与成果详见下方";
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

  if (!lead) return work ? "这段经历还看不出具体交付" : "项目介绍还看不出实现深度";
  if (work) {
    if (job?.owned && job.measured) return "这段经历挺扎实，你做的改动有实实在在的效果";
    if (job?.owned) return "你负责哪一块很清楚，实际效果还不够突出";
    return "能看出团队做了什么，个人贡献还不够突出";
  }
  if (reviews.every(r=>r.text.includes("重合较多"))) return "题材和功能都很常见，个人设计还没显出差异";
  return report.score.overview?.project || "项目的实现和验证情况详见下方";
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
    if (!main?.available) quickTake(host,"主方向缺少明确的岗位要求，暂时难判断匹配度");
    else if (!measured.length) quickTake(host,"现有材料还不足以判断岗位匹配度");
    else {
      const comparable = distinct && measured.every(r=>!r.byJD);
      const matched = comparable ? best : main;
      const subject = matched.byJD ? "该职位" : matched.name;
      const coverage = !matched.strengths.length ? "暂未看到直接相关的实践"
        : !matched.missing.length ? "的核心能力都有实践支撑"
        : matched.strengths.length > matched.missing.length ? "的多数核心能力有实践支撑"
        : "有部分相关实践，覆盖还不全面";
      const jdGap = !main.byJD && main.jdMatch && main.jdMatch.matched < main.jdMatch.required;
      quickTake(host,subject+coverage+(jdGap ? "，主投职位仍有必备项待确认" : comparable && matched.strengths.length ? "，在所选方向中最匹配" : ""));
    }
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
    if(current || score===r.scores[0]){
      const evidence = [];
      if(r.verified.length) evidence.push(r.verified.join("、")+"有结果验证");
      if(r.applied.length) evidence.push(r.applied.join("、")+"有实际应用");
      if(r.missing.length) evidence.push("尚未看到"+r.missing.join("、")+"的应用实例");
      add(line,"p",evidence.join("。")+"。");
      if (r.specialties?.length) add(line,"p","专项实践（不额外加分） · "+r.specialties.join("、"));
    }
  }
  const main = rows[0];
  if(current && main?.requirements.length){
    const jd = add(host,"div","","jdCheck");
    const match = main.jdMatch;
    add(jd,"strong",match ? "职位匹配度 · "+main.name : "职位加分项");
    if (match && !main.byJD) add(jd,"div","方向分反映通用能力，以下单独核对职位要求。","jdCaption");
    add(jd,"small",match
      ? "必备项中 "+match.matched+" / "+match.required+" 项有实践依据"
      : "未识别到必备项，仅核对优先条件");
    for(const q of [...main.requirements].sort((a,b)=>Number(a.optional)-Number(b.optional))){
      const row=add(jd,"div");
      add(row,"span",q.name+(q.optional?"（优先）":"（必备）"));
      const state=q.applied?"有实践":q.evidence==="仅技能栏"?"仅技能栏":q.evidence==="正文提及"?"仅提及":"待确认";
      add(row,"span",state,q.applied?"met":q.optional?"optional":"");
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
    if (text && displayed.has(text) && !["工作实践", "附加能力", "视觉排版"].includes(kind))
      return;
    if (text) displayed.add(text);
    const box = add(host, "div", "", "readingPoint");
    if (title) add(box, "strong", title);
    if (text) add(box, "p", text);
  }
  if (kind === "教育背景") {
    const field = (name) =>
      lines.find((l) => l.name === name && l.earned)?.reason;
    const degree = field("学历")?.startsWith("学历待确认") ? "" : field("学历"),
      subject = d.lines.find(l=>l.name==="专业相关性"),
      major = subject?.majorLabel,
      band = d.lines.find(l=>l.name==="院校背景" && l.reason.endsWith(" · 参考档位"))?.reason.split(" · ")[0];
    const honors=(report.score.extra?.lines || []).filter(m=>["school","grade","scholarship"].includes(m.symbol));
    const rank=honors.find(m=>m.symbol==="grade")?.reason;
    const evidence = [band, major, degree, rank].filter(Boolean);
    quickTake(host,subject?.summary || "教育信息有限，暂时看不出专业匹配度");
    const profile = add(host,"div","","educationFacts");
    if(!degree && d.lines.some(l=>l.name==="学历")) add(host,"p","学历待确认，暂按基础分计算。");
    add(host,"p","教育维度最高 "+d.ceiling+" 分，折算后计入基础分 "+d.earned+" / "+d.weight+"。成绩和奖学金单独核算。");
    const labels = new Set([...honors.map(m => m.name), ...evidence]);
    for (const label of labels) add(profile,"span",label);
    return;
  }
  if (kind === "视觉排版") {
    host.classList.add("layoutReview");
    const review = report.score.visualReview;
    if (review?.lines.some(line => line.parts)) {
      const measured = review.lines.flatMap(line => line.parts || []).filter(p => p.earned != null);
      const issues = measured.filter(p => p.earned < p.max)
        .sort((a,b) => (b.max-b.earned)-(a.max-a.earned));
      const advice = {
        size:"正文偏小，建议稍微放大字号，再检查分页。",
        leading:"多行正文读起来有些挤，建议适当增加行距。",
        bold:"加粗内容较多，建议只突出关键动作和结果。",
        length:"长段落较多，建议把结论提前，拆开较长的要点。",
        density:"文字较密，建议精简重复说明，留出段落间隔。",
        margin:"正文太靠近纸张边缘，建议加宽页边距。",
        contrast:"正文与背景颜色接近，建议加深文字或调浅底色。",
        secondary:"日期不够清晰，建议提高文字与背景的对比度。",
        gray:"建议加大文字与底色的明暗差，让黑白打印更清晰。",
        cluster:"连续几条内容较长，建议把每条的结果放在开头。",
        gap:"标题离上段更近，建议缩小它与下文的间隔。",
        indent:"列表换行后没有对齐，建议统一续行缩进。",
      };
      const explain=p=>{
        const page=p.note.match(/^第 [\d、]+ 页 · /)?.[0]||"";
        const text=p.note.replace(/ \d+ 页有问题，共核验 \d+ 页。$/,"");
        return advice[p.id] && (!page || /抽样|最窄侧边距|文字框|灰度|续行与首行|标题与下文|连续三条/.test(text))
          ? page+advice[p.id] : text;
      };
      const first=issues[0];
      quickTake(host, first ? explain(first) : d.score==null ? "排版信息不足，建议对照原稿检查" :
        "已检查的排版项目没有明显问题");
      const box=add(host,"div","","measurements");
      box.setAttribute("role","group");
      box.setAttribute("aria-label","排版检测明细");
      const row=(parent,name,text,flag)=>{
        const el=add(parent,"div","","visualVerdict");
        if(flag)el.classList.add("flagged");
        add(el,"strong",name);
        add(el,"span",text);
      };
      const shown=new Set([first && explain(first)]);
      for(const p of issues.slice(1)){
        const text=explain(p);
        if(shown.has(text)||first?.id==="length"&&p.id==="cluster")continue;
        shown.add(text);
        row(box,p.name,text,true);
      }
      const normal=measured.filter(p=>p.earned===p.max && p.level==="通过");
      const more=review.lines.flatMap(l=>{
        const names=l.parts.filter(p=>normal.includes(p)).map(p=>p.name);
        return names.length?[[l.name,names.join("、")]]:[];
      });
      if(more.length){
        const details=add(box,"details","","visualRules");
        add(details,"summary","查看其他已通过的检查");
        for(const [group,names] of more)row(details,group,names,false);
      }
      return;
    }
    const issue = (id) =>
      status(id)?.state === "partial" || status(id)?.state === "fail";
    const metric = (id) => status(id)?.note.split("。")[0];
    const typography = ["D1","D2","D4","D5","D6","D7","D8"].some(issue);
    const structure = ["D3","D9"].some(issue);
    const scan = d.lines.find(l=>l.name==="扫读负担");
    const flow = (scan && scan.earned < scan.max) || ["L1","L2","L3"].some(issue);
    const comfortable = ["D1","D2"].every(id=>status(id)?.state==="pass");
    quickTake(host, [typography,structure,flow].filter(Boolean).length>=2
      ? "版面有几处影响阅读的细节，扫读时容易分散注意力"
      : typography ? "正文的字体或间距还有调整空间"
      : structure ? "正文基本易读，整页的视觉层次还不够分明"
      : scan && scan.earned < scan.max ? scan.reason?.split("。").slice(1).join("。") || "可适当调整正文密度"
      : flow ? "局部排版影响了整页的阅读连贯性"
      : comfortable ? voice("字号和行距都挺合适，读起来很舒服","字号和行距都很合适，正文读起来很顺","字号、行距都合适，排版没拖后腿")
      : "排版信息有限，暂时看不出整体阅读效果");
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
    if (scan || status("L2")) rows.push(["扫读密度",[scan?.reason || status("L2").note]]);
    const groups=[["D1","D5","D6"],["D2","D7","D4"],["D3","D9"],["D8"],["L1","L3"],["L2"]];
    for (const c of ev.checks.filter(c=>c.id==="M3" && ["partial","fail"].includes(c.state)))
      item("第 "+(c.page||1)+" 页 · 截图建议",c.note);
    if(!rows.some(([,values])=>values.some(Boolean)))return;
    const measurements = add(host,"div","","measurements");
    measurements.setAttribute("role","group");
    measurements.setAttribute("aria-label","排版检测明细");
    const flagged = groups.map(ids=>ids.some(issue) || (ids.includes("L2") && scan && scan.earned < scan.max));
    const visible = [...rows.entries()].filter(([,row])=>row[1].some(Boolean));
    const count = visible.filter(([i])=>flagged[i]).length;
    const passed = i => groups[i].some(id=>status(id)?.state==="pass");
    const allPassed = !count && visible.every(([i])=>passed(i));
    const heading = add(measurements,"h4","排版检测明细");
    add(heading,"small",visible.length+" 组"+(count?"，"+count+" 组待调整":allPassed?"均正常":""));
    for (const [i,[name, values]] of visible.sort(([a],[b])=>Number(flagged[b])-Number(flagged[a]))) {
      const detail = values.filter(Boolean);
      if (detail.length) {
        const row = add(measurements, "div", "", "visualVerdict");
        add(row, "strong", name);
        if(flagged[i])row.classList.add("flagged");
        const failed=groups[i].some(id=>status(id)?.state==="fail");
        if (!allPassed) add(row.firstChild,"small",failed?"需修正":flagged[i]?"可优化":passed(i)?"正常":"仅供参考");
        add(row, "span", detail.join(" · "));
      }
    }
    return;
  }
  if(kind==="附加能力") {
    for(const l of lines){
      const category=add(host,"h4",l.name,"bonusCategory earnedCategory");
      category.dataset.bonus=l.symbol;
      category.dataset.tier=l.name;
      add(category,"span",honorPoints(l));
      if(l.symbol==="code" && l.occurrences?.length) l.occurrences.forEach(reason=>item("",reason));
      else item("",l.reason);
    }
    return;
  }
  if (kind === "科研论文") {
    const paper = lines[0];
    quickTake(host,report.score.overview?.research || "研究贡献需要结合论文内容判断");
    if (reading) return item("",reading.assessment);
    if (!paper) return;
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
    const star = lines.find(l=>l.name==="STAR 叙事");
    quickTake(host,star?.summary || "可评估的经历太少，暂时看不出整体叙述是否完整");
    const grid=add(host,"dl","","writingGrid");
    for(const l of lines) {
      const row=add(grid,"div");
      const issue=l.earned<l.max;
      add(row,"dt",names[l.name]||l.name);
      const state = l===star && issue && l.overallStar ? "基本完整" : labels[l.name]?.[Number(issue)];
      add(row,"dd",state || (issue?"待完善":"清晰"),issue?"needsWork":"");
    }
    return;
  }
  const work = kind === "工作实践";
  const reviews = report.score.entryReviews?.filter(r=>r.work===work && entries[r.entry]) || [];
  if (!reviews.length) return quickTake(host,work
    ? "暂时没有可评估的实习或工作记录。"
    : "暂时没有可评估的项目记录。");
  quickTake(host,experienceTake(lines,reviews,work));
  const platforms = {"S+":"头部企业","S":"头部企业","A":"知名企业","B":"中型企业","C":"小型企业","基础模型":"基础模型公司","研究机构":"研究机构"};
  for (const review of reviews) {
    const e=entries[review.entry];
    const box=add(host,"div","","readingPoint experienceReview");
    const header=add(box,"div","","reviewTitle");
    add(header,"strong",short(e));
    box.dataset.entry = review.entry;
    const medals=(report.score.extra?.lines||[]).filter(l=>(l.entry===review.entry || l.sourceEntries?.includes(review.entry)) && !(review.workAward && l.symbol==="work"));
    if(review.workAward) add(header,"span",review.workAward.label,"goldTag").title=review.workAward.reason;
    for(const m of medals) add(header,"span",m.name,"goldTag");
    if(work&&!review.workAward&&!medals.length&&platforms[review.platform]) add(header,"span",platforms[review.platform]);
    const summary = reviews.length===1 && reading && !model(work?"M6":"M2",review.entry) &&
      !/缺少验证|验证不足|缺少指标|未给出指标|缺少对照/.test(reading.assessment) ? reading.assessment : "";
    add(box,"p",summary || review.text);
    const line=lines.find(l=>l.entry===review.entry);
    const proof=line?.parts?.find(p=>p.name===(work?"交付与验证":"工程价值"));
    if(proof && proof.earned<proof.max) add(box,"small",proof.reason+"。");
  }
}
