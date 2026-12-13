import type { Evaluation, Facts } from "./engine";
import { workScore, type WorkRecord } from "./experience";
import { profiles, policy } from "./profiles";
import { grade } from "./grade";

type Item = {
  name: string;
  earned: number;
  max: number;
  parts?: Item[];
  entry?: number;
  work?: WorkRecord;
  advice?: string;
};
type Dimension = { label: string; score: number | null; lines: Item[] };

type Phase = { title: string; steps: string[]; target: number };

export function improvement(d: Dimension, r: Evaluation, f: Facts) {
  const current = d.score;
  if (current == null || current >= 150) return;
  const gap = (p: Item) => p.max > p.earned;
  const plan = (title: string, steps: string[], target = current): Phase => ({
    title,
    steps,
    target: Math.max(current, Math.min(150, Math.round(target))),
  });
  function timeline(day?: Phase, weeks?: Phase, months?: Phase) {
    let last = current!;
    const stages = [day, weeks, months].map((phase) => {
      if (phase) last = Math.max(last, phase.target);
      return {
        title: phase?.title || "",
        steps: phase?.steps || [],
        target: last,
      };
    });
    return { stages, target: last };
  }
  const base = (change: (l: Item) => number) => {
    const max = d.lines.reduce((s, l) => s + l.max, 0);
    return max
      ? (100 *
          d.lines.reduce(
            (s, l) => s + Math.min(l.max, l.earned + change(l)),
            0,
          )) /
          max
      : current;
  };
  const { stage, roles } = r.target;
  const role = roles[0] || "目标岗位";
  const missing = r.abilities
    .filter(
      (a) =>
        a.level < 0.75 &&
        (a.sources.includes("JD 要求") ||
          (a.weight > 0 &&
            a.sources.includes(role) &&
            !a.sources.includes("JD 加分"))),
    )
    .sort(
      (a, b) =>
        Number(b.sources.includes("JD 要求")) -
          Number(a.sources.includes("JD 要求")) || b.weight - a.weight,
    );
  const focus =
    missing
      .slice(0, 3)
      .map((a) => a.name)
      .join("、") ||
    (Object.hasOwn(profiles, role) && profiles[role].slice(0, 2).join("、")) ||
    role + "的核心任务";
  if (d.label === "实习与工作") {
    const jobs = d.lines.flatMap((l) => (l.work ? [l.work] : []));
    const campus = stage.endsWith("实习") || stage === "应届校招";
    const job = jobs.find((j) => !j.owned || !j.measured);
    const day =
      job &&
      plan(job.title, [
        job.owned
          ? "核对已有验收记录，写清改动前后的比较条件和结果。没有记录时保留实际交付物。"
          : "将团队目标与你本人负责的决定、交付物和验收方式分开写，只写实际做过的部分。",
      ]);
    if (
      jobs.some(
        (j) => j.relevant && j.match >= 14 && j.measured && j.owned && j.live,
      )
    )
      return day && timeline(day);
    // Model one relevant delivery at an unspecified employer using the normal stage rules.
    const scenario: WorkRecord = {
      title: role,
      entry: -1,
      type: campus ? "日常实习" : "工作",
      summary: "",
      relevant: true,
      owned: true,
      measured: true,
      live: true,
      platform: undefined,
      team: undefined,
      match: 20,
      depth: 10,
      quality: 40,
      merit: 11 + 6 + 20 + 40,
    };
    const projected = workScore(
      [...jobs, scenario].sort((a, b) => b.merit - a.merit).slice(0, 3),
      stage,
    );
    return timeline(
      day,
      undefined,
      plan(
        "完成一次对口交付",
        [
          (campus
            ? "争取一段" + role + "实习"
            : "在现有团队或转岗后承担" + role + "任务") +
            "，围绕" +
            focus +
            "独立负责一个环节。保留方案选择、实际使用记录和同条件下的量化结果。仅投递或拿到录用通知不计分。",
        ],
        projected,
      ),
    );
  }
  if (d.label === "教育背景") return;
  if (d.label === "岗位匹配" || d.label === "方向覆盖") {
    const parts = d.lines
      .filter((l) => l.name !== "优先条件")
      .flatMap((l) => l.parts || []);
    const selected = parts
      .filter(gap)
      .sort(
        (a, b) =>
          Number(a.earned / a.max >= 0.75) - Number(b.earned / b.max >= 0.75),
      )
      .slice(0, 3);
    if (!selected.length) return;
    const names = selected.map((p) => p.name).join("、");
    const estimate = (level: number) => {
      const score = base((l) =>
        (l.parts || []).reduce(
          (s, p) =>
            s +
            (selected.includes(p) ? Math.max(0, p.max * level - p.earned) : 0),
          0,
        ),
      );
      return d.lines.some(
        (l) =>
          l.name === "必备要求" &&
          l.parts?.some(
            (p) => !selected.includes(p) && p.earned < 0.75 * p.max,
          ),
      )
        ? Math.min(79, score)
        : score;
    };
    return timeline(
      undefined,
      plan(
        role + "实践",
        [
          "围绕「" +
            names +
            "」做一个可演示的任务，逐项展示输入、你的操作和交付结果。仅在技能栏列名不计实践。",
        ],
        estimate(0.75),
      ),
      plan(
        "验证实际效果",
        [
          "将「" +
            names +
            "」用到真实场景，为每项保留基线、验收结果和失败案例，说明哪些变化来自你的工作。",
        ],
        estimate(1),
      ),
    );
  }
  if (d.label === "项目质量") {
    const line = d.lines.find((l) => l.parts?.some(gap));
    if (!line && !missing.length && d.lines.length) return;
    const project = "完成一个" + role + "项目";
    const task =
      "围绕" +
      focus +
      "选择一个具体需求，独立交付可演示的版本。比较两种方案，用同一批案例记录效果和失败条件。";
    const day =
      line &&
      plan(line.name, [
        "用已有材料说明使用者、你负责的环节和已验证的结果。把尚未验证的设想移出成果描述。",
      ]);
    // 3 demand + 3 complexity + 4 trade-off + 3 ownership + 3 tests + 1 trial.
    const best = d.lines[0];
    const withProject = (value: number) => {
      if (!best) return value;
      const existing = (100 * best.earned) / best.max;
      return 0.7 * Math.max(existing, value) + 0.3 * Math.min(existing, value);
    };
    return timeline(
      day,
      plan(project, [task], withProject(85)),
      plan(
        "让实际用户试用",
        [
          "跟踪真实使用情况，针对一类失败场景迭代并复测，保留用户反馈和前后对照。",
        ],
        withProject(90),
      ),
    );
  }
  if (d.label === "科研论文" && current < 80) {
    return timeline(
      undefined,
      plan("复现一个相关结果", [
        "围绕" +
          focus +
          "选一项公开研究，复现基线并保留数据条件、运行记录和误差。单次复现不等同于论文。",
      ]),
      plan(
        "形成独立研究成果",
        [
          "提出一项方法改进，完成对照实验，整理可复现材料和个人贡献，形成与" +
            role +
            "相关的研究报告。未录用时按实际进度标注。",
        ],
        20 + 20 + 20 + 10 + 5,
      ),
    );
  }
  if (d.label === "表达质量") {
    const gaps = d.lines
      .filter((l) => gap(l) && l.advice)
      .sort((a, b) => b.max - b.earned - (a.max - a.earned))
      .slice(0, 3);
    if (!gaps.length) return;
    const steps = gaps.map(
      (l) =>
        (l.entry == null ? "" : "「" + f.entries[l.entry].title + "」") +
        l.advice,
    );
    return timeline(
      plan(
        "按原始记录核对，未做过的内容不写入",
        steps,
        base((l) =>
          gaps.includes(l) &&
          ["具体性", "精炼与可读性", "职责与措辞"].includes(l.name)
            ? l.max - l.earned
            : 0,
        ),
      ),
    );
  }
  if (d.label !== "视觉排版") return;
  const actions = new Map<string, string>();
  const issue = (id: string) =>
    r.checks.find(
      (c) => c.id === id && (c.state === "partial" || c.state === "fail"),
    );
  if (f.stable) {
    if (issue("L1"))
      actions.set(
        "L1",
        "检查「" +
          f.layout[0] +
          "」，调整对应内容的位置，导出后确认没有越界或标题落单。",
      );
    if (issue("D1"))
      actions.set(
        "D1",
        "正文中位字号为 " +
          f.bodyPt +
          " pt。先删减重复背景，再将正文调到至少 " +
          policy.bodyPt +
          " pt，按实际大小检查分页。",
      );
    if (issue("D2"))
      actions.set(
        "D2",
        "正文行高为字号的 " +
          f.lineRatio +
          " 倍。将正文行距调至至少 " +
          policy.minLineRatio +
          " 倍，复查最长段落是否串行。",
      );
    if (issue("D3"))
      actions.set(
        "D3",
        "正文约 " +
          f.boldRatio +
          "% 加粗。先取消背景和工具名称的加粗，只突出个人动作与结果，将加粗比例降至 " +
          policy.maxBold +
          "% 以内。",
      );
    if (issue("L3"))
      actions.set(
        "L3",
        "第 " +
          f.pageFills?.length +
          " 页内容较少。试着将最后一个完整板块移到末页，或精简重复说明后合并，保持正文字号。",
      );
  }
  if (!actions.size) return;
  const checks = r.checks.map((c) =>
    actions.has(c.id) && issue(c.id) === c
      ? { ...c, state: "pass" as const }
      : c,
  );
  const projected = grade({ ...r, checks }).dimensions[5].score;
  return timeline(
    plan("版面调整", [...actions.values()], projected ?? current),
  );
}
