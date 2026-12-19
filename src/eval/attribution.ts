import type { Entry } from "./engine";
import { continuation, sourceFacts } from "./practice";
import { pointRole, projectScope } from "./structure";
import { classifyEmployer } from "./employer";

// Preserve decimal points, versions, and PR numbers. Punctuation changes
// between PDF text and editor bullets should not create a second delivery.
const compact = (text: string) => text.replace(/[\s，。；、,;]|\.(?!\d)/g, "");

function sourcePriority(e: Entry, kind: string, source: ReturnType<typeof sourceFacts>) {
  const head = e.heading || e.title;
  // A copied PR reference alone does not identify the upstream author.
  if (kind === "开源贡献" && (source.upstream || (source.hasPR &&
    (source.repository || /上游贡献|社区贡献|开源贡献/.test(head + e.group))))) return 6;
  if (kind === "科研论文" && /一作|作者|发表|录用|doi\b/i.test(head)) return 6;
  if (kind === "项目" && projectScope(e) === "solo" &&
    (/个人开源|独立开源|个人独立/.test(head) ||
      /独立(?:开发|完成)(?:了)?(?:整个|该|本)(?:系统|项目|应用)/.test(source.body) ||
      (/个人项目|独立项目/.test(e.group) && /独立开发|独立完成/.test(source.body)))) return 5;
  if (kind === "工作实践") {
    const placement = e.employer || (head !== e.group &&
      (/实习|任职|工程师|公司|企业|开发|研发|20\d{2}[年./-]\d|intern|engineer/i.test(head) ||
        classifyEmployer(head, e.group, "", "")?.employer));
    return placement ? 4 : 2;
  }
  return source.personal || source.contribution || source.repository ? 3 : 1;
}

// Keep the original entry and point coordinates. Only the scoring view
// excludes copies; editor annotations and layout still refer to the source.
export function attributeEntries(entries: Entry[], kinds: string[]) {
  const kept = new Map<number, boolean[]>();
  if (entries.length < 2 && !entries.some(e=>e.points.length > 1)) return { entries, kept };
  const ordered = entries.map((entry, i) => {
    const source = sourceFacts(entry);
    const body = compact(source.body);
    return {
      entry, i, body,
      priority: sourcePriority(entry, kinds[i], source),
      key: [entry.heading || entry.title, entry.group, body, entry.id].join("\n"),
    };
  }).sort((a,b) => b.priority - a.priority || b.body.length - a.body.length ||
    (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const bodies = new Set<string>(), jobs = new Set<string>(), tasks = new Set<string>();
  let result = entries;
  for (const { entry, i, body } of ordered) {
    if (!body) continue;
    const job = kinds[i] === "工作实践";
    // Changing only a reported metric does not create a second placement.
    // Preserve identifiers such as PR numbers, protocol names and versions.
    const template = body.replace(/\d+(?:\.\d+)?(?=%|％|ms|秒|分钟|小时|倍|条|次|个|万|亿|QPS|TPS)/gi, "#");
    const copy = bodies.has(body) || (job && jobs.has(template));
    bodies.add(body);
    if (job) jobs.add(template);
    const keys = entry.points.map(p => pointRole(p) === "正文" ? compact(p) : "");
    // Short generic lines ("完成回归测试") can belong to unrelated tasks.
    const keep: boolean[] = [];
    keys.forEach((key, point) => {
      // A separate validation line belongs to its implementation. Removing
      // only the implementation would attach this result to the previous task.
      if (key && keys[point - 1] && continuation.test(entry.points[point])) {
        keep.push(keep[point - 1]);
        return;
      }
      const retained = !copy && (key.length < 12 || !tasks.has(key));
      keep.push(retained);
      if (retained && key.length >= 12) tasks.add(key);
    });
    if (keep.every(Boolean)) continue;
    kept.set(i, keep);
    if (result === entries) result = entries.slice();
    const select = <T,>(list: T[]) => list.filter((_, point) => keep[point]);
    const positions = select(keys.map((_,point)=>point));
    result[i] = {
      ...entry,
      points: select(entry.points),
      pointIds: entry.pointIds && select(entry.pointIds),
      pointRows: entry.pointRows && select(entry.pointRows),
      originalPoints: entry.originalPoints && select(entry.originalPoints),
      directTasks:entry.directTasks?.flatMap(p=>keep[p.index]?[{...p,index:positions.indexOf(p.index)}]:[]),
      technicalProof: entry.technicalProof?.flatMap(p => keep[p.index]
        ? [{ ...p, index: positions.indexOf(p.index) }] : []),
    };
  }
  return { entries: result, kept };
}
