import type { Evaluation, Facts } from "./engine";
import { workScore, type WorkRecord } from "./experience";
import { profiles, policy } from "./profiles";
import { taskGroups } from "./structure";
import { grade } from "./grade";

type Item = {
  name: string;
  earned: number;
  max: number;
  parts?: Item[];
  entry?: number;
  work?: WorkRecord;
  advice?: string;
  quote?: string;
};
type Dimension = { label: string; score: number | null; lines: Item[] };

type Phase = { title: string; steps: string[]; target: number };

export function improvement(d: Dimension, r: Evaluation, f: Facts) {
  const current = d.score;
  const ceiling = ["视觉排版","表达质量","方向覆盖","岗位匹配"].includes(d.label) ? 100 : 150;
  if (current == null || current >= ceiling) return;
  const gap = (p: Item) => p.max > p.earned;
  const plan = (title: string, steps: string[], target = current): Phase => ({
    title,
    steps,
    target: Math.max(current, Math.min(ceiling, Math.round(target))),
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
    return { stages, target: last, skills: [] as string[] };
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
    const relevant = jobs.find(j=>j.relevant && j.owned && j.match >= 14);
    if (relevant) {
      if (relevant.live && relevant.measured) return;
      const entry = f.entries[relevant.entry];
      const topic = entry?.points.find(p=>/回归|重试|修复|测试|联调/.test(p))
        ?.match(/^([^，。；：:]{2,18})[：:]/)?.[1];
      const title = [relevant.title, topic].filter(Boolean).join(" · ");
      return timeline(undefined, plan(title, [relevant.measured
        ? "已有可核对的结果。如果能查到发布记录，可追踪改动后同类问题是否复发。没有线上数据时，保留原有验证条件和结论即可。"
        : "从这项工作中选一个你处理过的问题，找出修复前的复现步骤和修复后的验收记录。"]));
    }
    const job = jobs.find((j) => !j.owned || !j.measured);
    const day =
      job &&
      plan(job.title, [
        job.owned
          ? "核对已有验收记录，写清改动前后的比较条件和结果。没有记录时保留实际交付物。"
          : "将团队目标与你本人负责的决定、交付物和验收方式分开写，只写实际做过的部分。",
      ]);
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
        "独立负责一项与目标岗位相关的任务",
        [
          (campus
            ? "争取一段" + role + "实习"
            : "在现有团队或转岗后承担" + role + "任务") +
            "，围绕" +
            focus +
            "独立负责一个环节。保留方案选择、实际使用记录和同条件下的量化结果。",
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
    // Only a new practice can expand coverage. Verification alone belongs to project quality.
    const selected = parts.filter(p=>p.max>0 && p.earned/p.max < .75)
      .sort((a,b)=>(b.max*.75-b.earned)-(a.max*.75-a.earned)).slice(0,2);
    if (!selected.length) return;
    const examples:Record<string,string> = {
      任务编排:"把多步任务拆成可恢复的步骤，让中断的任务从失败处继续。",
      工具调用:"让助手根据用户意图选择工具，缺少必要参数时先追问。",
      上下文管理:"处理一次多轮对话中的信息更新，让后续回答采用最新约束。",
      效果评测:"为现有助手整理一组真实失败样例，对比改动前后的任务成功率。",
      可靠性:"给已有接口加入重复提交保护，确保超时重试不会重复写入。",
      数据存储:"从慢查询入手，结合执行计划调整索引并对比扫描行数。",
      服务开发:"把现有功能做成可调用的接口，处理参数校验和异常返回。",
    };
    const skills=selected.map(p=>p.name);
    const target=base(l=>(l.parts??[]).reduce((sum,p)=>sum+(selected.includes(p)?p.max*.75-p.earned:0),0));
    const path=timeline(undefined,plan(role+" · 补足岗位实践",skills.map(name=>{
      const ability=r.abilities.find(a=>a.name===name);
      const source=ability?.entry==null ? undefined : f.entries[ability.entry]?.title;
      return "「"+name+"」"+(Object.hasOwn(examples,name)?examples[name]:
        (source?"在「"+source+"」中":"在现有经历中")+"补充一项实际使用这项能力的任务，写清你负责的操作和交付结果。");
    }),target));
    return {...path,skills};
  }
  if (d.label === "项目质量") {
    if (d.lines.length) {
      // A reported latency is not itself a reason to ask for another benchmark.
      for (const project of d.lines) {
        if(project.entry==null || !project.parts) continue;
        const points=f.entries[project.entry].points;
        const design=project.parts.find(p=>p.name==="架构取舍" && gap(p));
        const test=project.parts.find(p=>p.name==="测试验证" && gap(p));
        if(!design && !test) continue;
        const choices:[RegExp, RegExp, string][]=[
          [/弹幕|广播|扇出/, /慢连接|慢客户端|慢消费者|背压/, "让一部分客户端暂停读取，观察发送队列是否堆积、正常用户收消息是否变慢。根据结果决定何时丢弃过期弹幕或断开慢连接。"],
          [/检索|召回|重排/, /召回不足|排序错误|召回失败|重排失败/, "把未命中的问题分成两类：候选里没有正确段落，或有但排名靠后。分别调整召回和排序，再用原题集复测。"],
          [/工具调用|Agent|智能体/i, /重复执行|重复调用|重复提交|重复扣款/, "模拟工具已执行但响应超时的情况，检查重试会不会重复执行，明确哪些操作需要先查询状态。"],
          [/分片上传|断点续传/, /重复分片|重复上传|重复提交/, "在最后一个分片上传后断网，再次提交同一分片，检查文件是否重复合并或损坏。"],
          [/缓存|异步同步/, /乱序|旧值覆盖|版本校验/, "让同一条数据的两次更新逆序到达，检查旧值是否覆盖新值，再决定是否需要版本校验。"],
        ];
        const tasks = taskGroups(points);
        for(const [pattern,covered,task] of choices){
          const group = tasks.find(({lines}) => lines.some(p=>pattern.test(p)) && !lines.some(p=>covered.test(p)));
          const point = group?.lines.find(p=>pattern.test(p));
          if(!point) continue;
          const topic=point.match(/^([^，。；：:]{2,24})[：:]/)?.[1];
          const title=[project.name,topic].filter(Boolean).join(" · ");
          // The outcome is unknown. Do not award design or validation points in advance.
          return timeline(undefined,plan(title,[task]));
        }
      }
      return;
    }
    const listed = f.entries.find((_,i)=>r.kinds[i]==="项目");
    if (listed) return timeline(plan(listed.title, ["用一个具体功能说明它服务谁、你如何实现，以及怎样确认它能正常工作。"]));
    if (!missing.length && r.abilities.some(a=>a.level>=0.75 && a.entry!=null && r.kinds[a.entry]==="工作实践")) return;
    const project = "完成一个" + role + "项目";
    const task =
      "围绕" +
      focus +
      "选择一个具体需求，独立交付可演示的版本。比较两种方案，用同一批案例记录效果和失败条件。";
    return timeline(
      undefined,
      plan(project, [task], 85),
      plan(
        "让实际用户试用",
        [
          "跟踪真实使用情况，针对一类失败场景迭代并复测，保留用户反馈和前后对照。",
        ],
        90,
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
    // A concrete finding supersedes generic STAR advice on the same sentence.
    const steps = gaps.filter(l=>l.name!=="STAR 叙事" || !l.quote ||
      !gaps.some(other=>other!==l && other.entry===l.entry && other.quote===l.quote)).map(
      (l) =>
        (l.entry == null ? "" : "「" + [f.entries[l.entry].title,l.quote?.match(/^([^，。；：:]{2,18})[：:]/)?.[1]].filter(Boolean).join(" · ") + "」") +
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
