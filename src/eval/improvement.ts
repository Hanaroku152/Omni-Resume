import type { Evaluation, Facts } from "./engine";
import { policy } from "./profiles";
import { grade } from "./grade";

type Item = {
  name: string;
  earned: number;
  max: number;
  parts?: Item[];
  entry?: number;
};
type Dimension = { label: string; score: number | null; lines: Item[] };

// Only recover identified rubric gaps. Do not assume new distinction-level evidence.
export function improvement(d: Dimension, r: Evaluation, f: Facts) {
  const current = d.score;
  if (current == null || current >= 150) return;
  const gap = (p: Item) => p.max > p.earned;
  const plan = (title: string, steps: string[], target = current) => ({
    title,
    steps,
    target: Math.max(current, Math.min(150, Math.round(target))),
  });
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
  if (d.label === "实习与工作") {
    if (!d.lines.length && stage !== "首次实习") {
      const campus = stage === "应届校招" || stage.endsWith("实习");
      return plan("需要新增经历", [
        campus
          ? "优先投递与" +
            role +
            "相关、能参与实际交付的实习。完成后写清你负责的任务、交付物和验收结果。"
          : "梳理与" +
            role +
            "相关的工作，选一项由你负责的交付，写明职责范围、使用方和结果。",
        "实际职责和成果明确后再评估这一项。",
      ]);
    }
    const job = d.lines.find((l) =>
      l.parts?.some((p) => p.name === "个人贡献" && gap(p)),
    );
    if (job)
      return plan(job.name, [
        "把团队目标和你负责的环节分开写。标明你独立做了哪个决定、交付给谁，以及对方如何验收。",
      ]);
  }
  if (d.label === "教育背景") return;
  if (d.label === "岗位匹配") {
    const must = d.lines.find((l) => l.name === "必备要求");
    const gaps =
      must?.parts?.filter((p) => p.max && p.earned / p.max < 0.75) || [];
    const missing = gaps[0];
    if (missing && must)
      return plan(
        "岗位要求 · " + missing.name,
        [
          "从实际经历中选一个使用「" +
            missing.name +
            "」的任务，写出使用场景、你的操作和交付物。若还没用过，先完成该任务再写入简历。",
        ],
        Math.min(
          gaps.length > 1 ? 79 : 100,
          base((l) => (l === must ? 0.75 * missing.max - missing.earned : 0)),
        ),
      );
  }
  if (d.label === "项目质量") {
    const tasks: Record<string, string> = {
      实际需求:
        "开头交代谁在什么场景遇到了什么问题，以及原来的办法哪里不够用。",
      测试验证:
        "选一个典型任务，在相同条件下对比改动前后的结果。注明样本范围和验收标准，只有实测过的数字才写进简历。",
      架构取舍:
        "选一次方案调整，写出原方案受什么限制、替代方案改善了什么，以及付出的代价。",
      独立完成度:
        "区分团队已有成果与你负责的部分，点明你独立完成的关键步骤和交付物。",
      使用价值:
        "找一位实际使用者试用，记录具体任务、是否完成和遇到的问题。将真实反馈与测试结果分开写。",
    };
    for (const line of d.lines) {
      const parts = line.parts || [];
      const selected = Object.keys(tasks)
        .map((k) => parts.find((p) => p.name === k && gap(p)))
        .filter((p): p is Item => !!p)
        .slice(0, 2);
      if (!selected.length) continue;
      const gain = selected.reduce((s, p) => s + p.max - p.earned, 0);
      return plan(
        line.name,
        selected.map((p) => tasks[p.name]),
        base((l) => (l === line ? (gain * l.max) / 20 : 0)),
      );
    }
    if (!d.lines.length)
      return plan("积累项目经历", [
        "围绕" +
          role +
          "选一个能展示的任务，保留需求、你做的关键决定和可复查的交付结果。完成后再评估项目质量。",
      ]);
  }
  if (d.label === "专业深度") {
    const line = d.lines.find((l) => gap(l) && l.earned > 0);
    if (line)
      return plan(
        line.name,
        [
          "挑一个实际做过的决定，比较原方案与备选方案。用同一组案例说明新方案在哪些条件下更好，在哪些情况下仍会失败。",
        ],
        base((l) => (l === line ? l.max - l.earned : 0)),
      );
  }
  if (d.label === "科研论文" && d.lines.some(gap))
    return plan("研究贡献", [
      "选一项研究，把你负责的部分、对照方法和实验结论放在一起。按实际状态区分投稿、录用和发表。",
    ]);
  const visual = d.label === "视觉排版";
  if (!visual && d.label !== "表达质量") return;
  const actions = new Map<string, string>();
  const issue = (id: string) =>
    r.checks.find(
      (c) => c.id === id && (c.state === "partial" || c.state === "fail"),
    );
  const longest = f.entries
    .flatMap((e) => e.points.map((p) => ({ p, e })))
    .sort((a, b) => b.p.length - a.p.length)[0];
  const location = longest
    ? [longest.e.title, longest.p.match(/^([^：:。]{2,24})[：:]/)?.[1]]
        .filter(Boolean)
        .join(" · ")
    : "";
  if (visual && f.stable) {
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
  } else if (!visual && issue("L2") && longest) {
    actions.set(
      "L2",
      "从「" +
        location +
        "」这条 " +
        longest.p.length +
        " 字符的描述开始。第一条写个人交付与结果，第二条写关键做法。逐条检查其余长段，每条控制在 " +
        policy.longLine +
        " 个字符内。",
    );
  }
  if (!actions.size) return;
  const checks = r.checks.map((c) =>
    actions.has(c.id) && issue(c.id) === c
      ? { ...c, state: "pass" as const }
      : c,
  );
  const projected = grade({ ...r, checks }).dimensions[visual ? 5 : 4].score;
  return plan(
    visual ? "版面调整" : "精简长段落",
    [...actions.values()],
    projected ?? current,
  );
}
