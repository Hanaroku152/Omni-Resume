function honorPoints(m) {
  return m.earned ? "附加分 +" + m.earned + " 分" : "已获得";
}
function mountHonors(scene, dimensions, extra, select) {
  const medals = (extra?.lines || []).map((m) => ({
    ...m,
    count: m.occurrences?.length || 1,
    category: m.symbol,
    basis: m.reason,
    score: honorPoints(m),
    dimension:
      m.symbol === "school"
        ? "education"
        : m.symbol === "work"
          ? "experience"
          : undefined,
  }));
  if (!medals.length) return;
  const tray = add(scene, "div", "", "awards");
  tray.setAttribute("role", "group");
  tray.setAttribute("aria-label", "已获得的勋章");
  const dialog = add(document.body, "dialog", "", "honor");
  dialog.setAttribute("aria-labelledby", "honorTitle");
  dialog.setAttribute("aria-describedby", "honorBasis");
  const returnToReport = () => {
    dialog.close();
    const rect = scene.getBoundingClientRect();
    if (rect.top < 0 || rect.bottom > innerHeight)
      scene.scrollIntoView({block:"center",behavior:"instant"});
  };
  const open = (m) => {
    dialog.replaceChildren();
    dialog.scrollTop = 0;
    const i = medals.indexOf(m);
    add(dialog, "div").innerHTML = honorIcon("detail", m.rare, m.symbol, undefined, m.count);
    add(dialog, "h2", m.name).id = "honorTitle";
    add(dialog, "small", (m.rare ? "稀有勋章 · " : "") + m.score);
    if (m.count > 1) {
      add(dialog, "p", m.symbol==="code" ? "来自 "+m.count+" 个仓库。" : "共获得 " + m.count + " 次。").id = "honorBasis";
      const list = add(dialog, "ol", "", "honorSources");
      for (const reason of m.occurrences) add(list, "li", reason);
    } else add(dialog, "p", m.basis).id = "honorBasis";
    const target =
      !m.dimension &&
      [...document.querySelectorAll(".bonusCategory")].find(
        (el) => el instanceof HTMLElement && el.dataset.bonus === m.category && el.dataset.tier === String(!!m.rare),
      );
    const dim = dimensions.findIndex((d) => d.id === m.dimension);
    if (target || dim >= 0)
      add(
        dialog,
        "button",
        target ? "查看加分依据" : "查看对应经历",
        "locateHonor",
      ).onclick = () => {
        dialog.close();
        if (dim >= 0) select(dim);
        const el =
          target ||
          document.querySelector(
            m.symbol === "school"
              ? ".educationFacts"
              : '.experienceReview[data-entry="' + m.entry + '"]',
          ) ||
          document.querySelector(".insight");
        if (!(el instanceof HTMLElement)) return;
        el.tabIndex = -1;
        el.focus({ preventScroll: true });
        el.scrollIntoView({
          block: "center",
          behavior: reduce ? "instant" : "smooth",
        });
      };
    const back = add(dialog, "button", "返回报告");
    back.onclick = returnToReport;
    const close = add(dialog, "button", "×", "close");
    close.setAttribute("aria-label", "关闭");
    close.onclick = back.onclick;
    if (medals.length > 5)
      add(dialog, "button", "查看全部勋章", "nextHonor").onclick = showAll;
    if (!dialog.open) dialog.showModal();
    back.focus({ preventScroll: true });
  };
  function showAll() {
    dialog.replaceChildren();
    add(dialog, "h2", "全部勋章").id = "honorTitle";
    add(dialog, "p", "附加分 +" + extra.earned + (extra.earned === 12 ? "（已满）" : "")).id = "honorBasis";
    for (const m of medals) {
      const b = add(
        dialog,
        "button",
        m.name + (m.count > 1 ? " ×" + m.count : "") + (!m.earned?"":" · +" + m.earned + " 分"),
        "medalRow",
      );
      b.insertAdjacentHTML(
        "afterbegin",
        honorIcon("all" + m.symbol, m.rare, m.symbol),
      );
      b.onclick = () => open(m);
    }
    const close = add(dialog, "button", "返回报告");
    close.onclick = returnToReport;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    dialog.querySelector("button").focus({ preventScroll: true });
  }
  medals.slice(0, 5).forEach((m, i) => {
    const btn = add(tray, "button");
    btn.innerHTML = honorIcon(i, m.rare, m.symbol, undefined, m.count);
    if (m.count > 1) btn.setAttribute("aria-label", m.name + " ×" + m.count);
    btn.append(m.name);
    btn.style.animationDelay = i * 0.1 + "s";
    btn.title = (m.occurrences?.join("\n") || m.basis) + " " + m.score;
    btn.setAttribute("aria-haspopup", "dialog");
    btn.onclick = () => open(m);
  });
  if (medals.length > 5)
    add(
      tray,
      "button",
      "查看全部 " + medals.length + " 枚勋章",
      "moreHonor",
    ).onclick = showAll;
}
