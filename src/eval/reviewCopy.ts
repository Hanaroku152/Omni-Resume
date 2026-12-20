import type { Task } from "./scheduler";

export type Tone = "幼师" | "经典" | "mean";
const lines = {
  start: ["一起找找你的闪光点", "让我先读一遍你的简历", "行，让我看看你的实力"],
  JD: ["先看看岗位看重什么", "先读一下岗位要求", "先看看对方到底要什么"],
  M1: ["看看你是怎么解决难题的", "正在细看技术方案", "技术名词先放一边，看看怎么做的"],
  M2: ["看看怎么把成果讲清楚", "正在核对成果和数据", "这些结果，经得起追问吗？"],
  M3: ["看看哪里能更好读", "看看第一眼能读到什么", "重点藏得够不够深？"],
  M4: ["找找能写得更清楚的地方", "看看哪些句子可以更清楚", "看看哪几句能少绕点弯"],
  M5: ["看看哪些经历最对口", "正在比对岗位要求", "换我来筛，会留下哪些经历？"],
  M6: ["找找你在团队里的贡献", "正在梳理你的个人贡献", "团队做的和你做的，分开看"],
  detail: ["看看这段里藏着哪些亮点", "正在逐句读这段经历", "看看这段经历哪里还能写得更准"],
  portfolio:["梳理几段经历之间的联系","在看你的技术主线","看看几段经历有没有重复"],
  conflict:["再核对两处原文","再核对两处原文","两处表述需要再看一眼"],
  strategy:["帮你准备面试","正在整理投递建议","看看面试官会追问什么"],
  synthesis: ["正在整理给你的建议", "把几段经历放在一起看看", "在想哪些话可以说得委婉一点"],
  done: ["看完啦，我们慢慢改", "看完啦，聊聊你的简历", "看完了，准备好接招了吗？"],
} as const;

export function reviewCopy(tone: Tone, tasks: Pick<Task,"id"|"state">[], kinds: string[], again: boolean, slow: boolean, done: boolean) {
  const running = tasks.filter(t=>t.state==="执行中");
  const active = running[0]?.id;
  const section = active?.startsWith("P:") ? Number(active.slice(2)) : -1;
  const key = done ? "done" : active?.startsWith("B:") ? "M1" : section >= 0 ? "detail" :
    active && Object.hasOwn(lines, active) ? active as keyof typeof lines : "start";
  const phase = key==="M3" ? "layout" : (key==="synthesis" || key==="strategy") ? "summary" :
    key==="start" || key==="JD" ? "read" : "inspect";
  const title = lines[key][tone==="幼师"?0:tone==="mean"?2:1];
  const kind = kinds[section];
  const parallel = [...new Set(running.map(t=>t.id.startsWith("B:") ? "经历审阅" :
    t.id.startsWith("P:") ? "原稿批注" : ({
      M3:"排版检查", M5:"岗位匹配", JD:"岗位要求", facts:"事实核对",
      portfolio:"跨经历分析", strategy:"求职建议", synthesis:"综合解读", conflict:"核对矛盾",
    } as Record<string,string>)[t.id]).filter(Boolean))];
  const detail = slow ? (phase==="summary" ? "等得有点久了，跳过综合解读也能看批注" : "还在审阅，可以先切到后台，别关闭这个页面") :
    parallel.length>1 ? "并行处理 · "+parallel.join("、") :
    running.length>1 && parallel.length===1 ? parallel[0]+" · "+running.length+" 组并行" :
    kind==="开源贡献" ? "看看你给社区带来了哪些改动" :
    kind==="工作实践" ? "正在看第 " + kinds.slice(0,section+1).filter(k=>k===kind).length + " 段工作或实习经历" :
    kind==="项目" ? "看看项目里有哪些具体的技术取舍" :
    kind==="科研论文" ? "正在看你的科研经历" :
    key==="M5" ? "对照岗位，找出有实践支撑的能力" : "";
  return {phase, title: again && key==="start" ? "又见面了，看看这次改得怎么样" : title, detail};
}

export function scoreChange(before?: number|null, after?: number|null) {
  if (before == null || after == null) return "";
  const delta = Math.round((after-before)*10)/10;
  return delta===0 ? "与上次同分" : "比上次" + (delta>0?"高 ":"低 ") + Math.abs(delta) + " 分";
}
