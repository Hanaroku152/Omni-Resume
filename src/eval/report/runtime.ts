import type { ReportViewModel } from "../reportView";
type Score = NonNullable<ReportViewModel["score"]>;
type Group = Score["groups"][number];
type Dimension = Group & {
  score: number;
  futureOnly: boolean;
  sourceIndex: number;
  readingKind: string;
};

const readingKinds = {
  experience: "工作实践",
  project: "项目",
  education: "教育背景",
  research: "科研论文",
  matching: "岗位匹配",
  writing: "表达质量",
  visual: "视觉排版",
} as const;

export function visibleDimensions(score: Score): Dimension[] {
  return score.groups.flatMap((group, sourceIndex) =>
    group.score == null && !(group.id === "experience" && group.plan?.target)
      ? []
      : [
          {
            ...group,
            score: group.score ?? 0,
            futureOnly: group.score == null,
            sourceIndex,
            label: group.id === "matching" ? "方向匹配度" : group.label,
            readingKind: group.id ? readingKinds[group.id] : group.label,
          },
        ],
  );
}

export function renderScores(
  parent: HTMLElement,
  dimensions: Dimension[],
  select: (i: number) => void,
) {
  const numbers = document.createElement("div");
  numbers.className = "scores";
  parent.append(numbers);
  dimensions.forEach((d, i) => {
    const row = document.createElement("button");
    row.className = "gradeLine";
    const label = document.createElement("span");
    label.textContent = d.label;
    const value = document.createElement("b");
    value.textContent = d.futureOnly ? "—" : String(d.score);
    row.append(label, value);
    numbers.append(row);
    if (d.score > 100) row.classList.add("beyond");
    const target = d.plan?.target;
    row.setAttribute(
      "aria-label",
      d.label +
        " " +
        (d.futureOnly ? "暂未计分" : d.score + " 分") +
        (target != null && target > d.score
          ? "，改进后预计 " + target + " 分"
          : ""),
    );
    row.onclick = () => select(i);
    row.onkeydown = (e) => {
      const offsets: Record<string, number> = {
        ArrowRight: 1,
        ArrowLeft: -1,
        Home: -i,
        End: dimensions.length - 1 - i,
      };
      if (!Object.hasOwn(offsets, e.key)) return;
      e.preventDefault();
      const next =
        numbers.children[
          (i + offsets[e.key] + dimensions.length) % dimensions.length
        ];
      if (next instanceof HTMLButtonElement) {
        next.focus();
        next.click();
      }
    };
  });
  return numbers;
}
