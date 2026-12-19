import {dimensionOf,type DimensionId} from "./domain/dimensions";
import { entryEvidence, trackFor } from "./practice";
import type { Evaluation, Facts } from "./engine";
import {workScore} from "./experience";
import {projectedDelivery} from "./simulation";
import { type WorkRecord } from "./experience";
import { profiles, policy } from "./profiles";
import { taskGroups } from "./structure";
import { scanLoad } from "./scanLoad";
import { visualScore } from "./visualScore";

type Item = {
  name: string;
  earned: number;
  max: number;
  parts?: Item[];
  entry?: number;
  work?: WorkRecord;
  tradeGain?: number;
  repairShare?: number;
  advice?: string;
  quote?: string;
};
type Dimension = { id?: DimensionId; label: string; score: number | null; lines: Item[] };

type Phase = { title: string; steps: string[]; target: number };

export function improvement(d: Dimension, r: Evaluation, f: Facts, allowPlacement = true, summerPlacement = false) {
  const current = d.score;
  const ceiling = ["visual","writing","matching"].includes(dimensionOf(d) ?? "") ? 100 : 150;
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
    return { stages, target: last, skills: [] as string[], verifiedSkill: undefined as string | undefined };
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
        a.level < 0.75 && !(a.language && roles.length) &&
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
  if (dimensionOf(d) === "experience") {
    const jobs = d.lines.flatMap((l) => (l.work ? [l.work] : []));
    const campus = stage.endsWith("实习") || stage === "应届校招";
    const relevant = jobs.find(j=>j.relevant && j.owned && j.match >= 14);
    const active = jobs.find(j=>j.ongoing && j.relevant && j.owned && j.match>=14 && (!j.live || !j.measured));
    if (active) {
      const gain = (active.live ? 0 : 7) + (active.measured ? 0 : 4);
      const next = jobs.map(j=>j!==active ? j : {...j,live:true, measured:true,
        quality:j.quality+gain,merit:Math.min(100,j.merit+gain)}).sort((a,b)=>b.merit-a.merit);
      return timeline(undefined,plan(active.title,[trackFor(role)?.trial ?? "整理验收条件和可复核的对照结果。"]),
        plan("深化当前实习",["跟进当前任务上线，在相同条件下验证改动前后的差异。"],workScore(next,stage)));
    }
    if (summerPlacement && allowPlacement && campus && roles[0]) {
      const projected = projectedDelivery(jobs,stage,role,true);
      if (projected > current) return timeline(undefined,undefined,plan("暑期实习",[
        "先投暑期岗，不必在投递前再赶一段日常实习。优先看能独立负责"+role+"核心任务的团队。",
        trackFor(role)?.trial ?? "保留任务验收记录和同条件下的对比结果。",
        "争取把一项新任务从方案做到上线，并跟进实际效果。"
      ],projected));
    }
    if (relevant) {
      const projected = campus && allowPlacement && roles[0]
        ? projectedDelivery(jobs, stage, role, true) : current;
      const months = projected > current ? plan("完成对口实习", [
        "争取独立负责一项上线任务，在相同条件下比较改动前后的结果。"
      ], projected) : undefined;
      if (relevant.live && relevant.measured && relevant.depth>0) return months && timeline(undefined, undefined, months);
      const entry = f.entries[relevant.entry];
      const proof = entry && entryEvidence(entry,role).best;
      if(proof?.track && !proof.verified) return timeline(undefined,plan(relevant.title,[proof.track.trial]),months);
      const topic = entry?.points.find(p=>/回归|重试|修复|测试|联调/.test(p))
        ?.match(/^([^，。；：:]{2,18})[：:]/)?.[1];
      const title = [relevant.title, topic].filter(Boolean).join(" · ");
      return timeline(undefined, plan(title, [relevant.measured
        ? "用已有回归用例复盘一次故障，说明触发条件、修复方案和验证边界。未跟踪线上表现时，不把测试结果写成线上收益。"
        : "从这项工作中选一个你处理过的问题，找出修复前的复现步骤和修复后的验收记录。"]), months);
    }
    const job = jobs.find((j) => !j.owned || !j.measured);
    const day =
      job &&
      plan(job.title, [
        job.owned
          ? "核对已有验收记录，写清改动前后的比较条件和结果。没有记录时保留实际交付物。"
          : "将团队目标与你本人负责的决定、交付物和验收方式分开写，只写实际做过的部分。",
      ]);
    if (!allowPlacement) return day ? timeline(day) : undefined;
    const projected = projectedDelivery(jobs,stage,role,campus);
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
  if (dimensionOf(d) === "education") return;
  if (dimensionOf(d) === "matching") {
    const parts = d.lines
      .filter((l) => l.name !== "优先条件")
      .flatMap((l) => l.parts || []);
    // Only a new practice can expand coverage. Verification alone belongs to project quality.
    const selected = parts.filter(p=>p.max>0 && p.earned/p.max < .75)
      .sort((a,b)=>(b.max*.75-b.earned)-(a.max*.75-a.earned)).slice(0,2);
    // Project a verified outcome only for a specific existing application.
    const applications = r.abilities.filter(a => a.level === .75 && a.entry != null && a.excerpt &&
      parts.some(p => p.name === a.name && p.max > 0 && p.earned >= .75 * p.max && p.earned < p.max))
      .sort((a,b) => b.weight - a.weight);
    const applied=applications[0];
    if (!selected.length && !applied) return;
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
    const target = (verify: boolean) => base(l => (l.parts ?? []).reduce((sum,p) => {
      if (verify && p.name === applied?.name) return sum + p.max - p.earned;
      return sum + (selected.includes(p) ? p.max * .75 - p.earned : 0);
    },0));
    const weeks = selected.length ? plan(role+" · 补足岗位实践",skills.map(name=>{
      const ability=r.abilities.find(a=>a.name===name);
      const source=ability?.entry==null ? undefined : f.entries[ability.entry]?.title;
      return "「"+name+"」"+(Object.hasOwn(examples,name)?examples[name]:
        (source?"在「"+source+"」中":"在现有经历中")+"补充一项实际使用这项能力的任务，写清你负责的操作和交付结果。");
    }),target(false)) : undefined;
    const months = applied && plan("验证「" + applied.name + "」的实际效果", [
      "回到「" + f.entries[applied.entry!].title + "」中的“" + applied.excerpt +
      "”，"+(trackFor(role)?.trial ?? "固定输入和验收标准，对照改动前后的表现。")+"只有取得可复核的结果并写明验证条件，才按「应用与结果」估算。",
    ],target(true));
    // With no new skill to build, verifying an existing implementation can
    // happen in weeks. Do not count the same result again in the last phase.
    const early = !weeks && applied?.corroborated;
    const next = early && applications.find(a=>a.name!==applied.name && a.entry!==applied.entry);
    const later = next ? plan("在另一段经历验证「"+next.name+"」",[
      "以「"+f.entries[next.entry!].title+"」为例，"+(trackFor(role)?.trial ?? "固定输入和验收标准，保留对照结果。"),
      "为这次改动单独记录测试结果。"
    ],base(l=>(l.parts??[]).reduce((n,p)=>n+([applied.name,next.name].includes(p.name)?p.max-p.earned:0),0))) : undefined;
    return {...timeline(undefined,early ? months : weeks,early ? later : months), skills, verifiedSkill: applied?.name};
  }
  if (dimensionOf(d) === "project") {
    if (d.lines.length) {
      // A reported latency is not itself a reason to ask for another benchmark.
      for (const project of d.lines) {
        if(project.entry==null || !project.parts) continue;
        const points=f.entries[project.entry].points;
        const design=project.parts.find(p=>p.name==="架构取舍" && gap(p));
        const test=project.parts.find(p=>p.name==="测试验证" && gap(p));
        if(!design && !test && !project.parts.some(p=>p.name==='技术难度' && gap(p))) continue;
        const choices:[RegExp, RegExp, string][]=[
          [/弹幕|广播|扇出/, /慢连接|慢客户端|慢消费者|背压/, "让一部分客户端暂停读取，观察发送队列是否堆积、正常用户收消息是否变慢。根据结果决定何时丢弃过期弹幕或断开慢连接。"],
          [/检索|召回|重排/, /召回不足|排序错误|召回失败|重排失败/, "把未命中的问题分成两类：候选里没有正确段落，或有但排名靠后。分别调整召回和排序，用原题集回归，再用未参与调试的独立题集复测。"],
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
          const depth = project.parts.find(p=>p.name==="技术难度");
          const proof = entryEvidence(f.entries[project.entry],role).best;
          // A missing validation can be earned by running the experiment;
          // don't also award design points for the same change.
          const validationGain = proof?.mechanism && !proof.verified && depth
            ? Math.max(0,depth.max * (proof.trade ? 1 : .8) - depth.earned) : 0;
          const delta = project.tradeGain || validationGain;
          if (!delta) return timeline(undefined,plan(title,[task]));
          const total = project.parts.reduce((s,p) => s + p.max, 0);
          const weight = project.max / d.lines.reduce((s,l) => s + l.max, 0);
          const gain = 100 * weight * delta / total;
          return timeline(undefined,plan(title,[
            task,
            "在相同条件下比较两种方案，记录各自的代价。预估以能用实测结果解释方案取舍为前提。",
          ],current + gain));
        }
        const proof=entryEvidence(f.entries[project.entry],role).best;
        if(proof?.track && !proof.verified) return timeline(undefined,plan(project.name,[proof.track.trial]));
      }
      return;
    }
    const upstream=f.entries.find((_,i)=>r.kinds[i]==="开源贡献");
    if(upstream) return timeline(plan(upstream.title,["选一项你亲自完成的修改，写清触发条件、实现和如何验证。未合并的改动标明当前状态。"]));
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
      plan(project, [task], Math.min(60,current+12)),
      plan(
        "让实际用户试用",
        [
          "跟踪真实使用情况，针对一类失败场景迭代并复测，保留用户反馈和前后对照。",
        ],
        Math.min(75,current+22),
      ),
    );
  }
  if (dimensionOf(d) === "research" && current < 80) {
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
  if (dimensionOf(d) === "writing") {
    const gaps = d.lines
      .filter((l) => gap(l) && l.advice)
      .sort((a, b) => b.max - b.earned - (a.max - a.earned))
      .slice(0, 3);
    if (!gaps.length) return;
    // A concrete finding supersedes generic STAR advice on the same sentence.
    const actionable = gaps.filter(l=>l.name!=="STAR 叙事" || !l.quote ||
      !gaps.some(other=>other!==l && other.entry===l.entry && other.quote===l.quote));
    const steps = actionable.map(
      (l) =>
        (l.entry == null ? "" : "「" + [f.entries[l.entry].title,l.quote?.match(/^([^，。；：:]{2,18})[：:]/)?.[1]].filter(Boolean).join(" · ") + "」") +
        l.advice,
    );
    return timeline(
      plan(
        "按原始记录核对，未做过的内容不写入",
        steps,
        base((l) =>
          actionable.includes(l)
            ? l.max * (l.repairShare ?? 0)
            : 0,
        ),
      ),
    );
  }
  if (dimensionOf(d) !== "visual") return;
  const actions = new Map<string, string>();
  const measuredScan = scanLoad(f);
  if (measuredScan?.smallType) actions.set("body","适当放大正文字号，检查长段换行和末页留白。");
  if (measuredScan?.dense) actions.set("leading","略增多行正文行距，检查标题与段落是否仍在同一页。");
  if (measuredScan?.emphasis) actions.set("emphasis","减少连续加粗，每个要点优先突出一个关键结果。重新预览后检查阅读顺序。");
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
    if (issue("D1")) actions.delete("body");
    if (issue("D2")) actions.delete("leading");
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
    if (issue("D3")) {
      actions.delete("emphasis");
      actions.set(
        "D3",
        "正文约 " +
          f.boldRatio +
          "% 加粗。先取消背景和工具名称的加粗，只突出个人动作与结果，将加粗比例降至 " +
          policy.maxBold +
          "% 以内。",
      );
    }
    if (issue("L3"))
      actions.set(
        "L3",
        "第 " +
          f.pageFills?.length +
          " 页内容较少。试着将最后一个完整板块移到末页，或精简重复说明后合并，保持正文字号。",
      );
  }
  const visual = visualScore(r.checks, f);
  for(const finding of f.visualFacts??[]) if(finding.loss && !actions.has("geometry-"+finding.id)) actions.set("geometry-"+finding.id,"第 "+finding.page+" 页："+finding.note);
  for (const [i, item] of visual.reasons.filter(x=>x.counted).entries())
    actions.set("page-"+i, "第 "+item.page+" 页："+item.note);
  if (measuredScan?.load) actions.set("density","拆分连续长段，把每条的关键结果放在开头。");
  for (const id of ["D4","D5","D6","D7","D8","D9"]) {
    const check = issue(id);
    if (check) actions.set(id,check.note);
  }
  if (!actions.size) return;
  const checks = r.checks.map((c) =>
    actions.has(c.id) && issue(c.id) === c
      ? { ...c, state: "pass" as const }
      : c,
  );
  const projected = visualScore(checks, {
    ...f, boldRatio: measuredScan?.emphasis ? 20 : f.boldRatio,
    bodyPt: measuredScan?.smallType ? 9.5 : f.bodyPt,
    lineRatio: measuredScan?.dense ? 1.4 : f.lineRatio,
  }).score;
  return timeline(
    plan("版面调整", [...actions.values()], projected ?? current),
  );
}
