import type { Note } from "./manuscript";
import { issueCode } from "./proofAdvice";
import { contradictsBaseline } from "./structure";

const priorities: [RegExp, RegExp][] = [
  [
    /agent|智能体/i,
    /工具调用|任务编排|副作用|失败恢复|调试集|成功率|泛化|评测集/,
  ],
  [/后端|服务端/, /并发|幂等|事务|原子性|一致性|压测|故障恢复/],
  [/前端/, /LCP|INP|首屏|渲染|交互|缓存|网络|无障碍/i],
  [/infra/i, /显存|硬件|吞吐|尾延迟|批量|并发|TTFT|GPU/i],
  [/搜广推|推荐|搜索|广告/, /曝光|负采样|特征|预测时|线上收益|A\/B|排序/],
  [/测试|测开/, /断言|漏报|重试|复现|误报|回归|缺陷/],
  [/大模型算法|LLM\s*算法/i, /同源|泄漏|泛化|消融|基线|训练集|切分|数据划分/],
];
const generic =
  /^(?:建议|请|可以)?(?:进一步)?(?:量化成果|补充技术细节|使用STAR法则|突出个人贡献|补充数据|优化表达|精简内容|已有对照数据|保留负载规模|前后对比清楚)[。！]?$/i;
const repeated = new Set([
  "writing.length",
  "writing.bold",
  "metric.conditions",
  "metric.baseline",
  "metric.window",
  "metric.sample",
  "implementation.list",
  "ownership.scope",
]);
const risk =
  /矛盾|泄漏|泄露|无法支撑|不能支撑|不能证明|无法证明|不能支持|无法归因|结论失效|尚未生成|前后不一致|冒充|误算/;

function protectedNote(n: Note) {
  return (
    n.type !== "亮点" &&
    (n.type === "核对" ||
      n.severity === "优先" ||
      risk.test(n.title + n.body) ||
      ["case", "wording", "dates", "change", "cachePromise"].includes(
        n.rule ?? "",
      ))
  );
}

// Select existing objects only. Keep the original anchors, edit and review state together.
export function curate(notes: Note[], roles: string[], pages = 1, originals?:ReadonlyMap<string,string>) {
  const focus = roles.map(
    (r) => priorities.find(([pattern]) => pattern.test(r))?.[1],
  );
  const chosen = new Set<Note>();
  const seen = new Set<string>();
  const themes = new Set<string>();
  const occupied = new Set<string>();
  const entries = new Set<number>();
  const budget = 5 + Math.min(4, Math.max(0, pages - 1) * 2);
  const line = (n: Note) => n.lineId || n.targets?.[0]?.id;
  const rows = notes.filter(n=>{
    if (n.type==="亮点" || n.type==="核对" || n.severity==="优先") return true;
    const source = originals?.get(line(n) ?? "") || n.quote;
    return !source || !contradictsBaseline(n.body,source);
  }).map(n => {
    const text = n.title + n.body;
    const topic = issueCode(n);
    const id = line(n);
    const rank =
      (focus[0]?.test(text) ? 5 : focus.some((f) => f?.test(text)) ? 3 : 0) +
      (n.edit ? 4 : 0) +
      (n.quote ? 2 : 0) +
      (id ? 1 : 0) +
      (n.type === "亮点" && /\d/.test(n.quote ?? "") ? 2 : 0) -
      (n.severity === "参考" || n.severity === "优化" ? 2 : 0);
    return { n, topic, id, rank };
  });
  function take({ n, topic, id }: (typeof rows)[number]) {
    const key = JSON.stringify([
      n.type,
      id,
      n.entry,
      n.page,
      n.quote,
      n.title,
      n.body,
      n.targets,
      n.edit,
    ]);
    if (seen.has(key)) return;
    seen.add(key);
    chosen.add(n);
    if (id) occupied.add(id);
    if (topic && repeated.has(topic)) themes.add(topic);
    if (n.entry != null) entries.add(n.entry);
  }
  for (const row of rows) if (protectedNote(row.n)) take(row);
  const room = Math.max(0, budget - chosen.size);
  for (const positive of [false, true]) {
    const represented = new Set<number>();
    const pending = rows.filter(
      ({ n }) =>
        (n.type === "亮点") === positive &&
        !protectedNote(n) &&
        (n.edit || !generic.test(n.body.replace(/\s/g, ""))),
    );
    const weight = ({ n, rank }: (typeof rows)[number]) =>
      rank - (!positive && n.entry != null && entries.has(n.entry) ? 3 : 0);
    let left = positive ? 2 : room;
    while (pending.length && left) {
      pending.sort((a, b) => weight(b) - weight(a));
      const row = pending.shift()!;
      const { n, id, topic } = row;
      if (id && occupied.has(id)) {
        const peers = [...chosen].filter((o) => line(o) === id);
        if (
          positive ||
          peers.length >= 2 ||
          !n.quote ||
          peers.some(
            (o) =>
              !o.quote ||
              o.title === n.title ||
              (topic && issueCode(o) === topic),
          )
        )
          continue;
      }
      if (!positive && topic && themes.has(topic)) continue;
      if (positive && n.entry != null && represented.has(n.entry)) continue;
      if (
        [...chosen].some(
          (o) =>
            o.type === n.type &&
            o.body === n.body &&
            o.title === n.title &&
            !n.edit,
        )
      )
        continue;
      take(row);
      if (n.entry != null) represented.add(n.entry);
      left--;
    }
  }
  return [...chosen];
}
