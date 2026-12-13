if (report.score) {
  const { groups, total, extra } = report.score;
  const dimensions = groups.filter((d) => d.score != null);
  const ev = report.evaluation;
  const cover = add($("scorehead"), "div", "", "folio");
  $("scorehead").prepend(cover);
  const intro = add(cover, "div", "", "brief");
  const roles =
    ev.target.roles.join(" × ") ||
    (ev.target.needs.length ? "自定义岗位" : "通用简历");
  const metaLine = add(intro, "div", "", "coverMeta");
  add(
    metaLine,
    "small",
    [ev.target.stage, roles, ev.target.tone || "经典"].join(" · "),
  );
  renderCover(intro, metaLine, ev);
  if(ev.localLayout) add(metaLine,"small","排版含本地检查，视觉审阅未覆盖全部页面");

  const heading = document.querySelector("#overview h1");
  heading.innerHTML = "简历<span>评测</span>报告";
  intro.firstElementChild.after(heading);
  $("overview").prepend(cover);
  $("overview").classList.add("illustrated");
  const run = report.run;
  const hero = add($("scorehead"), "article", "", "scoreHero");
  $("scorehead").prepend(hero);
  interview($("interview"), ev);
  const scene = add(cover, "div", "", "scoreScene");
  intro.after(scene);
  scene.innerHTML = `<svg class="art" viewBox="0 0 480 400" aria-hidden="true" fill="none">
  <g class="orbit">
  <circle cx="240" cy="200" r="181" stroke="#cbd3dd"/>
  <circle cx="240" cy="200" r="148" fill="#fae4a9"/>
  <path d="M95 58h14m-7-7v14M380 339h14m-7-7v14" stroke="#617590" stroke-width="1.6"/>
  <path fill="#eab540" d="m407 109 4 13 13 4-13 4-4 13-4-13-13-4 13-4zM63 232l3 9 9 3-9 3-3 9-3-9-9-3 9-3z"/>
  </g>
  <g class="sheetsArt">
  <g transform="rotate(12 240 200)" stroke-width="2">
  <rect x="145" y="64" width="215" height="264" rx="19" fill="#fff" stroke="#243956"/>
  <path d="M310 85h29m-23 11h23M323 251h16m-16 11h16m-16 11h10" stroke="#a5b1c4" stroke-linecap="round" stroke-width="4"/>
  </g>
  <g transform="rotate(-9 240 200)">
  <rect x="119" y="74" width="209" height="242" rx="16" fill="#f0b83c" stroke="#203451" stroke-width="2"/>
  <rect x="112" y="67" width="209" height="242" rx="16" fill="#fff" stroke="#203451" stroke-width="2"/>
  <path d="M134 90h61m-61 13h102M134 126h26m-26 12h26m-26 12h26m-26 12h26" stroke="#b4c0d0" stroke-width="5" stroke-linecap="round"/>
  <path d="M144 53v35a9 9 0 0 0 18 0V55a14 14 0 0 0-28 0v12" stroke="#213855" stroke-width="4" stroke-linecap="round"/>
  </g></g>
  <g class="pencil" stroke="#1d304c" stroke-width="2.4" stroke-linejoin="round" transform="translate(377 182) rotate(31)">
  <path d="M0 0h24v129l-12 28L0 129z" fill="#fff4da"/>
  <path d="M0 0h24v129l-6-4-6 4-6-4-6 4z" fill="#f3be46"/>
  <path d="M7 18v102" stroke="white" stroke-width="3"/>
  <path d="M0 6q0-7 7-7h10q7 0 7 7v14H0z" fill="#fff"/>
  <path d="M8 147h8l-4 10zM0 13h24v8H0z" fill="#1d304c"/></g></svg>`;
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
    add(splitScore, "p", "审阅尚未完成或可用信息不足，暂不显示总分。");
  const numbers = add(hero, "div", "", "scores");
  dimensions.forEach((d, i) => {
    const row = add(numbers, "button", "", "gradeLine");
    add(row, "span", d.label);
    add(row, "b", d.score);
    if (d.score > 100) row.classList.add("beyond");
    row.setAttribute(
      "aria-label",
      d.label + " " + d.score + " 分，满分 150 分" + (d.plan?.target > d.score ? "，改进后预计 " + d.plan.target + " 分" : ""),
    );
    row.onclick = () => selectDimension(i);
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
  const showGoal = total != null && dimensions.some(d=>d.plan);
  let phase = 0;
  const peak = Math.max(100, ...targets);
  const pad = Math.ceil((peak - 100) * 0.96);
  svg.setAttribute(
    "viewBox",
    [-pad, -42 - pad, 390 + 2 * pad, 364 + 2 * pad].join(" "),
  );
  svg.setAttribute("aria-label", "能力雷达图，基准 100 分，满分 150 分");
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
    xy(i, d.score == null ? 0 : d.score * 0.96),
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
  let lastIndex;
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

    insight.replaceChildren();
    const content = add(insight, "div", "", "dimensionPage");
    renderCompetition(content, d);
    const score = series[phase][index];
    const badge = add(content.querySelector("h3"),"span",score,"currentValue");
    if (score > 100) badge.classList.add("highValue");
    add(badge,"small"," / 150");
    const kind = ({实习与工作:"工作实践",项目质量:"项目",方向覆盖:"岗位匹配"})[d.label] || d.label;
    const suggestion = ev.readings?.find(r=>r.kind===kind)?.recommendation;
    if (phase) {
      const next = add(content,"section","","nextStep");
      content.querySelector("h3").after(next);
      next.style.setProperty("--phase",colors[phase]);
      const heading = add(next,"strong",phase===1?"当天调整后":horizons[phase]+"后预估");
      add(heading,"span",score > d.score ? "当前 "+d.score+" → "+score+"（累计 +"+(score-d.score)+"）" : "维持 "+score+" 分");
      const action = d.plan?.stages[phase-1];
      if (action?.steps.length) {
        add(next,"b",action.title);
        for (const text of action.steps) add(next,"p",text);
      } else {
        const later = d.plan?.stages.findIndex((p,i)=>i>=phase && p.target>score);
        const previous=d.plan?.stages.slice(0,phase-1).findLast(p=>p.steps.length);
        const reason = score > d.score ? (d.label==="视觉排版"?"完成当天的排版调整后，预计分数保持不变。增删经历时，留意正文大小和分页。":previous ? "完成「"+previous.title+"」后，预计本阶段保持这一水平。" : "前期调整的效果延续到本阶段。")
          : d.label==="教育背景" ? "仅按已列出的教育经历评估，未假设获得新学位。"
          : d.label==="实习与工作" ? "这一项需要真实岗位中的相关交付，修改措辞或完成个人项目不会直接加分。"
          : later>=0 ? "需要完成"+horizons[later+1]+"阶段的「"+d.plan.stages[later].title+"」后再评估。"
          : "现有材料不足以预估这一阶段的额外提升。";
        add(next,"p",reason);
      }
      const basis=add(next,"small",d.label==="视觉排版"?"当前简历 · 排版实测":"当前简历 · 评分依据");
      basis.className="basisLabel";
    } else if (suggestion && kind !== "教育背景") {
      add(add(content,"section","","nextStep"),"p",suggestion);
    }
    emphasizeReport(content);
    if (dir && !reduce && content.animate) {
      Array.from(
        content.querySelectorAll("h3,.readingPoint,.scoreReason>p"),
      ).forEach((el, i) =>
        el.animate(
          [
            { opacity: 0, transform: "translateX(" + dir * 12 + "px)" },
            { opacity: 1, transform: "none" },
          ],
          {
            duration: 310,
            delay: i * 44,
            easing: "cubic-bezier(.2,.75,.2,1)",
            fill: "backwards",
          },
        ),
      );
    }
  }
  if (extra && total != null) {
    const bonus = add(hero, "aside", "", "bonusSummary");
    renderCompetition(bonus, extra);
    const head = bonus.querySelector("h3");
    add(head, "b", extra.score + " / 50");
    add(head, "span", "综合加分 +" + extra.earned);
    const detail = add(head,"small","当前基础分 " + report.score.core + "，综合评分 " + total + "。");

    if (report.score.raw > total) detail.append("存在阻断项，综合评分上限为 65。");
  }
  if (showGoal) {
    const panel = add(radar,"div","","timePanel");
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

    const shape = plotGroup.querySelector("polygon");
    const dots = plotGroup.querySelectorAll("circle");
    let animation;
    let position = 0;
    const valuesText = [...numbers.children].map(btn=>btn.querySelector("b"));
    function update(next) {
      phase = next;
      const forecast = report.score.scenarios[phase];
      const gain = Math.round((forecast.total-total)*10)/10;
      panel.style.setProperty("--phase",colors[phase]);

      summary.replaceChildren();
      add(summary,"span",phase ? (phase===1?"当天调整后预计":horizons[phase]+"后预计") : "当前综合分");
      add(summary,"b",forecast.total+" / 112");
      if (phase) add(summary,"span",gain ? "+"+gain : "持平");
      input.setAttribute("aria-valuetext",horizons[phase]+"，"+forecast.total+" 分");
      [...labels.children].forEach((btn,i)=>btn.setAttribute("aria-pressed",String(i===phase)));
      segments.forEach(({label,bar,max,indices})=>{
        const earned = Math.round(indices.reduce((s,i)=>s+forecast.earned[i],0)*10)/10;
        label.textContent = earned+" / "+max;
        bar.style.width = (100*earned/max)+"%";
      });
      if (reference) reference.setAttribute("visibility",phase?"visible":"hidden");
      if (shape) shape.setAttribute("stroke",colors[phase]);
      const values = series[phase];

      values.forEach((n,i)=>{
        const btn = numbers.children[i];
        const delta = n - dimensions[i].score;
        btn.classList.toggle("beyond",n>100);

        const name = dimensions[i].label+" "+(phase?"预计 ":"")+n+" 分，满分 150 分"+(delta?"，提升 "+delta+" 分":"");
        btn.setAttribute("aria-label",name);
        dots[i].querySelector("title").textContent = name;
        dots[i].setAttribute("fill",n>100?"#df9d1c":colors[phase]);
      });
      if(lastIndex!=null) selectDimension(lastIndex,true);
    }
    function paint(value) {
      position = value;
      panel.style.setProperty("--progress",value*100/3+"%");
      const left = Math.min(2,Math.floor(value));
      const fraction = value-left;
      series[left].forEach((start,i)=>{
        const n = start+(series[left+1][i]-start)*fraction;
        const [x,y] = pts[i] = xy(i,n*.96);
        const rounded = Math.round(n);
        const delta = rounded-dimensions[i].score;
        if(valuesText[i].textContent!==String(rounded)) valuesText[i].textContent = rounded;
        const gain = delta ? "+"+delta : "";
        if(valuesText[i].dataset.gain!==gain) valuesText[i].dataset.gain = gain;
        dots[i].setAttribute("cx",x);
        dots[i].setAttribute("cy",y);
        if(i===lastIndex) halo.style.transform = "translate("+x+"px,"+y+"px)";
      });
      if(shape) shape.setAttribute("points",pts.map(p=>p.join(",")).join(" "));
    }
    function snap(target) {
      cancelAnimationFrame(animation);
      radar.classList.add("timeDragging");
      const from = position;
      const start = performance.now();
      const duration = 115+Math.abs(target-from)*45;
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
    input.onpointerdown = ()=>{cancelAnimationFrame(animation); radar.classList.add("timeDragging");};
    input.oninput = ()=>{
      cancelAnimationFrame(animation);
      animation=requestAnimationFrame(()=>{
        const value=input.valueAsNumber;
        if(phase!==Math.round(value)) update(Math.round(value));
        paint(value);
      });
    };
    input.onchange = ()=>snap(Math.round(input.valueAsNumber));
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
  const modes = add(head, "div", "", "switch");
  const body = add(host, "div", "", "proofGrid");
  const stack = add(body, "div", "", "sheets");
  const side = add(body, "aside", "", "marginNotes");
  const top = add(side, "div", "", "row");
  add(top, "h3", "审阅意见 · " + notes.length);
  const live = add(top, "small", "", "position");
  live.setAttribute("aria-live", "polite");
  const liveEditor =
    location.protocol === "blob:" && typeof BroadcastChannel !== "undefined"
      ? new BroadcastChannel(location.href.split("#")[0])
      : null;
  const cards = add(side, "div", "", "noteList");
  const controls = add(side, "div", "", "row noteControl");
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
    const marker = markers.find(
      (m) =>
        m.k === selected &&
        m.page === notes[selected]?.targets[active]?.boxes[0]?.page,
    );
    const card = panels[selected];
    path.removeAttribute("d");
    if (!marker || !card || innerWidth <= 840 || host.dataset.view !== "0")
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
    const x = a.right - g.left,
      y = a.top + a.height / 2 - g.top,
      u = b.left - g.left,
      v = Math.max(clip.top, Math.min(b.top + 26, clip.bottom)) - g.top;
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
  const filters = add(side, "div", "", "reviewFilters");
  cards.before(filters);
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
    el.onchange = refresh;
    return el;
  }
  const priority = picker(
      "级别",
      notes.map((n) => n.severity),
    ),
    dim = picker("维度", notes.flatMap(labels)),
    status = picker("状态", ["待处理", "已核对"]);
  for (const option of Array.from(dim.options).slice(1)) {
    const label = option.value;
    option.value = label;
    option.textContent =
      label + " · " + notes.filter((n) => labels(n).includes(label)).length;
  }
  const empty = add(cards, "p", "当前筛选下没有批注。");
  let editButton;
  if (liveEditor) {
    editButton = add(side, "button", "在编辑器中修改", "editOrigin");
    let timer;
    editButton.onclick = () => {
      liveEditor.postMessage({ index: selected, target: active });
      editButton.textContent = "正在定位…";
      clearTimeout(timer);
      timer = setTimeout(
        () => (editButton.textContent = "编辑器未响应，重新定位"),
        3000,
      );
    };
    liveEditor.onmessage = (e) => {
      clearTimeout(timer);
      editButton.textContent = e.data?.ok
        ? "已定位，请切回编辑器"
        : "原文或文档已变化，请复评";
    };
  }
  const done = add(controls, "button", "标为已核对");
  controls.insertBefore(done, next);
  done.onclick = () => {
    if (selected < 0) return;
    if (resolved.has(selected)) resolved.delete(selected);
    else resolved.add(selected);
    refresh();
  };
  function refresh() {
    visible = notes
      .map((_, k) => k)
      .filter(
        (k) =>
          (!priority.selectedIndex || priority.value === notes[k].severity) &&
          (!dim.selectedIndex || labels(notes[k]).includes(dim.value)) &&
          (!status.selectedIndex ||
            resolved.has(k) === (status.selectedIndex === 2)),
      );
    panels.forEach((p, k) => {
      p.hidden = !visible.includes(k);
      p.classList.toggle("reviewed", resolved.has(k));
    });
    markers.forEach((m) => (m.el.hidden = !visible.includes(m.k)));
    shapes.forEach(
      (m) => (m.el.style.display = visible.includes(m.k) ? "" : "none"),
    );
    empty.hidden = visible.length > 0;
    top.querySelector("h3").textContent =
      (dim.selectedIndex ? dim.value : "审阅意见") + " · " + visible.length;
    controls.hidden = !empty.hidden;
    select(visible.includes(selected) ? selected : (visible[0] ?? -1), null);
  }
  function mode(i) {
    Array.from(modes.children).forEach((el, k) => {
      el.classList.toggle("on", k === i);
      el.setAttribute("aria-pressed", String(k === i));
    });
    host.dataset.view = String(i);
    updateWire();
  }
  ["批注", "纯原稿", "密度"].forEach(
    (text, i) => (add(modes, "button", text).onclick = () => mode(i)),
  );
  mode(0);
  function select(i, fromCard, t) {
    if (i >= 0 && !visible.includes(i)) {
      priority.selectedIndex = dim.selectedIndex = status.selectedIndex = 0;
      refresh();
    }
    if (!reduce && fromCard !== null && (i !== selected || t !== active)) {
      path.animate([{ strokeDasharray: "0 1" }, { strokeDasharray: "1 1" }], {
        duration: 420,
        easing: "ease-out",
      });
    }
    selected = i;
    active =
      t ?? Math.max(0, notes[i]?.targets.findIndex((v) => v.boxes.length) ?? 0);
    if (editButton) {
      const anchor = notes[i]?.targets[active];
      editButton.hidden = !anchor?.id || !anchor.boxes.length;
      editButton.textContent = "在编辑器中修改";
    }
    const pos = visible.indexOf(i);
    live.textContent = pos + 1 + " / " + visible.length;
    panels.forEach((p, k) => {
      p.classList.toggle("chosen", i === k);
      p.setAttribute("aria-current", String(i === k));
      p.querySelectorAll(".refChip").forEach((chip, j) =>
        chip.classList.toggle("current", i === k && active === j),
      );
    });
    for (const m of [...markers, ...shapes]) {
      m.el.classList.toggle("chosen", m.k === i);
      m.el.classList.toggle("current", m.k === i && m.j === active);
    }
    layout();
    if (i < 0) return;
    prev.disabled = pos === 0;
    next.disabled = pos === visible.length - 1;
    done.textContent = resolved.has(i) ? "撤销核对" : "标为已核对";
    cards.scrollTo({
      top: panels[i].offsetTop - 6,
      behavior: reduce ? "instant" : "smooth",
    });
    if (fromCard) {
      mode(0);
      const hit = shapes.find((m) => m.k === i && m.j === active);
      const dest = hit?.el ?? side;
      const bounds = dest.getBoundingClientRect();
      if (bounds.top < 80 || bounds.bottom > innerHeight - 12)
        dest.scrollIntoView({ block: "center" });
    } else if (fromCard === false && innerWidth <= 840)
      side.scrollIntoView({ block: "start" });
  }
  prev.onclick = () => select(visible[visible.indexOf(selected) - 1], true);
  next.onclick = () => select(visible[visible.indexOf(selected) + 1], true);
  function hover(k) {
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
    card.dataset.priority = n.severity;
    const row = add(card, "div", "", "row");
    add(
      row,
      "b",
      String(k + 1).padStart(2, "0") +
        "　" +
        labels(n).join(" / ") +
        " · " +
        n.type,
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
          ref.exact || "位置 " + (j + 1),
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
    if(n.body!==n.edit?.action) add(card, "span", n.body);

    if(n.edit){
      const box=add(card,"div","","advice");
      add(box,"small","修改建议");
      add(box,"p",n.edit.action);
      if(n.edit.original!==n.quote){add(box,"small","原文");add(box,"p",n.edit.original);}
      if(n.edit.draft){
        add(box,"small","参考改写 · 请核对原意");
        add(box,"p",n.edit.draft);
      }
    } else noteHelp(card,n);
    card.dataset.dimension = dimension(n);
    card.onclick = () => select(k, true);
    card.onkeydown = (e) => {
      if (e.target === card && ["Enter", " "].includes(e.key)) {
        e.preventDefault();
        card.click();
      }
    };
    card.onmouseenter = () => hover(k);
    card.onmouseleave = () => hover(-1);
  });

  const rankedNotes=notes.map((n,i)=>({n,i,rank:n.severity==="优先"?0:n.edit?1+n.edit.order:/^(L3|D1|L2)$/.test(n.rule)?5:/^(C|M5)/.test(n.rule)?6:7}))
    .filter(({n})=>n.type!=="亮点"&&n.severity!=="参考").sort((a,b)=>a.rank-b.rank);
  const chosen=new Set();
  const priorities=rankedNotes.filter(({n})=>{
    const group=n.edit?"edit"+n.edit.order:/^(L2|D1|D2|L3)$/.test(n.rule)?"layout":n.dimension||n.rule||n.title;
    if(chosen.has(group))return false;
    chosen.add(group);return true;
  }).slice(0,3);
  if(priorities.length){
    const list=add($("overview"),"section","","firstEdits");
    add(list,"h3","本次优先修改");
    priorities.forEach(({n,i},j)=>{
      const button=add(list,"button");
      add(button,"b","0"+(j+1));
      add(button,"span",n.edit?.action||n.title);
      add(button,"small","查看批注 →");
      button.onclick=()=>{select(i,true);panels[i].focus({preventScroll:true});if(innerWidth<=840)side.scrollIntoView({block:"start"})};
    });
  }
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

    for (const r of sheet.regions) {
      const bounds = {
        left: r.x * 100 + "%",
        top: r.y * 100 + "%",
        width: r.w * 100 + "%",
        height: r.h * 100 + "%",
      };
      const heat = add(paper, "div", "", "heat");
      Object.assign(heat.style, bounds);
      heat.style.opacity = String(
        Math.min(0.78, r.text.length / Math.max(1, r.w * r.h * 5000)),
      );
    }
    const layer = svgEl(paper, "svg", {
      class: "inkLayer",
      viewBox: "0 0 1000 1000",
      preserveAspectRatio: "none",
      "aria-hidden": "true",
    });
    notes.forEach((n, k) => {
      let made = false;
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
            "data-priority": n.severity,
            "data-index": k,
            "data-ref": j,
          });
          svgEl(el, "title").textContent = n.title;
          if (target.kind === "block") {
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
              if (n.severity === "优先") {
                for (let l = 0; l < w; l += 8) d += "q2 -2 4 0t4 0";
              } else d += "h" + w;
              svgEl(el, "path", {
                d,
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
          if (made) continue;
          made = true;
          const pin = add(paper, "button", "", "pin");
          pin.dataset.type = n.type;
          pin.dataset.priority = n.severity;
          pin.setAttribute("aria-label", "批注 " + (k + 1) + " " + n.title);
          add(pin, "b", k + 1);
          pin.onclick = () => select(k, false, j);
          pin.onmouseenter = () => hover(k);
          pin.onmouseleave = () => hover(-1);
          markers.push({ el: pin, k, j, page, initial: b.y + b.h / 2 });
        }
      });
    });
  });
  function layout() {
    sheets.forEach((_, page) => {
      for (const marker of markers) {
        if (marker.page !== page) continue;
        const current =
          marker.k === selected
            ? notes[selected].targets[active]?.boxes.find(
                (b) => b.page === page,
              )
            : null;
        marker.center = current ? current.y + current.h / 2 : marker.initial;
      }
      const list = markers
        .filter((m) => m.page === page && !m.el.hidden)
        .sort((a, b) => a.center - b.center);
      if (!list.length) return;
      const h = list[0].el.parentElement.clientHeight;
      const gap = Math.min(innerWidth <= 840 ? 22 : 27, h / list.length);
      let y = -gap / 2;
      list.forEach((m, i) => {
        y = Math.min(
          h - (list.length - i - 0.5) * gap,
          Math.max(y + gap, m.center * h),
        );
        m.el.style.top = y + "px";
      });
    });
    updateWire();
  }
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
      ".comparison,.splitScore,.scores,.radar,.interview,h2[data-section],#checks .panel",
    )
    .forEach((el) => {
      if (el.getBoundingClientRect().top >= innerHeight)
        el.classList.add("awaiting");
      observer.observe(el);
    });
}
