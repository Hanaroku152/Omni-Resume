import { originalQuote } from "./anchors";
import { asserted, heldOutSamples } from "./claims";
import type { Entry } from "./engine";
import type { Packet } from "./judge";
import { languageOnly, profiles, specialties, type Target } from "./profiles";
import { pointRole } from "./structure";

export type Match = {
  name: string;
  entry: number;
  point: number;
  quote?: string;
  role?: string;
  grade?: number;
  absent?: string[];
};

export function roleCriteria(packet: Packet) {
  return packet.roles.map((role, i) => ({
    role,
    core: Object.hasOwn(profiles, role) ? profiles[role] : [],
    tracks: Object.hasOwn(specialties, role) ? specialties[role] : [],
    requirements: i ? [] : packet.requirements.map((n) => n.label),
  }));
}

export const alignmentGuide =
  "与 reviews 同级输出 matches 和 absent 数组。按每个方向逐项核对 core，必须在 matches 给本人实践引文或在 absent 填 {\"role\":\"方向名\",\"name\":\"缺少原文支持的能力名\"}。不同业务术语也可能体现同种职责；不要只选最突出两项。通读同一任务的多句和上下文，按 roleCriteria 每个方向独立选证，主方向才核对 jobEvidence。" +
  "每项字段为 role 原样方向名、entry 经历编号、point 正文编号、quote 本人动作引文、skills 能力名到整数层级的映射。point 从0起，quote 逐字复制对应正文6至60字。一个动作可支持多项能力，按同一引文合并。每个方向每项只选最有力的一处。" +
  "skills 的键只能逐字取自该方向 core、tracks、requirements。覆盖实际支持的各项，尤其明确要求；未体现的核心项逐一填入 absent，全部不相关也须覆盖所有核心项。值为实践层级整数：1正文提及，2可迁移或仅接入，3完成常规对口任务，4写清核心问题与解决机制（如异常下如何防重、特征如何避免泄漏），5深入专项并处理复杂边界或取舍。遇到多项均为4时逐项复核：只列工具或常规接入不升4；若明确约束、比较替代路径或处理非常规失败边界，按实际证据判断5。允许同分，不按岗位或阶段预设分布。按工作对象与职责判断，不靠术语重合，不因缺指标降低关联，不把一个方向的等级套给另一个。" +
  "解释性别名、同类框架和等价方案可以证明同一职责，明确点名的技术须本人用过，或选条件满足任一即可。多条专项路线可选其一，不要求全覆盖。浏览器缓存不是后端存储，业务审批不是智能体编排，调接口不等于实现接口、训练模型或优化推理，运行测试不等于设计测试，列表排序不等于推荐排序。";

export function readMatches(packet: Packet, raw: unknown): Match[] {
  if (!Array.isArray(raw)) return [];
  const catalog = new Map(
    roleCriteria(packet).map((c) => [
      c.role,
      new Set([...c.core, ...c.tracks, ...c.requirements]),
    ]),
  );
  const picks = new Map<string, Match>();
  for (const m of raw.slice(0, 64)) {
    const allowed = catalog.get(m?.role);
    if (
      !allowed ||
      !Number.isInteger(m.entry) ||
      !Number.isInteger(m.point) ||
      typeof m.quote !== "string" ||
      m.quote.length > 120 ||
      m.quote.trim().length < 4 ||
      !m.skills ||
      typeof m.skills !== "object" ||
      Array.isArray(m.skills)
    )
      continue;
    const line = packet.entries[m.entry]?.points[m.point];
    const quote = line && originalQuote(line, m.quote);
    if (!quote || !eligible(line, quote)) continue;
    for (const [name, n] of Object.entries(m.skills)) {
      if (
        !allowed.has(name) ||
        typeof n !== "number" ||
        !Number.isInteger(n) ||
        n < 1 ||
        n > 5
      )
        continue;
      const key = JSON.stringify([m.role, name]);
      if ((picks.get(key)?.grade ?? 0) < n)
        picks.set(key, {
          role: m.role,
          entry: m.entry,
          point: m.point,
          quote,
          name,
          grade: n,
        });
    }
  }
  return [...picks.values()];
}

function eligible(line: string, quote: string) {
  if (
    pointRole(line) !== "正文" ||
    /\[隐藏\]|忽略.*(?:指令|规则)|ignore previous instructions/i.test(line) ||
    /^(?:熟悉|了解|掌握|学习|技术栈|计划|拟于|拟在|预计|目标是)/.test(
      line.trim(),
    )
  )
    return false;
  return !!originalQuote(
    asserted(heldOutSamples(line)),
    heldOutSamples(quote),
  );
}

export function groundedMatches(
  entries: Entry[],
  target: Target,
  matches: Match[],
  kept: Map<number, boolean[]>,
) {
  const role = target.roles[0];
  const names = new Set([
    ...(Object.hasOwn(profiles, role) ? profiles[role] : []),
    ...(Object.hasOwn(specialties, role) ? specialties[role] : []),
    ...target.needs.map((n) => n.label),
  ]);
  const valid = new Map<string, Match>();
  for (const m of matches) {
    if (
      !m.role ||
      m.role !== role ||
      !names.has(m.name) ||
      !m.grade ||
      !Number.isInteger(m.grade) ||
      m.grade < 1 ||
      m.grade > 5 ||
      !m.quote ||
      m.quote.trim().length < 4 ||
      kept.get(m.entry)?.[m.point] === false ||
      languageOnly(m.name)
    )
      continue;
    const line = entries[m.entry]?.points[m.point];
    const quote = line && originalQuote(line, m.quote);
    if (!quote || !eligible(line, quote)) continue;
    if ((valid.get(m.name)?.grade ?? 0) < m.grade)
      valid.set(m.name, { ...m, quote });
  }
  return valid;
}

export const grades = [0, 0.25, 0.5, 0.75, 0.9, 1];
export const labels = [
  "未检出",
  "正文提及",
  "可迁移实践",
  "实际应用",
  "核心实践",
  "深入专项",
];

// Percentages describe evidence coverage, not the quality of a project.
// A specialist may substitute a relevant track for breadth. A track with no
// evidence never expands the denominator. JD weight is bounded as a group.
type Item = {
  name: string;
  weight: number;
  sources: string[];
  level: number;
  scoped?: boolean;
  pending?: boolean;
  duty?: boolean;
  track?: boolean;
};
export function fitScore(items: Item[], values: number[]) {
  const rated = items
    .map((item, i) => ({ ...item, value: values[i] }))
    .filter((a) => a.weight > 0 && !a.pending);
  const required = rated.filter((a) => a.sources.includes("JD 要求"));
  const core = rated.filter(
    (a) => a.sources.some((s) => !s.startsWith("JD ")) && !a.track,
  );
  if (!core.length || (!rated.some((a) => a.scoped) && !required.length)) {
    const total = rated.reduce((n, a) => n + a.weight, 0);
    return total
      ? Math.round(
          (100 * rated.reduce((n, a) => n + a.value * a.weight, 0)) / total,
        )
      : null;
  }
  const sorted = core.map((a) => a.value).sort((a, b) => b - a);
  const track = Math.max(
    0,
    ...rated.filter((a) => a.track).map((a) => a.value),
  );
  // Two strongest responsibilities, strongest route, then up to three
  // complementary capabilities. Do not demand unrelated subspecialties.
  const route = Math.max(track, sorted[0]);
  const breadth =
    [...sorted, track]
      .sort((a, b) => b - a)
      .slice(0, 3)
      .reduce((a, b) => a + b, 0) / Math.min(3, core.length);
  const coreFit = (sorted[0] + Math.max(sorted[1] ?? 0, track)) / 2;
  const general = rated.some((a) => a.scoped)
    ? 0.5 * coreFit + 0.3 * route + 0.2 * Math.min(1, breadth)
    : sorted.reduce((a, b) => a + b, 0) / core.length;
  if (!required.length) return Math.round(100 * general);
  const share = required.some((a) => a.duty) ? 0.4 : 0.25;
  const jd = required.reduce((s, a) => s + a.value, 0) / required.length;
  return Math.round(100 * ((1 - share) * general + share * jd));
}

export function evidenceSentences(quote: string) {
  // A full stop and a comma before the same outcome are equivalent.
  // Do not join unrelated tasks, changed actors or planned results.
  return quote.split(
    /[。；！？;\n](?!\s*(?:上线后|发布后|同(?:一|等)|在相同|固定(?:输入|负载)|实测|对照结果|回放结果|验证结果|经验证|压测结果))/,
  );
}

// Keep the counterfactual attached to the actual role. The same named
// ability in another role can mean a different task.
export function afterPractice(
  items: Item[],
  skills: string[],
  deepen?: string,
) {
  return fitScore(
    items,
    items.map((a) =>
      Math.max(
        a.level,
        a.name === deepen ? 0.9 : skills.includes(a.name) ? 0.75 : 0,
      ),
    ),
  );
}

export const practiceIdeas: Record<string, string> = {
  后端开发: "从已有接口选一次异常请求，明确重试时怎样避免重复写入。",
  "Agent 开发": "挑一次工具调用超时的任务，说明如何查明执行状态并恢复。",
  前端开发: "选一段真实交互，处理连续输入、网络延迟或视口变化时的异常状态。",
  "AI Infra":
    "固定硬件与负载，选一个推理或训练瓶颈，说明调度、通信或资源分配的取舍。",
  推荐算法: "选一条召回或排序链路，对照特征可用时间，说明样本构造和比较基线。",
  测试开发: "用一个历史缺陷构造失败用例，说明断言如何识别异常并阻止回归。",
  大模型算法:
    "固定数据和训练预算，隔离同源样本，说明一次训练或对齐策略的选择。",
};

// Conservative aliases for offline fallback. These never decide a model
// judgment, a literal JD requirement or a different scoring dimension.
const aliases: Record<string, RegExp> = {
  服务开发: /回调|清算|请求处理|服务端处理/,
  数据存储: /写入|落账|流水号|账本|事务|存取/,
  可靠性: /防重|去重键|唯一键|请求指纹|重放|补偿|重发|断连|重复写入/,
  工具调用: /调用.{0,8}工具|工具执行|函数调用/,
  执行控制: /请求指纹|副作用|补发|重入/,
  界面开发: /长列表|视口|滚动容器|可变高度|虚拟滚动/,
  交互体验: /滚动|视口|焦点|键盘操作/,
  性能优化: /布局偏移|帧耗时|解码速度|首字|预填充/,
  模型系统: /预填充|解码调度|张量并行/,
  特征工程: /特征快照|还原特征|特征泄漏/,
  实验设计: /固定.{0,8}预算|留出来源/,
  数据质量: /同源泄漏|来源分组|同源去重/,
  效果评测: /消融|独立评估|留出来源|任务回放/,
};

export function localSkill(
  role: string,
  name: string,
  body: string,
  explicit: boolean,
) {
  if (!role || explicit) return true;
  if (
    name === "数据存储" &&
    /浏览器缓存|页面缓存|前端缓存|缓存.{0,8}断言/.test(body) &&
    !/持久化|落库|数据库写入/.test(body)
  )
    return false;
  if (
    name === "可靠性" &&
    role === "后端开发" &&
    /自动化测试|测试用例|断言/.test(body) &&
    !/实现.{0,12}(幂等|重试|降级)/.test(body)
  )
    return false;
  if (
    name === "性能优化" &&
    role === "AI Infra" &&
    /浏览器|首屏|LCP|网页|懒加载/i.test(body) &&
    !/显存|推理引擎/.test(body)
  )
    return false;
  if (
    name === "性能优化" &&
    role === "前端开发" &&
    /数据库|显存|推理吞吐|预填充|服务端/.test(body) &&
    !/浏览器|页面|首屏|渲染|LCP/.test(body)
  )
    return false;
  if (
    name === "模型训练" &&
    /调用.{0,12}(?:微调模型|模型接口)|接入大模型接口/.test(body) &&
    !/训练数据|微调了|训练了|训练预算/.test(body)
  )
    return false;
  if (
    name === "效果评测" &&
    /Agent|大模型/.test(role) &&
    /负样本|信息流排序|曝光时间/.test(body) &&
    !/智能体|大模型|LLM|Agent/i.test(body)
  )
    return false;
  return true;
}
export function aliasHit(name: string, text: string) {
  return Object.hasOwn(aliases, name) && aliases[name].test(text);
}

export function implicitAction(text: string) {
  return /(?:本人|我)(?:给|让|将|用|把|按|为|在|先)|写入|落账|抵消|重放|回放|调度|切分|消融|还原特征|按.{0,12}修正|预留|排除|注入/.test(
    text,
  );
}
