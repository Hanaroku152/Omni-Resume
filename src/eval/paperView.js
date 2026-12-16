if (report.score) {
  const { groups, total, extra } = report.score;
  const dimensions = groups.filter((d) => d.score != null).map(d=>
    ["方向覆盖","岗位匹配"].includes(d.label) ? {...d,label:"方向匹配度"} : d);

  const ev = report.evaluation;
  const cover = add($("scorehead"), "div", "", "folio");
  $("scorehead").prepend(cover);
  const intro = add(cover, "div", "", "brief");
  const roles =
    ev.target.roles.join(" × ") ||
    (ev.target.needs.length ? "自定义岗位" : "通用简历");
  const metaLine = add(intro, "div", "", "coverMeta");
  const toneLabel = ev.target.tone || "经典";
  const contextLabel = [ev.target.stage, roles, toneLabel].filter(Boolean).join(" · ");
  add(metaLine, "small", contextLabel);
  if(report.score.layoutBasis) add(metaLine,"small",report.score.layoutBasis);
  renderCover(intro, metaLine, ev);
  const previousScore = report.run?.previous;
  if (Number.isFinite(previousScore) && Number.isFinite(total) && ev.diff &&
      (ev.diff.changed || ev.diff.removed)) {
    const change = Math.round((total - previousScore) * 10) / 10;
    const passed = ev.diff.reviews.filter(item => item.status === "已通过").length;
    const summary = change ? "较上次 " + (change > 0 ? "+" : "−") + Math.abs(change) + " 分" : "与上次同分";
    add(intro, "div", summary + (passed ? " · " + passed + " 项已通过复查" : ""),
      "scoreChange" + (change > 0 ? " improved" : ""));
  }


  const heading = document.querySelector("#overview h1");
  heading.innerHTML = "简历<span>评测</span>报告";
  intro.firstElementChild.after(heading);
  if (report.historicalAt) {
    const date = new Date(report.historicalAt);
    const title = document.createElement("div");
    title.className = "reportTitle";
    heading.replaceWith(title);
    title.append(heading);
    const stamp = add(title, "time", date.toLocaleString("zh-CN", {
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hour12: false,
    }));
    stamp.dateTime = date.toISOString();
  }
  $("overview").prepend(cover);
  $("overview").classList.add("illustrated");
  // Use the header's actual box so a scrollbar or wrapped navigation never adds overflow.
  if (dimensions.length) {
    const overview = $("overview");
    const header = document.querySelector("header");
    const band = add(overview, "div", "", "chapterBand");
    const track = add(band, "div", "", "bandTrack");
    band.setAttribute("aria-hidden", "true");
    const loop = add(track, "div", "", "bandLoop");
    add(loop, "b", "Omni-Resume");
    const directions = ev.target.roles.length ? ev.target.roles : [roles];
    for (const keyword of [ev.target.stage, ...directions, toneLabel]) {
      if (keyword) add(loop, "span", keyword);
    }
    for (let i = 1; i < 4; i++) track.append(loop.cloneNode(true));

    const sizeBand = () => {
      overview.style.setProperty("--pageWidth", header.offsetWidth + "px");
      overview.style.setProperty("--navHeight", header.offsetHeight + "px");
    };
    sizeBand();
    new ResizeObserver(sizeBand).observe(header);
  }
  const run = report.run;
  const hero = add($("scorehead"), "article", "", "scoreHero");
  $("scorehead").prepend(hero);
  const scene = add(cover, "div", "", "scoreScene");
  intro.after(scene);
  scene.innerHTML = `<svg class="art" aria-hidden="true" viewBox="0 0 560 440" fill="none">
<defs><pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".85" fill="#7890a8" opacity=".38"/></pattern><filter id="shadow" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="13" stdDeviation="13" flood-color="#182c47" flood-opacity=".13"/></filter></defs>
<rect x="45" y="28" width="494" height="380" fill="url(#dots)"/><circle cx="285" cy="218" r="189" stroke="#c7ced2"/><circle cx="285" cy="218" r="160" fill="#fae8b6"/>
<g class="sheetsArt"><g transform="translate(162 58) rotate(8 122 154)" filter="url(#shadow)"><rect width="244" height="309" rx="6" fill="#fffdf8" stroke="#9babb9"/></g>
<g transform="translate(144 57) rotate(-8 122 154)" filter="url(#shadow)"><rect width="244" height="309" rx="6" fill="#fff" stroke="#213c5b" stroke-width="1.6"/>
<path stroke="#253e59" stroke-width="2.6" stroke-linecap="round" d="M38 21V-6a9 9 0 0 1 18 0v34a6 6 0 0 1-12 0V4"/>
<text x="22" y="64" fill="#1d354e" font-size="22" font-weight="bold" class="paperName"></text><text x="218" y="62" fill="#516075" text-anchor="end" font-size="11" class="paperRole"></text><path stroke="#213c5b" stroke-width="1.5" d="M22 76H222M22 95H80M22 163H73M22 231H80"/><path stroke="#ffe298" stroke-width="10" d="M22 126H153M22 193H107"/><path stroke="#9eb0bf" stroke-width="4" d="M22 111H208M22 126H184M22 141H130M22 178H214M22 193H188M22 208H125M22 246H204M22 261H180M22 276H107"/><path stroke="#c97a16" stroke-width="2" d="M16 116H10V145H16M121 210q-52 4-97 1"/></g></g>
<path fill="#ecaa32" d="M460 73l6 20 19 6-19 6-6 20-6-20-19-6 19-6zM87 276l4 13 13 4-13 4-4 13-4-13-13-4 13-4z"/><path stroke="#516881" stroke-width="2" d="M105 92h18m-9-9v18M483 358h17m-8-9v18"/></svg>`;

  function paperLabel(selector, text, width) {
    const label = scene.querySelector(selector);
    label.textContent = text;
    if (label.getComputedTextLength() > width) {
      label.style.fontSize = selector === ".paperName" ? "16px" : "10px";
      const chars = Array.from(text).slice(0, 24);
      while (chars.length && label.getComputedTextLength() > width) {
        chars.pop();
        label.textContent = chars.join("") + "…";
      }
    }
  }
  paperLabel(".paperName", report.displayName || "个人简历", 96);
  paperLabel(".paperRole", ev.target.roles[0] || roles, 95);
  if (!reduce && matchMedia("(hover:hover) and (pointer:fine)").matches) {
    scene.addEventListener("pointermove", (event) => {
      const rect = scene.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;
      scene.style.setProperty("--tilt-x", x * 12 + "px");
      scene.style.setProperty("--tilt-y", y * 12 + "px");
    });
    scene.addEventListener("pointerleave", () => {
      scene.style.removeProperty("--tilt-x");
      scene.style.removeProperty("--tilt-y");
    });
  }
  const gauge = add(scene, "div", "", "scoreGauge");
  gauge.innerHTML =
    '<svg viewBox="0 0 160 160" aria-hidden="true"><circle cx="80" cy="80" r="68" fill="none" stroke="#41536d" stroke-width="5"/><circle cx="80" cy="80" r="68" fill="none" stroke="#ffcf62" stroke-width="5" stroke-linecap="round" pathLength="112" stroke-dasharray="' +
    (total ?? 0) +
    ' 112"/></svg>';
  const value = add(gauge, "div", "", "center");
  const figure = add(value, "b", total ?? "—");
  if (total != null) {
    gauge.classList.toggle("overBase", total > 100);
    if (!Number.isInteger(total)) gauge.classList.add("decimalScore");
    const parts = add(scene,"div","","scoreParts");
    add(parts,"span","基础分 " + report.score.core + " / 100");
    add(parts,"span","附加分 +" + (extra?.earned ?? 0) + " / 12");
    if (report.score.raw > total) add(parts,"span","存在阻断项，最高 65 分");
    mountHonors(scene,dimensions,extra,index=>{
      if(phase) radar.querySelector(".timeLabels button")?.click();
      numbers.children[index].click();
    });
  }
  if (total != null && !reduce) {
    const arc = gauge.querySelector("circle:last-child");
    figure.textContent = "0";
    arc.setAttribute("stroke-dasharray", "0 112");
    const start = performance.now();
    requestAnimationFrame(function count(t) {
      const u = Math.max(0, Math.min(1, (t - start - 220) / 840));
      const progress = total * (1 - (1 - u) ** 3);
      figure.textContent = u === 1 ? total : Math.round(progress);
      arc.setAttribute("stroke-dasharray", progress + " 112");
      if (u < 1) requestAnimationFrame(count);
    });
  }
  add(
    value,
    "small",
    total === null
      ? report.score.incomplete
        ? "评审未完成"
        : "证据不足"
      : run?.mode === "deep"
        ? "综合评分 / 112"
        : "本地试算 / 112",
  );
  add(hero, "h2", "竞争力分析").dataset.section = "02";
  const segments = [];
  const splitScore = add(hero, "div", "", "splitScore");
  for (const [name, items] of [
    ["履历竞争力", groups.slice(0, 4)],
    ["简历呈现", groups.slice(4)],
  ]) {
    if (!items.some((d) => d.weight)) continue;
    const segment = add(splitScore, "div");
    const earned =
      Math.round(items.reduce((s, g) => s + g.earned, 0) * 10) / 10;
    const max = Math.round(items.reduce((s, g) => s + g.weight, 0) * 10) / 10;
    add(segment, "strong", name);
    const label = add(segment, "b", earned + " / " + max);
    const track = add(segment, "div", "", "scoreTrack");
    const bar = add(track, "i");
    bar.style.width = (100 * earned) / max + "%";
    segments.push({label,bar,max,indices:items.map(g=>groups.indexOf(g))});
  }
  if (total == null)
    add(splitScore, "p", "还没有足够的依据给出总分，可以先看看逐段批注。");
  if (total != null && !groups[1]?.weight && groups[0]?.weight && report.score.splitReason)
    add(splitScore, "p", report.score.splitReason, "footnote");
  const numbers = add(hero, "div", "", "scores");
  dimensions.forEach((d, i) => {
    const row = add(numbers, "button", "", "gradeLine");
    add(row, "span", d.label);
    add(row, "b", d.score);
    if (d.score > 100) row.classList.add("beyond");
    row.setAttribute(
      "aria-label",
      d.label + " " + d.score + " 分，满分 " + d.ceiling + " 分" + (d.plan?.target > d.score ? "，改进后预计 " + d.plan.target + " 分" : ""),
    );
    row.onclick = () => {
      pinned = true;
      selectDimension(i);
    };
    row.onkeydown = (e) => {
      const delta = {
        ArrowRight: 1,
        ArrowLeft: -1,
        Home: -i,
        End: dimensions.length - 1 - i,
      }[e.key];
      if (delta === undefined) return;
      e.preventDefault();
      const next =
        numbers.children[(i + delta + dimensions.length) % dimensions.length];
      next.focus();
      next.click();
    };
  });
  const radar = add(hero, "div", "", "radar");
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  const horizons = ["当前", "当天", "数周", "数月"];
  const colors = ["#203958","#4877a6","#247e78","#a76c0d"];
  const series = horizons.map((_,i)=>dimensions.map(d=>d.plan?.stages[i-1]?.target ?? d.score));
  const targets = series[3];
  const scenarios = report.score.scenarios.slice();
  const career = report.score.career;
  const routes = report.score.routes || [];
  let chosen = null;
  const combined = scenarios[3];
  const combinedSeries = series[3];
  function chooseRoute(route) {
    chosen = route;
    scenarios[3] = route?.result ?? combined;
    series[3] = route ? dimensions.map(d=>route.result.scores[groups.findIndex(g=>g.label===d.label ||
      (d.label==="方向匹配度" && ["方向覆盖","岗位匹配"].includes(g.label)))]) : combinedSeries;
  }
  const showGoal = total != null && (career || dimensions.some(d=>d.plan) || report.score.scenarios[3].condition);
  let phase = 0;
  const peak = Math.max(100, ...targets);
  const radiusFor = n => Math.min(100,n)*.96 + Math.max(0,n-100)*.52;
  const pad = Math.ceil(radiusFor(peak) - 96);
  if (peak > 100) add(radar, "small", "外圈为 100 分，超出部分按压缩比例显示。", "footnote");
  svg.setAttribute(
    "viewBox",
    [-pad, -42 - pad, 390 + 2 * pad, 364 + 2 * pad].join(" "),
  );
  svg.setAttribute("aria-label", "能力雷达图，方向匹配、表达与排版满分 100，其余维度最高 150");
  const wheel = add(radar, "div", "", "wheel");
  wheel.append(svg, numbers);
  function draw(tag, attrs) {
    const el = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    svg.append(el);
    return el;
  }
  const xy = (i, n) => [
    195 + n * Math.sin((i * 2 * Math.PI) / dimensions.length),
    140 - n * Math.cos((i * 2 * Math.PI) / dimensions.length),
  ];
  for (const radius of [24, 48, 72, 96])
    draw("polygon", {
      points: dimensions.map((d, i) => xy(i, radius).join(",")).join(" "),
      fill: "none",
      class: radius === 96 ? "referenceRing" : "gridRing",
      stroke: radius === 96 ? "#a7b5c6" : "#e2e5df",
      "stroke-width": radius === 96 ? 1.5 : 1,
    });
  const pts = dimensions.map((d, i) =>
    xy(i, radiusFor(d.score ?? 0)),
  );
  dimensions.forEach((d, i) => {
    const [x, y] = xy(i, 96);
    draw("line", { x1: 195, y1: 140, x2: x, y2: y, stroke: "#e2e5df" });
    const angle = (i * 2 * Math.PI) / dimensions.length;
    const row = numbers.children[i];
    row.style.left =
      50 + (100 * Math.sin(angle) * (146 + pad)) / (390 + 2 * pad) + "%";
    row.style.top =
      50 - (100 * Math.cos(angle) * (141 + pad)) / (364 + 2 * pad) + "%";
  });
  const reference = dimensions.length >= 3 && draw("polygon", {
    points: pts.map(p=>p.join(",")).join(" "), fill:"none", stroke:"#8096ad",
    "stroke-dasharray":"4 3", "stroke-width":1.25, "pointer-events":"none",
    class:"goalOutline", visibility:"hidden"
  });
  const plotGroup = draw("g", { class: "radarData" });
  const outline = pts;
  if (outline.length >= 3) {
    const wash = draw("radialGradient", {
      id: "abilityWash",
      gradientUnits: "userSpaceOnUse",
      cx: 195,
      cy: 140,
      r: 144,
    });
    for (const [offset, color, opacity] of [
      [0, "#ffe9ac", 0.28],
      [0.55, "#ffdf87", 0.36],
      [0.75, "#ffda77", 0.41],
      [1, "#ffcf62", 0.46],
    ]) {
      wash.append(
        draw("stop", { offset, "stop-color": color, "stop-opacity": opacity }),
      );
    }
    const shape = draw("polygon", {
      points: outline.map((p) => p.join(",")).join(" "),
      fill: "url(#abilityWash)",
      stroke: "#1d304c",
      "stroke-width": 1.25,
      "stroke-linejoin": "round",
    });
    plotGroup.append(shape);
  }

  pts.forEach(([cx, cy], i) => {
    if (dimensions[i].score != null) {
      const dotColor = () => series[phase][i] > 100 ? "#df9d1c" : colors[phase];
      const point = draw("circle", {
        cx,
        cy,
        r: 4,
        class:
          dimensions[i].score >= 140
            ? "peak rare"
            : dimensions[i].score >= 120
              ? "peak"
              : "",
        fill: dotColor(),
        stroke: "white",
      });
      const title = document.createElementNS(ns, "title");
      title.textContent = dimensions[i].label + " " + dimensions[i].score;
      point.append(title);
      plotGroup.append(point);
      const row = numbers.querySelectorAll("button")[i];
      function light(on) {
        row.classList.toggle("lit", on);
        point.setAttribute("r", on ? 7 : 4);
        point.setAttribute("fill", on ? "#edb53e" : dotColor());
      }
      for (const el of [row, point]) {
        el.onmouseenter = el.onfocus = () => light(true);
        el.onmouseleave = el.onblur = () => light(false);
      }
      point.style.cursor = "pointer";
      point.onclick = () => row.click();
    }
  });
  const halo = draw("circle", {
    r: 10,
    fill: "none",
    stroke: "#dea326",
    "stroke-width": 1.25,
    "pointer-events": "none",
  });
  const motionLayer=draw("g",{class:"motionLayer"});
  motionLayer.append(plotGroup,halo);
  let lastIndex;
  let pinned = false;
  function focusFor(stage) {
    const gains = series[stage].map((n,i) => n - series[stage-1][i]);
    const largest = Math.max(...gains);
    if (largest > 0) return gains.indexOf(largest);
    const suggested = dimensions.findIndex(d => d.plan?.stages[stage-1]?.steps.length);
    return suggested >= 0 ? suggested : lastIndex;
  }
  const insight = add(hero, "div", "", "insight");
  insight.setAttribute("aria-live", "polite");
  function selectDimension(index, refresh = false) {
    const d = dimensions[index];
    if (!refresh && index === lastIndex) return;
    halo.style.opacity = d.score == null ? "0" : "1";
    const [x, y] = pts[index];
    halo.style.transform = "translate(" + x + "px," + y + "px)";
    const dir = lastIndex === undefined ? 0 : Math.sign(index - lastIndex);
    lastIndex = index;
    [...numbers.children].forEach((btn, i) =>
      btn.setAttribute("aria-pressed", String(i === index)),
    );

    if (!refresh) {
      const page = document.createElement("div");
      page.className="dimensionPage";
      renderCompetition(page,d);
      if(d.label==="视觉排版" && ev.localLayout){
        const c=ev.visualCoverage;
        const note=add(page,"small",c && c.missing.length<c.total
          ? "第 "+c.missing.join("、")+" 页仅做了本地检查。"
          : "本次仅检查了本地可测的排版项目。");
        page.querySelector("h3").after(note);
      }
      const badge=add(page.querySelector("h3"),"span","","currentValue");
      if(d.label==="方向匹配度" && ev.target.roles.length>1) add(badge,"small","主方向 ");
      add(badge,"b",series[phase][index]);
      add(badge,"small",d.ceiling===100?" / 100":" 分");
      const panel=add(page,"section","","nextStep");
      if(d.label==="视觉排版") page.querySelector(".scoreReason").before(panel);
      if (!["表达质量","方向匹配度"].includes(d.label)) emphasizeReport(page.querySelector(".scoreReason"));
      insight.replaceChildren(page);
      if(dir && !reduce && page.animate) page.animate([
        {opacity:.35,transform:"translateY(5px)"},{opacity:1,transform:"none"}
      ],{duration:180,easing:"ease-out"});
    }
    const badge=insight.querySelector(".currentValue");
    badge.classList.toggle("highValue",series[phase][index]>100);
    const next=insight.querySelector(".nextStep");
    const isFit = d.label==="方向匹配度";
    const current=insight.querySelector(".scoreReason");
    if(next.dataset.view===String(phase)) return;
    next.dataset.view=String(phase);
    next.replaceChildren();
    if (phase===3 && chosen) {
      current.hidden=false;
      const gain=series[3][index]-d.score;
      if(gain>0){
        add(next,"strong",chosen.name+" · "+d.score+" → "+series[3][index]+" 分");
        const action=d.plan?.stages.filter(s=>s.target===series[3][index] && s.steps.length).at(-1);
        for(const text of action?.steps || [])add(next,"p",text);
      }
      return;
    }
    const stages=d.plan?.stages || [];
    const workPlan=career && d.label==="实习与工作" && phase===3;
    const actions=stages.slice(0,phase).filter(s=>s.steps.length);
    const immediate=["表达质量","视觉排版"].includes(d.label);
    const action=actions.at(-1);
    const showPlan=phase && (workPlan || isFit || action?.steps.length || series[phase][index]>d.score);
    current.hidden=!!showPlan && d.label!=="视觉排版";
    if(!showPlan) {
      if(phase && d.label==="视觉排版" && d.lines.some(l=>(l.name==="扫读负担" || l.name==="信息密度与留白") && l.earned<l.max))
        add(next,"p","精简后需要重新测量换行和留白，暂时保留当前排版分。");
      return;
    }
    next.style.setProperty("--phase",colors[phase]);
    const improved=series[phase][index]>d.score;
    const period=action ? horizons[stages.indexOf(action)+1] : horizons[phase];
    const heading=add(next,"strong",workPlan?"数月 · "+career.label:immediate?"当天可调整":period+(improved?" · 完成后预估":isFit?" · 方向匹配度":" · 可尝试"));
    if(!isFit && series[phase][index]!==d.score) add(heading,"span",d.score+" → "+series[phase][index]+" 分");
    if(workPlan){
      add(next,"b",improved && career.summerPlacement ? "争取第二段实习，优先看大厂核心团队" : career.title);
      if(!improved) add(next,"p","没有新增可验证的工作成果，实习分保持不变。投递安排见第四章。");
      if(improved) {
        add(next,"p",action.steps.join(" "));
      }
      return;
    }
    if(!improved && actions.length && d.label==="项目质量") add(next,"p","这项测试用于发现问题。完成后有可复核的结果，再更新项目评分。");
    if(isFit) directionPanel(next,phase);
    for(const action of (isFit ? actions : actions.slice(-1))){
      if(action.title && !immediate) add(next,"b",(isFit?horizons[stages.indexOf(action)+1]+" · ":"")+action.title);
      for(const text of action.steps) add(next,"p",text);
    }
  }
  if (!dimensions.some(d=>d.label==="方向匹配度") && ev.target.roles.length) {
    const comparison = add(hero,"aside","","unratedFit");
    add(comparison,"h3","方向匹配度");
    directionPanel(comparison,0);
  }
  if (extra && total != null) {
    const bonus = add(hero, "aside", "", "bonusSummary");
    renderCompetition(bonus, extra);
    const head = bonus.querySelector("h3");
    add(head, "b", extra.lines.length + " 枚勋章");
    add(head, "span", "综合加分 +" + extra.earned);
    const detail = add(head,"small","当前基础分 " + report.score.core + "，综合评分 " + total + "。");

    if (report.score.raw > total) detail.append("存在阻断项，综合评分上限为 65。");
  }
  if (showGoal) {
    const panel = add(radar,"div","","timePanel");
    const condition = add(radar,"p","","bonusCondition");
    const summary = add(panel,"div","","timeSummary");
    summary.setAttribute("aria-live","polite");
    const bar = add(panel,"div","","timeBar");
    const input = add(bar,"input");
    input.type = "range";
    input.min = 0;
    input.max = 3;
    input.step = "any";
    input.value = 0;
    input.setAttribute("aria-label","提升阶段");
    const labels = add(panel,"div","","timeLabels");
    horizons.forEach((name,i)=>{
      const btn = add(labels,"button",name);
      btn.type = "button";
      btn.onclick = () => snap(i);
    });

    const switcher=add(panel,"div","","forecastRoutes");
    switcher.setAttribute("role","group");
    switcher.setAttribute("aria-label","比较提升方式");
    for (const route of [null,...routes]) {
      const button=add(switcher,"button",route?.name ?? "综合提升");
      button.type="button";
      button.onclick=()=>{
        if(phase!==3 || chosen===route)return;
        cancelAnimationFrame(animation);
        radar.classList.remove("timeDragging");
        chooseRoute(route);
        input.value=3;
        pinned=false;
        if(insight.querySelector(".nextStep"))insight.querySelector(".nextStep").dataset.view="";
        update(3);
        paint(3);
      };
    }
    const shape = plotGroup.querySelector("polygon");
    const dots = plotGroup.querySelectorAll("circle:not(.axisHalo)");
    let animation;
    let position = 0;
    const valuesText = [...numbers.children].map(btn=>btn.querySelector("b"));
    const scoreText=add(summary,"span");
    const scoreNumber=add(summary,"b");
    const scoreDelta=add(summary,"span");
    function update(next) {
      phase = next;
      if(phase!==3 && chosen)chooseRoute(null);
      switcher.hidden=phase!==3 || !routes.length;
      [...switcher.children].forEach((b,i)=>b.setAttribute("aria-pressed",String((routes[i-1]??null)===chosen)));
      const forecast = scenarios[phase];
      const flat = phase && forecast.total === total;
      const reason = flat && (forecast.raw > forecast.total
        ? "请先核对报告中的关键信息，综合分暂时受限。"
        : series[phase].some((n,i) => n > series[0][i])
          ? "单项有提升，加权后综合分暂时不变。"
          : "这一阶段的建议还不足以改变评分。");
      condition.textContent = chosen?.description || forecast.condition || reason || "";
      condition.hidden = !condition.textContent;
      panel.style.setProperty("--phase",colors[phase]);
      scoreText.textContent=phase ? (phase===1?"当天调整后预计":horizons[phase]+"后预计") : "当前综合分";
      input.setAttribute("aria-valuetext",horizons[phase]+"，"+forecast.total+" 分");
      [...labels.children].forEach((btn,i)=>btn.setAttribute("aria-pressed",String(i===phase)));
      if (reference) reference.setAttribute("visibility",phase?"visible":"hidden");
      if (shape) shape.setAttribute("stroke",colors[phase]);
      const values = series[phase];

      values.forEach((n,i)=>{
        const btn = numbers.children[i];
        const delta = n - dimensions[i].score;
        btn.classList.toggle("beyond",n>100);

        const name = dimensions[i].label+" "+(phase?"预计 ":"")+n+" 分，满分 "+dimensions[i].ceiling+" 分"+(delta?"，提升 "+delta+" 分":"");
        btn.setAttribute("aria-label",name);
        dots[i].querySelector("title").textContent = name;
        dots[i].setAttribute("fill",n>100?"#df9d1c":colors[phase]);
      });
      if(lastIndex!=null) {
        const index = phase && !pinned ? focusFor(phase) : lastIndex;
        selectDimension(index, index === lastIndex);
      }
    }
    function paint(value) {
      position = value;
      panel.style.setProperty("--progress",value*100/3+"%");
      const left = Math.min(2,Math.floor(value));
      const fraction = value-left;
      const mix=(a,b)=>a+(b-a)*fraction;
      const [a,b]=scenarios.slice(left,left+2);
      const overall=Math.round(mix(a.total,b.total)*10)/10;
      const gain=Math.round((overall-total)*10)/10;
      const write=(node,text)=>{if(node.textContent!==text) node.textContent=text;};
      write(scoreNumber,overall+" / 112");
      write(scoreDelta,gain?"+"+gain:phase?"持平":"");
      segments.forEach(({label,bar,max,indices})=>{
        const earned=Math.round(indices.reduce((n,i)=>n+mix(a.earned[i],b.earned[i]),0)*10)/10;
        write(label,earned+" / "+max);
        bar.style.width=(earned*100/max)+"%";
      });
      series[left].forEach((start,i)=>{
        const n = start+(series[left+1][i]-start)*fraction;
        const [x,y] = pts[i] = xy(i,radiusFor(n));
        const rounded = Math.round(n);
        const delta = rounded-dimensions[i].score;
        if(valuesText[i].textContent!==String(rounded)) valuesText[i].textContent = rounded;
        const gain = delta ? "+"+delta : "";
        if(valuesText[i].dataset.gain!==gain) valuesText[i].dataset.gain = gain;
        dots[i].setAttribute("cx",x);
        dots[i].setAttribute("cy",y);
        if(i===lastIndex) {
          halo.style.transform = "translate("+x+"px,"+y+"px)";
          write(insight.querySelector(".currentValue b"),String(rounded));
        }
      });
      if(shape) shape.setAttribute("points",pts.map(p=>p.join(",")).join(" "));
    }
    function snap(target) {
      cancelAnimationFrame(animation);
      radar.classList.add("timeDragging");
      const from = position;
      const start = performance.now();
      const duration = 165+Math.abs(target-from)*75;
      if(phase!==target) update(target);
      function frame(now) {
        const t = reduce || from===target ? 1 : Math.max(0,Math.min(1,(now-start)/duration));
        const value = target+(from-target)*Math.pow(1-t,3);
        input.value = value;
        paint(value);
        if(t<1) animation=requestAnimationFrame(frame);
        else radar.classList.remove("timeDragging");
      }
      frame(start);
    }
    input.onpointerdown = ()=>{cancelAnimationFrame(animation); motionLayer.getAnimations().forEach(a=>a.finish()); radar.classList.add("timeDragging");};
    input.oninput = ()=>{
      cancelAnimationFrame(animation);
      animation=requestAnimationFrame(()=>{
        const value=input.valueAsNumber;
        if(phase!==Math.round(value)) update(Math.round(value));
        paint(value);
      });
    };
    input.onchange = ()=>{const value=input.valueAsNumber; paint(value); snap(Math.round(value));};
    input.onpointerup = ()=>{if(input.valueAsNumber===position && position===phase) radar.classList.remove("timeDragging");};
    input.onpointercancel = input.onchange;
    input.onkeydown = event=>{
      const next = {Home:0,End:3,ArrowLeft:phase-1,ArrowDown:phase-1,ArrowUp:phase+1,ArrowRight:phase+1,PageUp:phase+1,PageDown:phase-1}[event.key];
      if(next==null) return;
      event.preventDefault();
      snap(Math.max(0,Math.min(3,next)));
    };
    update(0);
    paint(0);
  }
  halo.classList.add("axisHalo");
  if (dimensions.length)
    selectDimension(
      Math.max(
        0,
        showGoal ? targets.reduce((best,n,i) => n-dimensions[i].score > targets[best]-dimensions[best].score ? i : best,0) : dimensions.findIndex((d) => d.earned),
      ),
    );
}
if (report.sheets) {
  const host = $("manuscript"),
    notes = report.notes || [],
    sheets = report.sheets;
  const head = add(host, "div", "", "row title");
  add(head, "h2", "原稿与批注").dataset.section = "03";
  const change = host.querySelector(".change");
  if (change) head.after(change);
  const body = add(host, "div", "", "proofGrid");
  const stack = add(body, "div", "", "sheets");
  const side = add(body, "aside", "", "marginNotes");
  const top = add(side, "div", "", "row");
  add(top, "h3", "审阅意见 · " + notes.length);
  const progress = add(top, "small", "", "proofProgress");
  progress.setAttribute("role","status");
  const live = add(side, "small", "", "position");
  live.setAttribute("aria-live", "polite");
  const syncChannel =
    !report.historicalAt && location.protocol === "blob:" && typeof BroadcastChannel !== "undefined"
      ? new BroadcastChannel(location.href.split("#")[0])
      : null;
  const liveEditor=report.sourceKind==="pdf"?null:syncChannel;
  const cards = add(side, "div", "", "noteList");
  const controls = add(side, "div", "", "row noteControl");
  controls.append(live);
  const prev = add(controls, "button", "上一条"),
    next = add(controls, "button", "下一条");
  const light = add(host, "dialog", "", "proofDialog");
  const close = add(light, "button", "关闭大图 ×");
  const big = add(light, "img");
  close.onclick = () => light.close();
  light.onclick = (e) => {
    if (e.target === light) light.close();
  };
  const markers = [],
    panels = [],
    shapes = [];

  let selected = -1,
    active = 0,
    visible = notes.map((_, i) => i);
  const svgEl = (parent, tag, props = {}) => {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(props)) el.setAttribute(k, v);
    parent.append(el);
    return el;
  };
  const wire = svgEl(body, "svg", {
    class: "reviewWire",
    "aria-hidden": "true",
  });
  const path = svgEl(wire, "path", {
    pathLength: 1,
    fill: "none",
    "stroke-width": 1.5,
  });
  function connect() {
    const key=hovered>=0 ? hovered:selected;
    const ref=key===selected?active:Math.max(0,notes[key]?.targets.findIndex(t=>t.boxes.length)??0);
    const marker = markers.find(
      (m) =>
        m.k === key && notes[key].targets[m.j]?.id===notes[key].targets[ref]?.id &&
        m.page === notes[key]?.targets[ref]?.boxes[0]?.page,
    );
    const card = panels[key];
    path.removeAttribute("d");
    if (!marker || !card || innerWidth <= 840)
      return;
    const a = marker.el.getBoundingClientRect(),
      b = card.getBoundingClientRect(),
      clip = cards.getBoundingClientRect(),
      g = body.getBoundingClientRect();
    if (
      b.bottom < clip.top ||
      b.top > clip.bottom ||
      a.top < 60 ||
      a.top > innerHeight
    )
      return;
    const x = (marker.left ? marker.el.parentElement.getBoundingClientRect().right : a.right) - g.left,
      y = a.top + a.height / 2 - g.top,
      u = b.left - g.left,
      v = Math.max(clip.top, Math.min(Math.max(b.top + 18, Math.min(b.bottom-18, a.top+a.height/2)), clip.bottom)) - g.top;
    path.setAttribute(
      "stroke",
      getComputedStyle(card).getPropertyValue("--paint"),
    );
    path.setAttribute(
      "d",
      "M" +
        x +
        " " +
        y +
        " C" +
        (x + 24) +
        " " +
        y +
        " " +
        (u - 24) +
        " " +
        v +
        " " +
        u +
        " " +
        v,
    );
  }
  let pending = false;
  function updateWire() {
    if (!pending) {
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        connect();
      });
    }
  }
  document.addEventListener("scroll", updateWire, true);
  const tabs=add(side,"div","","proofTabs");
  const filters = add(side, "div", "", "reviewFilters");
  side.insertBefore(tabs,cards);
  side.insertBefore(filters,cards);
  const levels=["全部","核对","修改","优化","亮点"];
  const level=n=>n.type==="亮点"?4:n.severity==="优先"?1:n.severity==="优化"?3:2;
  let priority=0,hovered=-1;
  const actionable = notes.map(n => n.type !== "亮点");
  const taskCount = actionable.filter(Boolean).length;
  const ignored=new Set();
  (report.decisions||[]).forEach((v,i)=>{
    if(!actionable[i])return;
    if(v==="verified")resolved.add(i);
    if(v==="ignored")ignored.add(i);
  });
  snapshotDecisions=()=>notes.map((_,i)=>resolved.has(i)?"verified":ignored.has(i)?"ignored":"pending");
  let changed=new Set();
  const state=k=>changed.has(k)?3:ignored.has(k)?2:resolved.has(k)?1:0;
  const states=["待处理","已核对","已忽略","原文已修改"];
  const buttons=levels.map((name,i)=>{
    const b=add(tabs,"button",name+" "+notes.filter(n=>!i||level(n)===i).length);
    b.dataset.level=i;
    b.onclick=()=>{priority=i;refresh()};
    return b;
  });
  body.tabIndex=0;
  body.setAttribute("aria-label",liveEditor ? "批注审阅，方向键切换，空格核对，回车修改" : "批注审阅，方向键切换，空格核对");
  const dimension = (n) =>
    n.dimension === "岗位匹配" &&
    !report.evaluation.target.needs.some((n) => !n.bonus)
      ? "方向覆盖"
      : n.dimension ||
        report.score.dimensions.find((d) => d.ids.includes(n.rule))?.label ||
        "基础检查";
  const labels = (n) =>
    n.dimensions?.map((d) => dimension({ dimension: d })) || [dimension(n)];
  function picker(label, items) {
    const el = add(filters, "select");
    el.setAttribute("aria-label", label);
    for (const item of ["全部" + label, ...new Set(items)])
      add(el, "option", item);
    el.onchange = ()=>refresh();
    return el;
  }
  const sort=picker("排序",["按重要程度","按维度"]);
  sort.options[0].textContent="按原文顺序";
  const dim = picker("维度", notes.flatMap(labels)),
    status = picker("状态", states);
  for (const option of Array.from(dim.options).slice(1)) {
    const label = option.value;
    option.value = label;
    option.textContent =
      label + " · " + notes.filter((n) => labels(n).includes(label)).length;
  }
  const empty = add(cards, "p", "没找到符合条件的批注，换个筛选条件试试。");
  let editButton, timer;
  if (liveEditor) {
    editButton = add(side, "button", "在编辑器中修改", "editOrigin");
    // Only the live blob report can return to the editor. Detach on navigation.
    window.addEventListener("pagehide", () => { window.opener = null; }, {once:true});
    editButton.onclick = () => {
      liveEditor.postMessage({ index: selected, target: active });
      editButton.textContent = "正在定位…";
      clearTimeout(timer);
      timer = setTimeout(
        () => (editButton.textContent = "编辑器未响应，重新定位"),
        3000,
      );
    };
  }
  if(syncChannel){
    syncChannel.onmessage = (e) => {
      if(Array.isArray(e.data?.changed)){
        resolved.clear();
        ignored.clear();
        e.data.decisions.forEach((value,i) => {
          if (value === "verified") resolved.add(i);
          if (value === "ignored") ignored.add(i);
        });
        changed=new Set(e.data.changed);
        refresh();return;
      }
      if (!liveEditor || e.data?.index !== selected || e.data?.target !== active) return;
      clearTimeout(timer);
      const result = e.data.result;
      if (result === "ok" || result === "changed") {
        try {
          if (window.opener?.location.origin === location.origin) window.opener.focus();
        } catch { /* The editor tab may have navigated away. */ }
      }
      editButton.textContent = ({
        ok: "已定位 · 回到编辑器",
        changed: "此处已修改 · 查看原批注",
        deleted: "原文已删除",
        document: "请先在编辑器切回这份简历",
        busy: "请先返回简历编辑界面，再试一次",
        expired: "已有新评测，请打开最新报告",
      })[result] || "重新定位";
    };
    syncChannel.postMessage({kind:"ready"});
  }
  const done = add(controls, "button", "标为已核对");
  controls.insertBefore(done, next);
  const skip=add(controls,"button","忽略");
  controls.insertBefore(skip,next);
  function handle(set){
    if(!actionable[selected] || changed.has(selected))return;
    const card=panels[selected];
    const undo=set.has(selected),pos=visible.indexOf(selected);
    resolved.delete(selected);ignored.delete(selected);
    if(!undo)set.add(selected);
    syncChannel?.postMessage({kind:"decide",index:selected,value:undo?"pending":set===resolved?"verified":"ignored"});
    const ahead=visible.slice(pos+1).concat(visible.slice(0,pos)).find(k=>actionable[k] && !state(k));
    if(!undo && ahead!=null)selected=ahead;
    refresh(!undo);
    if (!undo && !reduce && !card.hidden) {
      card.animate([{opacity:1},{opacity:.55,translate:"0 -3px"},{opacity:1}],
        {duration:320,easing:"ease-out"});
    }
  }
  done.onclick=()=>handle(resolved);
  skip.onclick=()=>handle(ignored);
  function refresh(advance=false) {
    buttons.forEach((b,i)=>b.setAttribute("aria-pressed",String(priority===i)));
    hover(-1);
    visible = notes
      .map((_, k) => k)
      .filter(
        (k) =>
          (!priority || priority === level(notes[k])) &&
          (!dim.selectedIndex || labels(notes[k]).includes(dim.value)) &&
          (!status.selectedIndex ||
            (actionable[k] && state(k) === status.selectedIndex-1)),
      );
    if(sort.selectedIndex)visible.sort((a,b)=>sort.selectedIndex===1?level(notes[a])-level(notes[b]):dimension(notes[a]).localeCompare(dimension(notes[b]),"zh"));
    for(const k of visible)cards.append(panels[k]);
    panels.forEach((p, k) => {
      p.dataset.status=state(k)?states[state(k)]:"";
      p.hidden = !visible.includes(k);
      p.classList.toggle("reviewed", state(k)===1);
    });
    markers.forEach((m) => (m.el.hidden = !visible.includes(m.k)));
    shapes.forEach(
      (m) => (m.el.style.display = visible.includes(m.k) ? "" : "none"),
    );
    empty.hidden = visible.length > 0;
    top.querySelector("h3").textContent =
      (dim.selectedIndex ? dim.value : "审阅意见") + " · " + visible.length;
    controls.hidden = !empty.hidden;
    select(visible.includes(selected) ? selected : (visible[0] ?? -1), advance&&visible.length?true:null);
  }
  function select(i, fromCard, t) {
    if (i >= 0 && !visible.includes(i)) {
      priority = dim.selectedIndex = status.selectedIndex = 0;
      refresh();
    }
    if (!reduce && fromCard !== null && (i !== selected || t !== active)) {
      path.animate([{ strokeDasharray: "0 1" }, { strokeDasharray: "1 1" }], {
        duration: 420,
        easing: "ease-out",
      });
    }
    hover(-1);
    selected = i;
    active =
      t ?? Math.max(0, notes[i]?.targets.findIndex((v) => v.boxes.length) ?? 0);
    if (editButton) {
      const anchor = notes[i]?.targets[active];
      clearTimeout(timer);
      editButton.hidden = !actionable[i] || !anchor?.id || !anchor.boxes.length;
      editButton.textContent = changed.has(i) ? "在编辑器中查看改动" : "在编辑器中修改";
    }
    const pos = visible.indexOf(i);
    live.textContent = (pos + 1) + "/" + visible.length;
    const processed = actionable.filter((task,k)=>task && state(k)).length;
    progress.textContent = taskCount ? "已处理 " + processed + " / " + taskCount : "";
    progress.classList.toggle("complete", processed > 0 && processed === taskCount);
    panels.forEach((p, k) => {
      p.classList.toggle("chosen", i === k);
      p.setAttribute("aria-current", String(i === k));
      p.querySelectorAll(".refChip").forEach((chip, j) =>
        chip.classList.toggle("current", i === k && active === j),
      );
    });
    for (const m of [...markers, ...shapes]) {
      m.el.classList.toggle("chosen", m.k === i);
      m.el.classList.toggle("current", m.k === i && (m.j === active || (m.page!=null && notes[i].targets[m.j]?.id===notes[i].targets[active]?.id)));
    }
    layout();
    if (i < 0) {prev.disabled=true;next.disabled=!visible.length;skip.hidden=done.hidden=true;return;}
    prev.disabled = pos === 0;
    next.disabled = pos === visible.length - 1;
    done.hidden=skip.hidden=!actionable[i] || changed.has(i);
    skip.textContent=ignored.has(i)?"撤销忽略":"忽略";
    done.textContent = resolved.has(i) ? "撤销核对" : "标为已核对";
    const hit = shapes.find(m=>m.k===i && m.j===active);
    const anchor = hit?.el.getBoundingClientRect();
    const outside = anchor && (anchor.top < 85 || anchor.bottom > innerHeight-16);
    const center = outside && fromCard ? innerHeight/2 : anchor ? anchor.top+anchor.height/2 : 0;
    const offset = innerWidth>840 ? Math.max(0,Math.min(cards.clientHeight-panels[i].offsetHeight,center-cards.getBoundingClientRect().top-panels[i].offsetHeight/2)) : 0;
    cards.scrollTo({top:panels[i].offsetTop-offset-2,behavior:reduce || fromCard===null ? "instant":"smooth"});
    if (fromCard) {
      updateWire();
      const dest = hit?.el ?? side;
      const bounds = dest.getBoundingClientRect();
      if (bounds.top < 80 || bounds.bottom > innerHeight - 12)
        dest.scrollIntoView({ block: "center", behavior:reduce?"instant":"smooth" });
    } else if (fromCard === false && innerWidth <= 840)
      side.scrollIntoView({ block: "start" });
  }
  prev.onclick = () => select(visible[visible.indexOf(selected) - 1], true);
  next.onclick = () => select(visible[visible.indexOf(selected) + 1], true);
  function hover(k) {
    hovered=k;updateWire();
    panels.forEach((p,i)=>p.classList.toggle("hovered",k===i));
    for (const m of [...markers, ...shapes])
      m.el.classList.toggle("hovered", m.k === k);
  }
  notes.forEach((n, k) => {
    const card = add(cards, "div", "", "marginCard");
    card.tabIndex = 0;
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", n.title);
    panels.push(card);
    card.dataset.type = n.type;
    card.dataset.level=level(n);
    card.dataset.priority = n.severity;
    const row = add(card, "div", "", "row");
    add(
      row,
      "b",
      String(k + 1).padStart(2, "0") +
        "　" +
        labels(n).join(" / ") +
        " · " +
        ["","需要核对","建议修改","可以优化","值得保留"][level(n)],
    );
    const pages = [
      ...new Set(n.targets.flatMap((v) => v.boxes.map((b) => b.page + 1))),
    ];
    if (sheets.length > 1 || !pages.length)
      add(
        row,
        "small",
        pages.length
          ? "第 " + pages.join("、") + " 页"
          : n.targets.length || n.quote
            ? "待定位"
            : n.page == null
              ? ["D1", "D2", "D3"].includes(n.rule)
                ? "列表正文"
                : "全文"
              : "第 " + (n.page + 1) + " 页",
      );
    add(card, "strong", n.title);
    if (n.review) add(card, "small", n.review, "noteRule");
    if (n.targets.length > 1) {
      const holder =
        n.targets.length > 5 ? add(card, "details", "", "manyRefs") : card;
      if (holder !== card) {
        add(holder, "summary", n.targets.length + " 处原文");
        holder.onclick = (e) => {
          e.stopPropagation();
          select(k, null);
        };
        holder.onkeydown = (e) => e.stopPropagation();
      }
      const list = add(holder, "div", "", "refList");
      list.setAttribute("aria-label", n.targets.length + " 处关联");
      n.targets.forEach((ref, j) => {
        const button = add(
          list,
          "button",
          ref.kind==="block" ? "整段" : ref.exact || sheets.flatMap(s=>s.regions).find(r=>r.id===ref.id)?.text.slice(0,16) || "第 "+((ref.boxes[0]?.page??0)+1)+" 页",
          "refChip",
        );
        button.disabled = !ref.boxes.length;
        button.title = button.disabled
          ? "引文不唯一或已变化"
          : ref.exact || "定位原稿";
        button.onclick = (e) => {
          e.stopPropagation();
          select(k, true, j);
        };
      });
    } else if (n.quote) add(card, "q", n.quote);
    const smallFix = ["case","wording"].includes(n.rule) && n.targets.length===1;
    if(n.body) {
      const reason = add(card,"span",n.body,"proofReason");
      if (report.sourceKind === "pdf" && !n.edit?.draft) {
        const copy = add(card, "button", "复制意见", "copyDraft");
        copy.onclick = async e => {
          e.stopPropagation();
          try { await navigator.clipboard.writeText(n.body); copy.textContent = "已复制"; }
          catch {
            const range = document.createRange();
            range.selectNodeContents(reason);
            const selection = getSelection();
            selection.removeAllRanges();
            selection.addRange(range);
            copy.textContent = "已选中，请手动复制";
          }
        };
      }
    }
    if(n.alternatives?.length) {
      const options=add(card,"div","","advice proofOptions");
      add(options,"small","按实测范围选择写法");
      for(const example of n.alternatives) add(options,"p",example);
    }
    if(n.edit?.draft && !smallFix){
      const box=add(card,"div","","advice proofDraft");
      const plain=s=>s.replace(/\*\*([^*]+)\*\*/g,"$1");
      const {original,draft}=n.edit;
      const text=plain(draft), before=len(plain(original)), after=len(text);

      const sample=add(box,"p");
      draft.split("**").forEach((part,i)=>{
        if(i%2) add(sample,"strong",part);
        else sample.append(part);
      });
      const tools=add(box,"div","","row draftTools");
      box.insertBefore(tools,sample);
      add(tools,"div","我建议改成","draftLabel");
      add(tools,"small",before!==after?before+" 字 → "+after+" 字":plain(original)===text?"只调整加粗":"请核对原意");
      const copy=add(tools,"button","复制","copyDraft");
      copy.setAttribute("aria-label","复制改写");
      copy.onclick=async e=>{
        e.stopPropagation();
        try{await navigator.clipboard.writeText(draft);copy.textContent="已复制"}
        catch{const range=document.createRange();range.selectNodeContents(sample);const selection=getSelection();selection.removeAllRanges();selection.addRange(range);copy.textContent="已选中，请手动复制"}
      };
    }
    if(n.fill){
      const box=add(card,"div","","advice proofFill");
      add(box,"small","参考写法");
      add(box,"p",n.fill);
      add(box,"small","请按真实情况填写括号内的内容。");
    }
    const more = [...(n.details || [])];
    if(n.edit?.action && !n.edit.draft && n.edit.action!==n.body) more.push({body:n.edit.action});
    if(more.length){
      const extra=add(card,"details","","proofMore");
      add(extra,"summary","查看补充意见");
      for(const item of more){
        const line=add(extra,"p","","proofDetail");
        if(item.dimension && item.dimension!==n.dimension) add(line,"em",item.dimension);
        line.append(item.body);
      }
      extra.onclick=e=>e.stopPropagation();
      extra.onkeydown=e=>e.stopPropagation();
      extra.ontoggle=updateWire;
    }

    card.dataset.dimension = dimension(n);
    card.onclick = () => {card.focus({preventScroll:true});select(k,true)};
    card.onmouseenter = () => hover(k);
    card.onmouseleave = () => hover(-1);
  });

  if (!sheets.length)
    add(stack, "p", "截图未生成。请检查字体和图片后重新评测。");
  sheets.forEach((sheet, page) => {
    const caption = add(stack, "div", "", "row pageCaption");
    add(
      caption,
      "small",
      "第 " + (page + 1) + " 页  /  共 " + sheets.length + " 页",
    );
    add(caption, "button", "放大原稿").onclick = () => {
      big.src = sheet.image;
      big.alt = "第 " + (page + 1) + " 页原稿";
      light.showModal();
      light.scrollTop = 0;
    };
    const paper = add(stack, "div", "", "proofPage");
    paper.style.aspectRatio = sheet.width + "/" + sheet.height;
    const img = add(paper, "img");
    img.src = sheet.image;
    img.alt = "简历原稿，第 " + (page + 1) + " 页";

    const layer = svgEl(paper, "svg", {
      class: "inkLayer",
      viewBox: "0 0 1000 1000",
      preserveAspectRatio: "none",
      "aria-hidden": "true",
    });
    notes.forEach((n, k) => {
      const made = new Set();
      n.targets.forEach((target, j) => {
        for (const b of target.boxes) {
          if (b.page !== page) continue;
          const x = b.x * 1000,
            y = b.y * 1000,
            w = b.w * 1000,
            h = b.h * 1000;
          const el = svgEl(layer, "g", {
            class: "ink " + target.kind,
            "data-type": n.type,
            "data-level":level(n),
            "data-priority": n.severity,
            "data-index": k,
            "data-ref": j,
          });
          svgEl(el, "title").textContent = n.title;
          if (target.kind === "block") {
            if(n.margin) el.classList.add("paragraphMark");
            svgEl(el, "path", {
              d: "M" + (x - 3) + " " + y + "h-7v" + h + "h7",
              fill: "none",
              stroke: "currentColor",
              "stroke-width": 2,
              "vector-effect": "non-scaling-stroke",
            });
          } else {
            svgEl(el, "rect", {
              x,
              y,
              width: w,
              height: h,
              rx: 1.8,
              "vector-effect": "non-scaling-stroke",
            });
            if (target.kind === "text") {
              let d = "M" + x + " " + (y + h);
              if (n.rule==="wording" && /^(负责负责|通过通过|实现了实现)$/.test(target.exact) && target.boxes.length===1) {
                const duplicate = 2*w/target.exact.length;
                d="M"+(x+w-duplicate)+" "+(y+h/2)+"h"+duplicate;
              } else if (n.severity === "优先") {
                for (let l = 0; l < w; l += 8) d += "q2 -2 4 0t4 0";
              } else d += "h" + w;
              if(n.fill && !made.has(target.id) && (n.rule!=="C2" || n.fill.includes(target.exact))) svgEl(el,"path",{d:"M"+(x-4)+" "+(y+h+4)+"l4 -5 4 5",stroke:"currentColor",fill:"none","stroke-width":1.5,"vector-effect":"non-scaling-stroke"});
              svgEl(el, "path", {
                d, class:"proofStroke", pathLength:1,
                stroke: "currentColor",
                fill: "none",
                "stroke-width": 1.5,
                "vector-effect": "non-scaling-stroke",
              });
            }
          }
          shapes.push({ el, k, j });
          el.onmouseenter = () => hover(k);
          el.onmouseleave = () => hover(-1);
          el.onclick = (e) => {
            const hits = [
              ...new Set(
                document
                  .elementsFromPoint(e.clientX, e.clientY)
                  .map((v) => v.closest(".ink"))
                  .filter(Boolean),
              ),
            ];
            const picked =
              hits[
                (hits.findIndex(
                  (h) =>
                    +h.dataset.index === selected && +h.dataset.ref === active,
                ) +
                  1) %
                  hits.length
              ] || el;
            select(+picked.dataset.index, false, +picked.dataset.ref);
          };
          if (made.has(target.id)) continue;
          if (n.margin && target.kind!=="block" && n.targets.some(t=>t.kind==="block" && t.boxes.some(box=>box.page===page))) continue;
          made.add(target.id);
          const pin = add(paper, "button", "", "pin");
          pin.dataset.type = n.type;
          pin.dataset.level=level(n);
          pin.dataset.priority = n.severity;
          pin.setAttribute("aria-label", "批注 " + (k + 1) + " " + n.title);
          const left=!!n.margin && target.kind==="block";
          if(left) pin.classList.add("leftProof");
          add(pin, "b", left?n.margin:k+1);
          pin.onclick = () => select(k, false, j);
          pin.onmouseenter = () => hover(k);
          pin.onmouseleave = () => hover(-1);
          markers.push({ el: pin, k, j, page, left, initial: b.y + b.h / 2 });
        }
      });
    });
  });
  function layout() {
    sheets.forEach((_, page) => {
      for (const marker of markers) {
        if (marker.page !== page) continue;
        if (marker.left) { marker.center = marker.initial; continue; }
        const current =
          marker.k === selected && notes[selected].targets[marker.j].id===notes[selected].targets[active]?.id
            ? notes[selected].targets[active]?.boxes.find(
                (b) => b.page === page,
              )
            : null;
        marker.center = current ? current.y + current.h / 2 : marker.initial;
      }
      for(const left of [true,false]) {
      const list = markers
        .filter((m) => m.page === page && m.left===left && !m.el.hidden)
        .sort((a, b) => a.center - b.center);
      if (!list.length) continue;
      const h = list[0].el.parentElement.clientHeight;
      const gap = Math.min(left ? 42 : innerWidth <= 840 ? 22 : 27, h / list.length);
      let y = -gap / 2;
      list.forEach((m, i) => {
        y = Math.min(
          h - (list.length - i - 0.5) * gap,
          Math.max(y + gap, m.center * h),
        );
        m.el.style.top = y + "px";
      });
      }
    });
    updateWire();
  }
  body.addEventListener("keydown",e=>{
    if(e.altKey||e.metaKey||e.ctrlKey||e.shiftKey||e.target.closest("button,select,input,summary,dialog,textarea,[contenteditable=true]"))return;
    if(e.key==="Escape"){select(-1,null);body.focus({preventScroll:true});return}
    if(!visible.length)return;
    if(e.key==="ArrowDown"||e.key==="ArrowUp"){
      const index=visible.indexOf(selected);
      const k=visible[index<0?0:index+(e.key==="ArrowDown"?1:-1)];
      if(k!=null)select(k,true);
    }else if(e.key===" "&&selected>=0&&!done.hidden)done.click();
    else if(e.key==="Enter"&&selected>=0&&editButton&&!editButton.hidden)editButton.click();
    else return;
    e.preventDefault();
    body.focus({preventScroll:true});
  });
  // Only deliberate scrolling over the manuscript follows the reading position.
  let follow=0;
  stack.addEventListener("wheel",()=>{
    clearTimeout(follow);
    if(innerWidth<=840||sort.selectedIndex)return;
    follow=setTimeout(()=>{
      const box=stack.getBoundingClientRect();
      if(box.top>innerHeight*.5||box.bottom<innerHeight*.5||innerWidth<=840||sort.selectedIndex)return;
      const y=innerHeight*.45;
      let nearest=null,dist=Infinity;
      for(const m of markers){
        if(m.el.hidden)continue;
        const top=m.el.getBoundingClientRect().top;
        if(top<90||top>innerHeight)continue;
        if(Math.abs(top-y)<dist){nearest=m;dist=Math.abs(top-y)}
      }
      if(nearest&&nearest.k!==selected)select(nearest.k,null,nearest.j);
    },170);
  },{passive:true});
  body.addEventListener("pointerdown",()=>clearTimeout(follow));
  new ResizeObserver(layout).observe(stack);
  refresh();
}

emphasizeReport(document.querySelector("main"));
if (!reduce && "IntersectionObserver" in window) {
  const observer = new IntersectionObserver((items) => {
    for (const { target, isIntersecting } of items) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      target.classList.remove("awaiting");
      target.classList.add("arrive");
    }
  });
  document
    .querySelectorAll(".scores .gradeLine")
    .forEach((row, i) => row.style.setProperty("--lag", i * 45 + "ms"));
  document
    .querySelectorAll(
      ".comparison,.splitScore,.scores,.radar,h2[data-section],#checks .panel",
    )
    .forEach((el) => {
      if (el.getBoundingClientRect().top >= innerHeight)
        el.classList.add("awaiting");
      observer.observe(el);
    });
}
