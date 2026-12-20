import {afterPractice,practiceIdeas} from "./alignment";
import {dimensionOf,type DimensionId} from "./domain/dimensions";
import { entryEvidence, trackFor } from "./practice";
import type { Evaluation, Facts } from "./engine";
import {directWork,workScore} from "./experience";
import {projectedDelivery} from "./simulation";
import { type WorkRecord } from "./experience";
import { profiles } from "./profiles";
import { taskGroups } from "./structure";
import { visualScore } from "./visualScore";

type Item = {
  name: string;
  earned: number;
  max: number;
  parts?: Item[];
  entry?: number;
  work?: WorkRecord;
  repairPoints?: number;
  advice?: string;
  quote?: string;
};
type Dimension = { id?: DimensionId; label: string; score: number | null; lines: Item[] };

type Phase = { title: string; steps: string[]; target: number };

export function improvement(d: Dimension, r: Evaluation, f: Facts, allowPlacement = true, summerPlacement = false,
  projectAfter?: (entry:number, channel:"design"|"validation",point?:number)=>number) {
  const current = d.score ?? (dimensionOf(d)==="experience" && allowPlacement &&
    ["暑期实习","日常实习"].includes(r.target.stage) && r.target.roles[0] ? 0 : null);
  const ceiling = ["visual","writing","matching"].includes(dimensionOf(d) ?? "") ? 100 : 150;
  if (current == null || current >= ceiling) return;
  const gap = (p: Item) => p.max > p.earned;
  const plan = (title: string, steps: string[], target = current): Phase => ({
    title,
    steps,
    target: Math.max(current, Math.min(ceiling, Math.round(target))),
  });
  function timeline(day?: Phase, weeks?: Phase, months?: Phase, entry?:number) {
    let last = current!;
    const stages = [day, weeks, months].map((phase) => {
      if (phase) last = Math.max(last, phase.target);
      return {
        title: phase?.title || "",
        steps: phase?.steps || [],
        target: last,
      };
    });
    return { stages, entry, target: last, skills: [] as string[], verifiedSkill: undefined as string | undefined };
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
    const relevant = jobs.find(j=>directWork(j) && j.owned);
    const active = jobs.find(j=>j.ongoing && directWork(j) && j.owned && !j.integrated);
    if (active) {
      const gain = Math.max(0,12-(active.output ?? 0));
      const improve = (merit:number)=>Math.min(100, merit+Math.round(gain*4/3));
      const next = jobs.map(j=>j!==active ? j : {...j,delivered:true, measured:true,
        output:(active.output ?? 0)+gain, quality:j.quality+gain,merit:improve(j.merit),
        reviewed:j.reviewed && {...j.reviewed,merit:improve(j.reviewed.merit)}}).sort((a,b)=>b.merit-a.merit);
      return timeline(undefined,plan(active.title,[trackFor(role)?.trial ?? "整理验收条件和可复核的对照结果。"]),
        plan(campus ? "深化当前实习" : "推进当前工作",["跟进当前任务验收，在相同条件下验证改动前后的差异。"],workScore(next,stage)));
    }
    if (summerPlacement && allowPlacement && campus && roles[0]) {
      const projected = projectedDelivery(jobs,stage,role,!!relevant);
      if (projected > current) return timeline(undefined,undefined,plan("暑期实习",[
        "先投暑期岗，不必在投递前再赶一段日常实习。优先看能独立负责"+role+"核心任务的团队。",
        trackFor(role)?.trial ?? "保留任务验收记录和同条件下的对比结果。",
        "争取把一项新任务从方案做到验收，并跟进实际效果。"
      ],projected));
    }
    if (relevant) {
      const projected = campus && allowPlacement && roles[0]
        ? projectedDelivery(jobs, stage, role, true) : current;
      const months = projected > current ? plan("完成对口实习", [
        "争取独立负责一项核心任务，保留验收记录和同条件对照结果。"
      ], projected) : undefined;
      if (relevant.integrated && relevant.depth>0) return months && timeline(undefined, undefined, months);
      const entry = f.entries[relevant.entry];
      const proof = entry && entryEvidence(entry,role).best;
      const track = trackFor(role) ?? proof?.track;
      if(track && !proof?.verified) return timeline(undefined,plan(relevant.title,[track.trial]),months);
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
    if (!campus || !allowPlacement || !roles[0]) return day ? timeline(day) : undefined;
    const projected = projectedDelivery(jobs,stage,role,false);
    return timeline(
      day,
      undefined,
      plan(
        "完成一项对口实习任务",
        [
          "若实习期间能独立完成一项" + role + "任务，保留验收记录和同条件下的对照结果。",
          trackFor(role)?.trial ?? "围绕"+focus+"记录实现、取舍和实际结果。",
        ],
        projected,
      ),
    );
  }
  if (dimensionOf(d) === "education") return;
  if (dimensionOf(d) === "matching") {
    const currentRole=r.directions[0];
    if(currentRole?.abilities.some(a=>a.scoped)||currentRole?.byJD){
      const items=currentRole.abilities;
      const direct=items.filter(a=>a.level>=.75);
      // A missing specialty is never a gap in itself. Prefer an explicit
      // responsibility, then a transferable skill over starting from scratch.
      const priority=(a:typeof items[number])=>Number(a.sources.includes("JD 要求"))*4+Number(a.duty)*2+a.level;
      const candidates=items.filter(a=>a.level<.75 && !a.language &&
        (a.sources.includes("JD 要求") || a.level>=.5 || direct.length<2))
        .sort((a,b)=>priority(b)-priority(a));
      const missing=candidates.find(a=>(afterPractice(items,[a.name])??0)>current);
      const skills=missing?[missing.name]:[];
      const projected=afterPractice(items,skills)??current;
      const idea=Object.hasOwn(practiceIdeas,role)?practiceIdeas[role]:"说明这项任务的限制、你做的选择和交付结果。";
      const source=missing?.entry!=null?f.entries[missing.entry]?.title:undefined;
      const weeks=missing && plan(role+" · "+missing.name,[
        source && missing.level===.5 ? "「"+source+"」有可迁移的经验。请在目标场景中实际完成一次「"+missing.name+"」任务。"
        : "如果已有「"+missing.name+"」相关实践，补上本人负责的具体步骤。否则先完成一项对口任务。",
        missing.sources.includes("JD 要求")?"对照职位要求说明你处理的问题、操作和交付结果。":idea
      ],projected);
      const deeper=weeks ? undefined : direct.filter(a=>a.level<.9 && a.entry!=null && a.excerpt &&
        a.scoped && !a.language && a.sources.includes(role))
        .sort((a,b)=>priority(b)-priority(a))
        .find(a=>(afterPractice(items,skills,a.name)??0)>projected);
      if(!weeks && !deeper)return;
      const months=deeper && plan("深入「"+deeper.name+"」",[
        "从「"+f.entries[deeper.entry!].title+"」中的“"+deeper.excerpt+"”出发，独立处理一项更复杂的约束，说明方案取舍和实际结果。",
        trackFor(role)?.trial ?? idea
      ],afterPractice(items,skills,deeper.name)??projected);
      return {...timeline(undefined,weeks,months),skills,verifiedSkill:deeper?.name};
    }
    const parts = d.lines
      .filter((l) => l.name !== "优先条件")
      .flatMap((l) => l.parts || []);
    // Only a new practice can expand coverage. Verification alone belongs to project quality.
    const selected = parts.filter(p=>p.max>0 && p.earned/p.max < .75)
      .sort((a,b)=>(b.max*.75-b.earned)-(a.max*.75-a.earned)).slice(0,1);
    // Project a verified outcome only for a specific existing application.
    const applications = r.abilities.filter(a => a.level === .75 && a.entry != null && a.excerpt &&
      parts.some(p => p.name === a.name && p.max > 0 && p.earned >= .75 * p.max && p.earned < p.max))
      .sort((a,b) => b.weight - a.weight);
    const applied=selected.length ? undefined : applications[0];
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
    return {...timeline(undefined,early ? months : weeks,early ? undefined : months), skills, verifiedSkill: applied?.name};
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
          const channel = test && test.earned < test.max*.85 ? "validation" : "design";
          const next = projectAfter?.(project.entry,channel,points.indexOf(point)) ?? current;
          return timeline(undefined,plan(title,[
            task,
            "在相同条件下比较两种方案，记录各自的代价。保留能复测的步骤和结果。",
          ],next),undefined,project.entry);
        }
        const method=project.parts.find(p=>p.name==="技术难度")?.quote;
        const proof=entryEvidence(f.entries[project.entry],role).tasks.find(t=>points[t.index]===method);
        const track=proof?.track ?? trackFor(role);
        if (track && test && test.earned<test.max*.85 && project.parts.some(p=>p.name==="技术难度" && p.earned>0))
          return timeline(undefined,plan(project.name,[track.trial],projectAfter?.(project.entry,"validation")),undefined,project.entry);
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
      plan(project, [trackFor(role)?.trial ?? task]),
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
        current,
      ),
    );
  }
  if (dimensionOf(d) === "writing") {
    const gaps = d.lines
      .filter((l) => gap(l) && l.advice)
      .sort((a, b) => b.max - b.earned - (a.max - a.earned))
      .slice(0, 3);
    if (!gaps.length) return;
    const actionable = gaps.filter((l,i)=>
      !gaps.slice(0,i).some(other=>other.entry===l.entry && other.quote===l.quote));
    const steps = actionable.map(l => {
      if (l.entry == null) return l.advice!;
      const entry = f.entries[l.entry];
      const matches = l.quote ? entry.points.filter(p => p.includes(l.quote!)) : [];
      const point = matches.length === 1 ? matches[0] : l.quote;
      const topic = point?.replace(/\*\*/g, "").match(/^([^，。；：:]{2,18})[：:]/)?.[1];
      return "「" + [entry.title, topic].filter(Boolean).join(" · ") + "」" + l.advice;
    });
    return timeline(
      plan(
        "先改最影响理解的几句",
        steps,
        // Use the original axis delta, not rounded contribution weights.
        current + Math.floor(actionable.reduce((sum,l)=>sum+(l.repairPoints??0),0)),
      ),
    );
  }
  if (dimensionOf(d) !== "visual") return;
  const visual = visualScore(r.checks, f);
  const actions=new Set<string>();
  const parts=visual.lines.flatMap(l=>l.parts)
    .filter(p=>p.earned!=null && p.earned<p.max)
    .sort((a,b)=>Number(b.level==="严重")-Number(a.level==="严重") || b.max-b.earned!-(a.max-a.earned!));
  const fixes:Partial<Record<typeof parts[number]["id"],string>>={
    size:"稍微放大正文字号，再按实际大小检查分页。",
    leading:"增加多行正文的行距，复查最长的段落是否串行。",
    bold:"减少连续加粗，优先突出关键动作或结果。",
    balance:"调整末页内容分布，确认标题和正文在同一页。",
    clip:"把越界内容移回纸张内，导出后复查页面边缘。",
    overlap:"拉开被遮挡的文字，检查相邻行能否完整阅读。",
    assets:"检查缺失的图片或图标，重新导出确认。",
    orphan:"把落单的标题或末行与正文排在同一页。",
    density:"精简重复说明，给相邻段落留出间隔。",
    margin:"加宽正文与纸张边缘之间的留白。",
    contrast:"加深正文与背景的明暗差，按实际大小检查。",
    secondary:"提高日期等辅助信息的辨识度。",
    cluster:"拆开连续长段，复查换行和分页。",
    length:"拆开连续长段，复查换行和分页。",
  };
  const selected=new Set<string>();
  for(const p of parts){
    const model=visual.reasons.find(x=>x.counted && p.note.includes(x.note));
    actions.add(model ? p.note : fixes[p.id] ?? p.note);
    selected.add(p.id);
    if(actions.size===3)break;
  }
  if(!actions.size)return;
  // Simulate only named, measurable repairs. Leave image feedback and
  // unmeasured strengths untouched until a fresh page is reviewed.
  const repair=(id:string)=>selected.has(id);
  const projected=visualScore(r.checks,{
    ...f,
    bodyPt:repair("size") && f.bodyPt!=null ? Math.max(9.5,f.bodyPt) : f.bodyPt,
    lineRatio:repair("leading") && f.lineRatio!=null ? Math.max(1.4,f.lineRatio) : f.lineRatio,
    boldRatio:repair("bold") && f.boldRatio!=null ? Math.min(20,f.boldRatio) : f.boldRatio,
  },selected).score;
  return timeline(
    plan("版面调整", [...actions.values()], projected ?? current),
  );
}
