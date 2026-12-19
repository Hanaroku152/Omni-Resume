if (report.evaluation) {
  const r = report.evaluation,
    host = $("assessment");
  roleReading(host, r);
  if (r.diff && (r.diff.changed || r.diff.removed)) {
    const diff = add($("manuscript"), "details", "", "change");
    add(
      diff,
      "summary",
      report.run?.previous != null &&
        report.run.previous !== report.score?.total &&
        report.score?.total != null
        ? "复评对比　" +
            report.run.previous +
            " → " +
            report.score.total +
            " 分"
        : "查看复评变化",
    );
    diff.open=true;
    const d = r.diff;
    add(
      diff,
      "p",
      "已通过 " +
        d.reviews.filter((x) => x.status === "已通过").length +
        " 项　仍需修改 " +
        d.reviews.filter((x) => x.status === "仍需修改").length +
        " 项　新增提醒 " +
        d.added.length +
        " 项",
    );

    if (d.before !== r.coverage && d.before != null && r.coverage != null)
      add(diff, "p", "岗位证据覆盖　" + d.before + "% → " + r.coverage + "%");
    add(
      diff,
      "p",
      "新增或改写 " +
        d.changed +
        " 段 · 删除 " +
        d.removed +
        " 段。未再检出不代表一定解决。",
    );
    for (const item of d.reviews || []) {
      const review = add(diff, "details");
      review.open=true;
      add(review, "summary", item.status + "　" + item.title);
      if (item.prior) add(review, "blockquote", "上次 · " + item.prior);
      add(
        review,
        "p",
        item.current ? "本次 · " + item.current : "本次没有可回查的引文。",
      );
    }
    /** @type {[string, string[]][]} */
    const changes = [
      ["新增实践线索", d.newHits],
      ["新增提醒", d.added],
      ["未再检出", d.absent],
    ];
    for (const [title,items] of changes)
      if (items.length) add(diff, "p", title + "：" + items.join("、"));
  }
}
