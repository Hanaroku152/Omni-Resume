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
      other.used &&
      other.sources.includes(role) &&
      rolesFor(other).length === 1,
  );
}
// Only the public example opts in. Never turn a user's extracted text into a URL.
const exampleProject = report.run?.example ? report.run.exampleProject : null;
function linkExampleProject(parent, text) {
  const repository = exampleProject?.repository;
  if (!repository || !/^[\w-]+\/[\w.-]+$/.test(repository)) return;
  const a = add(parent, "a", text);
  a.href = "https://github.com/" + repository;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.setAttribute("aria-label", "在 GitHub 查看 " + repository.split("/")[1]);
  return a;
}
function renderCover(intro, meta, ev) {
  const score = report.score;
  const narrative = ev.narrative;
  const primary = ev.target.roles[0];
  const shown = ev.abilities.filter(a=>a.used && entries[a.entry] && !a.language);
  const related = shown.filter(a=>primary && supportsRole(a,primary));
  const has = (id,state)=>ev.checks.some(c=>c.id===id && c.state===state);
  const result = score.standing;
  const profile = score.portrait;
  const title = add(intro,"h2");
  if (result && profile) {
    title.append("你是一个" + result.level + "的");
    const tail = add(title,"span","","candidateType");
    add(tail,"span","「"+(narrative?.portrait || profile.label)+"」","portraitLabel");
    tail.append("候选人");
  } else {
    title.textContent = score.incomplete ? "审阅尚未完成，暂不判断岗位匹配度" : "还需更多经历来判断岗位匹配度";
    if (result) add(intro,"strong",result.level,"standing");
  }

  const evidence = (related.length ? related : shown)
    .filter(a=>a.sources.some(s=>!s.startsWith("JD ")))
    .sort((a,b)=>b.level-a.level || Number(b.scoped)-Number(a.scoped) || a.name.localeCompare(b.name,"zh"));
  const traits = narrative?.traits?.length ? narrative.traits :
    [...new Set(evidence.map(a=>a.name))].slice(0,3);
  if (traits.length) {
    const list = add(intro, "div", "", "profileTraits");
    for (const tag of traits) add(list, "span", tag);
  }

  // The model's two judgments are independent. Local evidence fills only
  // missing fields, with priority independent of printed annotation order.
  function localStrength() {
    if(!entries.length) return "还没识别到完整的经历正文，暂时无法判断你的岗位优势。";
    const sources=(profile?.entries||[]).filter(i=>entries[i]);
    const lead=sources.find(i=>related.some(a=>a.entry===i)) ?? related[0]?.entry ?? sources[0];
    const review=score.entryReviews?.find(r=>r.entry===lead);
    if(profile?.label==="竞赛派") return "竞赛成绩是这份简历的亮点。比赛中如何分析问题、选择方案和验证结果，值得在面试时展开。";
    if(profile?.label==="学院派" && !related.length) return "教育背景是这份简历里比较突出的部分。课程和研究中亲手解决过的问题，能进一步说明岗位能力。";
    const mark=strengths.find(({n})=>n.entry===lead && n.rule==="decision")?.n;
    if(mark && entries[lead] && !/投递|建议|补充/.test(mark.body))return "「"+short(entries[lead])+"」中，"+mark.body;
    if (review?.text && entries[lead] && !/核对原始记录|不成立|冲突|不能证明|难以|不足|未写|不清|缺少/.test(review.text)) return "在「"+short(entries[lead])+"」中，"+review.text;
    if (score.specialtySummary) return score.specialtySummary;
    const names=evidence.filter(a=>a.entry===lead).slice(0,2).map(a=>a.name).join("和");
    if(names && entries[lead]) return "「"+short(entries[lead])+"」体现了你在"+names+"方面的实践。";
    if(has("C1","pass")) return "你已经写出了交付结果，读者能看出实际工作带来的变化。";
    return "目前还不容易从简历里判断，你独立承担了哪些任务，以及工作最终带来了什么变化。";
  }
  function localImprovement() {
    if(!entries.length)return "";
    const weight=n=> (n.severity==="优先"?30:n.severity==="建议"?20:10)
      + (related.some(a=>a.entry===n.entry)?4:0)
      + (n.dimension==="前后一致性"?5:n.dimension==="成果说服力"?4:n.dimension==="技术合理性"?2:1);
    const risk=(report.notes||[]).filter(n=>n.type!=="亮点" && n.title && n.body &&
      (["前后一致性","技术合理性","成果说服力"].includes(n.dimension) || n.type==="AI" && (n.severity==="优先" || (n.dimension==="表达质量" && /归因|冲突|因果|矛盾/.test(n.body)))))
      .sort((a,b)=>weight(b)-weight(a) || (a.title+a.body).localeCompare(b.title+b.body,"zh"))[0];
    const required=ev.abilities.filter(a=>a.sources.includes("JD 要求") && !a.used);
    const gap=required.find(a=>!a.language);
    if(risk && (!gap || weight(risk)>=20)) {
      const name=entries[risk.entry] ? "「"+short(entries[risk.entry])+"」里，" : "";
      const text=risk.rule==="cachePromise" ? "异步更新机制写清楚了，但还不能据此保证故障后数据也能恢复一致。" : risk.body;
      return name + text;
    }
    if(gap) return "投递前，对照岗位要求的「"+gap.name+"」，检查简历有没有写清你做过的任务和验证方式。";
    if(primary && !related.length && shown.length) return "已有经历可以说明相关经验，但还难判断你在「"+primary+"」的核心任务中承担过哪些职责。";
    if(has("B1","partial") || has("B1","fail"))return "团队做成了什么比你个人做了哪些决定更清楚。找一个关键选择，讲讲你负责的部分。";
    if(has("C2","partial") || has("C4","partial"))return "技术方案写得比成果归因更清楚。读者还不容易分辨哪些改善来自你的关键决策。";
    if(has("L2","partial"))return "经历中的细节比较密集，把个人改动和结果放在前面，更容易让人看到重点。";
    if(required.length) return "岗位提到「"+required[0].name+"」。如有实际使用经历，注明对应任务即可。";
    if (evidence.length) return "面试前可以挑一次和「"+evidence[0].name+"」相关的技术取舍，准备说明当时的限制、备选方案和验证方法。";
    return "";
  }
  const strength=narrative?.strength || localStrength();
  const improvement=narrative?.improvement || localImprovement();
  function summary(text,verified){
    if(!text)return;
    const p=add(intro,"p",text);
    if(verified)p.dataset.summary="ai";
  }
  summary(strength,narrative?.strength);
  if(improvement!==strength)summary(improvement,narrative?.improvement);

  const sample =
    has("A2", "partial") || issues.some(({ n }) => n.rule === "A2");
  const reasons = [...ev.blockers];
  if(ev.reviewNotice) reasons.push(ev.reviewNotice);
  if (report.run?.example)
    reasons.push("仅根据脱敏后可见的内容和排版评分。补充原文或使用 AI 复评时，结果可能不同。");
  else if (sample) reasons.push("仍有示例信息，请替换后再投递");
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
      : report.run?.example
        ? "脱敏示例 · 本地评分"
      : sample
        ? "含示例信息"
        : "需补充检查";
  add(tag, "summary", label);
  const box = add(tag, "div");
  reasons.forEach((reason) => add(box, "div", reason));
  document.addEventListener("click", (event) => {
    if (event.target instanceof Node && !tag.contains(event.target)) tag.open = false;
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
    const context = [plan.asOf,r.target.stage];
    if(plan.campus) context.push(plan.graduation
      ? (plan.estimated ? "预计 "+plan.graduation.slice(0,4)+" 届" : plan.graduation+" 毕业")
      : "届别待确认");
    if(plan.limited) context.push("近期仅准备投递和面试");
    else if(plan.campus && plan.graduation && plan.label!==r.target.stage) context.push(r.target.stage==="日常实习" && /暑期|秋招|春招/.test(plan.label) ? "兼顾"+plan.label : plan.label);
    add(block,"div",context.join(" · "),"careerMeta");
    add(block,"h3",plan.title);
    add(block,"p",plan.route);
    const neighbor = plan.pitches?.find(p=>p.adjacent && p.angle && entries[p.entry]);
    if(neighbor) add(block,"p","也可以了解「"+neighbor.role+"」。「"+short(entries[neighbor.entry])+"」"+neighbor.angle);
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
  const advice = r.advice;
  if(plan && advice && entries[advice.ref.entry]?.points[advice.ref.point]?.includes(advice.ref.quote)){
    const panel=add(host,"section","","interviewPrep");
    add(panel,"h3","面试追问 · "+short(entries[advice.ref.entry]));
    add(panel,"p",advice.question);
    add(panel,"p",advice.action);
    if(advice.defer && !/刷.{0,8}题|重复刷/.test(advice.defer)) add(panel,"div","可以暂缓 · "+advice.defer,"careerMeta");
  }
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
  function matrix(label, headers, rows) {
    if (!rows.length) return;
    const fold = add(host, "details", "", "jobMatrix");
    add(fold,"summary",label);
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
      a.label==="未检出"?"待确认":a.label,

      entries[a.entry] && a.quote
        ? short(entries[a.entry]) + " · " + (a.excerpt || a.quote)
        : a.label === "仅技能栏"
          ? "可补充一次实际应用"
          : "暂未找到对应经历",
    ]),
  );
  if (directions.length>1) {
    const rows=entries.flatMap((entry,i)=>{
      const cells=directions.map(([,items])=>topicsFor(items.filter(a=>a.used && a.entry===i)));
      const supported=cells.filter(Boolean);
      return new Set(supported).size>1 ? [[short(entry),...cells]] : [];
    });
    matrix("同一段经历，投不同方向时突出什么",["经历",...roles],rows);
  }
  for (const [role, items] of directions) {
    const el = add(groups, "details");
    el.open = directions.length <= 2 || role === roles[0];
    const heading = add(el, "summary");
    add(heading, "small", role === roles[0] ? "主方向" : "备选方向");
    add(heading, "strong", role);
    const pitch = plan?.pitches?.find(p=>p.role===role && !p.adjacent);
    const legacy = !plan?.pitches && items.find(a=>a.used && entries[a.entry]);
    const entry = entries[pitch?.entry ?? legacy?.entry];
    const skill = pitch?.skill || legacy?.name;
    const explain = name=>Object.hasOwn(prompts,name) ? prompts[name] : "你在「"+name+"」中做的选择和验证";
    if (entry && skill) {
      add(el,"h4",(pitch?.transfer ? "可迁移的经验" : "先讲")+" · "+short(entry));
      add(el,"p",pitch?.angle || "讲清"+explain(skill)+"。");
      const focus = report.score.projectFocus?.find(f=>f.name===role);
      const second = focus?.picked.find(p=>entries[p.entry] && entries[p.entry]!==entry && p.skills.some(s=>s!==skill));
      if(second && !pitch?.angle)
        add(el,"p","篇幅允许时，用「"+short(entries[second.entry])+"」补充"+second.skills.filter(s=>s!==skill).slice(0,2).join("、")+"。");
    }
    const gap = items.find(a=>!a.language && a.level<.75 && a.required && !a.scoped && a.name!==skill)
      || (!entry && items.find(a=>!a.language && Object.hasOwn(prompts,a.name)));
    if (gap || !entry || pitch?.transfer) {
      add(el,"h4","投递前核对","roleGap");
      add(el,"p",gap ? "如果做过「"+gap.name+"」，补充"+explain(gap.name)+"。"
        : "找一项与目标职责直接相关的任务，说明自己做过的部分和验证结果。");
    }
  }
}

function quickTake(host, text) {
  if (!text) return;
  add(host, "div", /[。！？]$/.test(text) ? text : text + "。", "quickTake");
}

function experienceTake(lines, reviews, work) {
  const lead = lines.find(l => l.entry != null);
  const job = lead?.work;
  // A conservative job classification can coexist with verified point-level evidence.
  if (work && lines.some(l => l.work && !l.work.relevant && l.entry != null &&
      report.evaluation?.abilities?.some(a => a.used && !a.language && a.entry === l.entry &&
        supportsRole(a, report.evaluation.target.roles[0])))) {
    return "已有与目标岗位相关的实践，面试时可以从具体负责的任务讲起";
  }
  if (work && reviews.length>1) return report.score.overview?.work || "多段工作经历的职责与成果详见下方";
  if (work && job?.substantial) {
    const e = entries[lead.entry];
    const core = job.owned && e.points.some(p =>
      !/未参与|不负责|未负责|未涉及|协助|旁听|熟悉|非核心|非.*核心|未主导|计划|拟负责/.test(p) &&
      /(?:主导|负责|独立设计|独立开发)[^，。；]{0,14}核心(?:业务|链路|模块|系统)/.test(p));
    const place = job.place;
    const experience = /实习/.test(job.type) ? "实习" : "工作";
    if (!job.relevant) return place ? "这段"+place+experience+"有分量，和目标岗位的联系却偏弱" : "最突出的一段经历和目标岗位还有距离";
    if (core) return "这段"+place+experience+"很有分量，你直接承担了核心任务";
    if (place && job.owned && job.strong)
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
      const jdGap = main.jdMatch && main.jdMatch.matched < main.jdMatch.required;
      if(main.byJD && jdGap) {
        const gaps=main.requirements.filter(q=>!q.optional && !q.applied);
        const first=gaps[0];
        quickTake(host,(main.jdMatch.matched?"部分岗位要求有实践支撑，":"")+
          (first ? "「"+first.name+"」"+(gaps.length>1?"等必备项":"")+"还需确认" : "岗位必备项仍需确认"));
      } else quickTake(host,subject+coverage+(jdGap ? "，主投职位仍有必备项待确认" : comparable && matched.strengths.length ? "，在所选方向中最匹配" : ""));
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
      if(r.core?.length) evidence.push(r.core.slice(0,3).join("、")+"有深入实践");
      if(r.transferable?.length) evidence.push(r.transferable.slice(0,2).join("、")+"有可迁移的经验");
      if(r.verified.length) evidence.push(r.verified.join("、")+"有结果验证");
      if(r.applied.length) evidence.push(r.applied.join("、")+"有实际应用");
      if(!r.strengths.length && !r.transferable?.length) evidence.push("暂未看到直接相关的任务");
      add(line,"p",evidence.join("。")+"。");
      if (r.specialties?.length) add(line,"p","专项实践 · "+r.specialties.join("、"));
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
      const state=q.applied?"有实践":q.evidence==="仅技能栏"?"仅技能栏":q.evidence==="正文提及"?"仅提及":q.evidence==="可迁移实践"?"可迁移":"待确认";
      add(row,"span",state,q.applied?"met":q.optional?"optional":"");
    }
  } else if(rows.length>1 && measured.length) add(host,"div","★ 为主方向，各方向独立评估。","fitFoot");
}
function renderCompetition(root, d) {
  const ev = report.evaluation,
    tone = ev.target.tone || "经典";
  const voice = (kind, classic, strict) =>
    tone === "mean" ? strict : tone === "幼师" ? kind : classic;
  const lines = d.lines;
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
  const part = (l, rule) => l.parts?.find((p) => p.rule === rule);
  const full = (l, n) => {
    const p = part(l, n);
    return p && !p.needsWork;
  };
  const kind = d.readingKind ?? d.label;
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
  if (d.id === "education") {
    const field = (rule) =>
      lines.find((l) => l.rule === rule)?.reason;
    const degree = field("degree")?.startsWith("学历待确认") ? "" : field("degree"),
      subject = d.lines.find(l=>l.rule==="major"),
      major = subject?.majorLabel,
      band = d.lines.find(l=>l.school)?.school;
    const honors=(report.score.extra?.lines || []).filter(m=>["school","grade","scholarship"].includes(m.symbol));
    const rank=honors.find(m=>m.symbol==="grade")?.reason;
    const evidence = [band, major, degree, rank].filter(Boolean);
    quickTake(host,subject?.summary || "教育信息有限，暂时看不出专业匹配度");
    const profile = add(host,"div","","educationFacts");
    if(!degree && d.lines.some(l=>l.rule==="degree")) add(host,"p","简历里还没看清学历。");
    const labels = new Set([...honors.filter(m=>m.symbol!=="school" || !band).map(m => m.name), ...evidence]);
    for (const label of labels) add(profile,"span",label);
    return;
  }
  if (d.id === "visual") {
    host.classList.add("layoutReview");
    const review = report.score.visualReview;
    if (review?.lines.some(line => line.parts)) {
      const measured = review.lines.flatMap(line => line.parts || []);
      const issues = measured.filter(p => p.order >= 0)
        .sort((a,b) => a.order-b.order);
      const advice = {
        clip:"文字可能超出页面，调整位置后请核对导出效果。",
        overlap:"文字有重叠，请拉开相邻行并检查遮挡。",
        assets:"请检查缺失的图片或图标，重新导出确认。",
        orphan:"把落单的标题或末行与正文排在同一页。",
        balance:"调整末页的内容分布，再核对分页。",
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
        review.highlight || "已检查的排版项目没有明显问题");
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
      const causes = new Set();
      const cause = p=>["cluster","length"].includes(p.id) ? "length" : p.id;
      if(first)causes.add(cause(first));
      for(const p of issues.slice(1)){
        const text=explain(p);
        if(shown.has(text)||causes.has(cause(p)))continue;
        if(causes.size>=3)break;
        causes.add(cause(p));
        shown.add(text);
        row(box,p.name,text,true);
      }
      const other=issues.filter(p=>!causes.has(cause(p)));
      if(other.length){
        const details=add(box,"details","","visualRules");
        add(details,"summary","查看其他排版建议");
        for(const p of other) {
          if(causes.has(cause(p)))continue;
          causes.add(cause(p));
          row(details,p.name,explain(p),true);
        }
      }
      const normal=measured.filter(p=>p.order<0 && p.level==="通过");
      const more=review.lines.flatMap(l=>{
        const names=(l.parts||[]).filter(p=>normal.includes(p)).map(p=>p.name);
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
    const scan = d.lines.find(l=>l.rule==="scan");
    const flow = (scan && scan.needsWork) || ["L1","L2","L3"].some(issue);
    const comfortable = ["D1","D2"].every(id=>status(id)?.state==="pass");
    quickTake(host, [typography,structure,flow].filter(Boolean).length>=2
      ? "版面有几处影响阅读的细节，扫读时容易分散注意力"
      : typography ? "正文的字体或间距还有调整空间"
      : structure ? "正文基本易读，整页的视觉层次还不够分明"
      : scan && scan.needsWork ? scan.reason?.split("。").slice(1).join("。") || "可适当调整正文密度"
      : flow ? "局部排版影响了整页的阅读连贯性"
      : comfortable ? voice("字号和行距都挺合适，读起来很舒服","字号和行距都很合适，正文读起来很顺","字号、行距都合适，排版没拖后腿")
      : "排版信息有限，暂时看不出整体阅读效果");
    /** @type {[string, (string|boolean)[]][]} */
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
    const flagged = groups.map(ids=>ids.some(issue) || (ids.includes("L2") && scan && scan.needsWork));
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
        if (!allPassed) add(row.firstElementChild,"small",failed?"需修正":flagged[i]?"可优化":passed(i)?"正常":"仅供参考");
        add(row, "span", detail.join(" · "));
      }
    }
    return;
  }
  if(kind==="附加能力") {
    for(const l of lines){
      const category=add(host,"h4",l.name,"bonusCategory earnedCategory");
      category.dataset.bonus=l.symbol;
      category.dataset.tier=String(!!l.rare);
      add(category,"span",honorPoints(l));
      if(l.occurrences?.length) l.occurrences.forEach(reason=>item("",reason));
      else item("",l.reason);
    }
    return;
  }
  if (d.id === "research") {
    const paper = lines[0];
    quickTake(host,report.score.overview?.research || "可以从个人贡献、研究方法和实验结果看研究能力。");
    if (reading) return item("",reading.assessment);
    if (!paper) return;
    return item(
      paper.name + " · " + paper.reason,
      full(paper, "experiment")
        ? "你交代了实验对照和数据条件，研究结论有可供核对的基础。"
        : "你的研究经历已有记录，但对照实验和数据条件还不足以判断改进幅度。",
    );
  }
  if (d.id === "matching") {
    directionPanel(host,0);
    return;
  }
  if (d.id === "writing") {
    const writingSummary = lines.find(l=>l.name==="清晰与易读");
    if (writingSummary) {
      quickTake(host,writingSummary.summary);
      const ref=writingSummary.example;
      if(ref){
        const drafts=notesByIndex.filter(({n})=>n.entry===ref.entry && n.edit?.draft &&
          n.edit.original?.includes(ref.quote));
        if(drafts.length===1) item("可以这样写",drafts[0].n.edit.draft.replace(/\*\*/g,""));
        else if(ref.quote.length<=90 && !writingSummary.summary?.includes(ref.quote))
          item("原句摘录",ref.quote);
      }
      return;
    }
    const names = {"STAR 叙事":"STAR 叙事","具体性":"表达具体性","职责与措辞":"职责与措辞","成果与归因":"成果归因","逻辑与专业表达":"逻辑与指代","精炼与可读性":"精炼程度"};
    const labels = {
      "STAR 叙事":["叙述完整","叙述不完整"],
      "具体性":["动作明确","表述笼统"],
      "职责与措辞":["措辞稳妥","范围待核实"],
      "成果与归因":["结果明确","依据不足"],
      "逻辑与专业表达":["逻辑清楚","指代待厘清"],
      "精炼与可读性":["简洁","略显冗长"]
    };
    const star = lines.find(l=>l.rule==="star");
    quickTake(host,star?.summary || "可评估的经历太少，暂时看不出整体叙述是否完整");
    const grid=add(host,"dl","","writingGrid");
    for(const l of lines) {
      const row=add(grid,"div");
      const issue=l.needsWork;
      add(row,"dt",names[l.name]||l.name);
      const state = l===star && issue && l.overallStar ? "基本完整" : labels[l.name]?.[Number(issue)];
      add(row,"dd",state || (issue?"待完善":"清晰"),issue?"needsWork":"");
    }
    return;
  }
  const work = d.id === "experience";
  const reviews = report.score.entryReviews?.filter(r=>r.work===work && entries[r.entry]) || [];
  if (!reviews.length) return quickTake(host,work
    ? "暂时没有可评估的实习或工作记录。"
    : "暂时没有可评估的项目记录。");
  quickTake(host,experienceTake(lines,reviews,work));
  for (const review of reviews) {
    const e=entries[review.entry];
    const box=add(host,"div","","readingPoint experienceReview");
    const header=add(box,"div","","reviewTitle");
    const title = add(header,"strong");
    if (work || !exampleProject || !e.heading?.endsWith("github.com/" + exampleProject.repository) ||
        !linkExampleProject(title, short(e) + " ↗")) title.textContent = short(e);
    box.dataset.entry = String(review.entry);
    const medals=(report.score.extra?.lines||[]).filter(l=>(l.entry===review.entry || l.sourceEntries?.includes(review.entry)) && !(review.workAward && l.symbol==="work"));
    if(review.workAward) add(header,"span",review.workAward,"goldTag");
    for(const m of medals) add(header,"span",m.name,"goldTag");
    if(work&&!review.workAward&&!medals.length&&review.place) add(header,"span",review.place);
    const summary = reviews.length===1 && reading && !model(work?"M6":"M2",review.entry) &&
      !/缺少验证|验证不足|缺少指标|未给出指标|缺少对照/.test(reading.assessment) ? reading.assessment : "";
    add(box,"p",summary || review.text);
    const line=lines.find(l=>l.entry===review.entry);
    const proof=line?.parts?.find(p=>p.rule===(work?"delivery":"engineering"));
    if(proof?.needsWork && proof.reason) add(box,"small",proof.reason+"。");
  }
}
