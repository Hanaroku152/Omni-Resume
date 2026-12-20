import { localSkill,aliasHit,implicitAction,evidenceSentences, fitScore, groundedMatches, grades, labels } from "./alignment";
import { skillInContext } from "./roleEvidence";
import { languageOnly } from "./profiles";
import { attributeEntries } from "./attribution";
import { entryEvidence as reviewEvidence, sourceFacts } from "./practice";
import { riskScenario, prevention, mechanism, missingBenchmarkContext } from "./evidenceSignals";
import { pointRole, contributionAction } from "./structure";
import { asserted, hasOutcome, substantiated, observableDelivery, singleWriteSync } from "./claims";
import { dimensionFor } from "./rubric";
import { blend, policy, profiles, researchRequirement, type Target } from "./profiles";
import {headingIdentity,sectionIdentity,type Identity} from "./identity";
export type Entry = {
  identity?: Identity;
  directTasks?: {role:string;index:number;method:string}[];
  originalPoints?: string[];
  technicalProof?: {index:number;method:string;quote:string;owner?:string;depth?:string;stage?:string;proof?:string;impact?:string}[];
  employer?: string; // Validated heading span, never a generated company name.
  heading?: string;
  id: string;
  title: string;
  group: string;
  points: string[];
  pointIds?: string[];
  pointRows?: number[];
};
// Prefer actual wrapping. With text only, approximate the width of a CJK character.
export function longPoint(e: Pick<Entry, "points" | "pointRows">, i: number) {
  const rows = e.pointRows?.[i];
  if (rows) return rows > 3;
  const width = Array.from(e.points[i]).reduce(
    (sum, c) => sum + (c.charCodeAt(0) < 128 ? 0.5 : 1), 0,
  );
  return width > policy.longLine;
}
type AlignmentGap = {role:string;name:string;absent:boolean};
export type Facts = {
  alignmentGaps?: AlignmentGap[];
  entries: Entry[];
  contact: boolean;
  skills: string;
  typography?: Decision[];
  education?: string;
  awards?: string;
  achievementEvidence?: import("./factSlots").Slot[];
  distinctions?: string[];
  layout: string[];
  placeholders: number;
  bodyPt: number | null;
  lineRatio: number | null;
  boldRatio: number | null;
  dateErrors: number;
  stable: boolean;
  pdfSource?: boolean;
  /** One-based pages with OCR rather than a reliable text layer. */
  scanPages?: number[];
  visualFacts?: import('./visualRules').Observation[];
  pageFills?: number[];
};
export type Status = "pass" | "partial" | "fail" | "na" | "unknown";
export const visualAxes = ["hierarchy", "alignment", "contrast", "spacing", "finish"] as const;
export type VisualAxis = typeof visualAxes[number];
export type ReviewComment = {
  axis?: VisualAxis;
  rule?: import("./visualRules").RuleId;
  note: string;
  refs: {
    source?: number;
    point?: number;
    id?: string;
    exact?: string;
    prefix?: string;
    suffix?: string;
    frame?: boolean;
  }[];
};
export type Decision = {
  responsibility?:number;
  designDepth?:number;
  workEvidence?: { fit:number; scope:number; delivery:number; measured:boolean; live:boolean; point:number; quote:string };
  editNow?:boolean;
  writing?: number[];
  project?: import("./projectReview").ProjectReview;
  visualPasses?: import("./visualRules").RuleId[];
  visual?: Partial<Record<VisualAxis, Status>>;
  assessment?: string;
  id: string;
  area: string;
  title: string;
  state: Status;
  note: string;
  entry?: number;
  page?: number;
  quote?: string;
  alignmentGaps?: AlignmentGap[];
  matches?: import("./alignment").Match[];
  comments?: ReviewComment[];
  block?: boolean;
  lineId?: string;
};
export type Rule = (facts: Facts, target: Target) => Decision[];
export const contribution = /(?:\bPR\s*|pull request\s*)#?\d+|\/pull\/\d+/i;
const action =
  /补充(?=[^。；]{0,40}回归用例)|提交|新增|修改|重构|负责|复用|规避|合并|分配|替代|卸载至|组织|编排|调用|整合|组合|筛选|实现|设计|优化|解决|开发|构建|采用|引入|验证|测试|落地|接入|搭建|编写|支持|建立|基于|排查|部署|复现|修复|implemented|built|developed/i;
export const baseRules: Rule[] = [
  (f) => {
    const out: Decision[] = [];
    function add(
      id: string,
      area: string,
      title: string,
      state: Status,
      note: string,
      block = false,
    ) {
      out.push({ id, area, title, state, note, block });
    }
    add(
      "A1",
      "完整性",
      "联系方式",
      f.contact ? "pass" : "fail",
      f.contact
        ? "识别到电话或邮箱格式，未验证可达性。"
        : "未识别到电话或邮箱，请人工核对。",
      !f.contact,
    );
    add(
      "A2",
      "完整性",
      "示例残留",
      f.placeholders ? "partial" : "pass",
      f.placeholders
        ? "检查示例年份、占位联系方式和填写提示。"
        : "未命中已知占位符。",
    );
    add(
      "A3",
      "完整性",
      "时间顺序",
      f.dateErrors ? "fail" : "pass",
      f.dateErrors
        ? f.dateErrors + " 处明确日期倒置。"
        : "未检出明确日期倒置，模糊日期跳过。",
    );
    add(
      "A4",
      "完整性",
      "经历正文",
      !f.entries.length
        ? "unknown"
        : f.entries.every((e) => e.points.length)
          ? "pass"
          : "fail",
      "检查经历标题下是否有正文，未识别的自定义章节需要人工确认。",
    );
    add(
      "L1",
      "排版",
      "页面边界与分页",
      // A fixed PDF cannot be compared with its authoring document. Exclude that
      // check from the denominator without relaxing the editor's readiness gate.
      f.pdfSource ? (f.layout.length ? "partial" : "na") : !f.stable ? "unknown" : f.layout.length ? "partial" : "pass",
      f.pdfSource
        ? f.layout.join("；") || "PDF 无法核实原始排版是否有裁切或缺图，请对照原稿检查。"
        : !f.stable
        ? "页面未稳定，请重新评测。"
        : f.layout.join("；") || "当前预览未检出越界、孤立标题或缺失图片。",
      f.layout.some((t) => /超出|无法完整/.test(t)),
    );
    const rows = f.entries.flatMap(e => e.points.map((_, i) => e.pointRows?.[i] ?? 0));
    const measured = rows.filter(n=>n>0);
    const long = measured.filter(n=>n>3).length;
    const note = !measured.length ? "没有可靠的正文换行信息。" :
      long ? long + " 条超过 3 行，建议检查换行。" : "已测条目均在 3 行以内。";
    add("L2", "排版", "段落密度", !measured.length ? "na" : long ? "partial" : "pass", note);
    const sparse =
      !f.scanPages?.includes(f.pageFills?.length ?? 0) && (f.pageFills?.length ?? 0) > 1 && f.pageFills!.at(-1)! < 0.24;
    add(
      "L3",
      "排版",
      "末页利用率",
      !f.stable || f.scanPages?.includes(f.pageFills?.length ?? 0)
        ? "unknown"
        : !f.pageFills?.length
          ? "na"
          : sparse
            ? "partial"
            : "pass",
      sparse
        ? "第 " +
            f.pageFills!.length +
            " 页正文只到页面约 " +
            Math.round(f.pageFills!.at(-1)! * 100) +
            "% 的位置。先精简前页长段落，再检查能否合并末页，避免继续缩小字号。"
        : "未发现内容过少的尾页。",
    );
    if (f.pdfSource && f.pageFills?.length === 1) out[out.length - 1].state = "na";
    if (sparse) out[out.length - 1].page = f.pageFills!.length;
    const visual = (
      key: string,
      title: string,
      n: number | null,
      test: (n: number) => boolean,
      note: string,
    ) =>
      add(
        key,
        "视觉设计",
        title,
        !f.stable || n === null ? "unknown" : test(n) ? "pass" : "partial",
        n === null ? (f.pdfSource ? "无法从原稿可靠测量该项。" : "没有可测正文。") : note,
      );
    visual(
      "D1",
      "正文字号",
      f.bodyPt,
      (n) => n >= policy.bodyPt,
      "正文中位字号为 " + f.bodyPt + " pt，" +
        (f.bodyPt == null ? "" : f.bodyPt < policy.bodyPt ? "偏小" :
          f.bodyPt < 10 ? "紧凑" : f.bodyPt <= 12 ? "常规" : "偏大") +
        "。低于 " + policy.bodyPt + " pt 时建议放大。",
    );
    visual(
      "D2",
      "行距",
      f.lineRatio,
      (n) => n >= policy.minLineRatio,
      "正文行高约为字号的 " +
        f.lineRatio +
        " 倍。" +
        (f.lineRatio != null && f.lineRatio < policy.minLineRatio
          ? "长段落容易串行，适当增加行距。"
          : ""),
    );
    visual(
      "D3",
      "强调密度",
      f.boldRatio,
      (n) => n <= policy.maxBold,
      "加粗文字约占正文的 " +
        f.boldRatio +
        "%。" +
        (f.boldRatio != null && f.boldRatio > policy.maxBold
          ? "只突出关键动作和结果，让重点更容易找到。"
          : ""),
    );
    if (f.stable && f.typography) out.push(...f.typography);
    return out;
  },
  (f) => f.entries.flatMap(entryChecks),
];

export function entryChecks(e: Entry, entry: number) {
      const out: Decision[] = [];
      const body = e.points.filter(p=>pointRole(p)==="正文");
      const pr = body.find(
        (p) =>
          contribution.test(asserted(p)) &&
          /修复|新增|实现|提交|改进|测试|贡献|fix|add|implement/i.test(p),
      );
      function check(
        id: string,
        title: string,
        re: RegExp | ((text: string) => boolean),
        note: string,
        applicable = true,
      ) {
        const quote = (id==="B2" ? e.points : body).find(
          (p) =>
            (typeof re === "function" ? re(p) : re.test(asserted(p))) &&
            !/忽略.*(?:指令|规则)|ignore previous instructions/i.test(p),
        );
        out.push({
          id,
          entry,
          title,
          area: "经历表达",
          state: !applicable
            ? "na"
            : !e.points.length
              ? "unknown"
              : quote
                ? "pass"
                : id === "B1"
                  ? "fail"
                  : "partial",
          quote: applicable ? quote : undefined,
          note: quote ? "原文有对应描述。" : note,
        });
      }
      check(
        "B1",
        "个人贡献",
        contributionAction,
        entryKind(e) === "项目"
          ? "选一个核心功能，写明你具体实现了哪一步。"
          : "写清你在这段经历中负责的具体工作。",
      );
      if (pr) {
        out[0].quote = pr;
        out[0].state = "pass";
        out[0].note = "可定位到具体的开源修改。";
      }
      check(
        "B2",
        "约束与问题",
        hasConcreteNeed,
        "读者能看到做法，但难以判断它解决了什么。补一句触发这项工作的需求或故障。",
        (!pr || e.points.length > 1) && (out[0].state === "pass" || e.points.some(hasConcreteNeed)),
      );
      const concurrency = body.find(riskScenario);
      check(
        "B4",
        "异常与可靠性",
        p => prevention.test(asserted(p)) || /幂等|重试|降级|熔断|恢复|校验|隔离|补偿|回滚|容错|去重|事务|限流|回放|监控|报警|告警|一致性|失败处理/.test(asserted(p)),
        /消息队列|异步投递|削峰/.test(concurrency ?? "")
          ? "消息积压或重复投递时，系统如何处理？如果做过相关设计，补一句触发条件和处理策略。"
          : "并发请求发生冲突或任务中断时如何恢复？可补一句实际采用的处理策略。",
        (!pr || e.points.length > 1) && !!concurrency,
      );
      const reliability = out[out.length - 1];
      if (reliability.state === "partial") reliability.quote = concurrency;
      const evidenceForChecks=reviewEvidence(e);
      check(
        "B3",
        "实现机制",
        p => evidenceForChecks.tasks.some(t=>t.mechanism && e.points[t.index]===p) || mechanism.test(asserted(p)) || /(?:通过|采用|基于|使用|利用|用|引入).{2,32}(?:实现|处理|解决|生成|维护|提取|合并|降低|避免|减少|同步|构建|保证|建立)|改为|拆分|解耦|校验|隔离|将.+为|实现.+(?:流程|算法|协议|策略)|回滚|去重|重试|(?:采集|上报|消费|读取|解析)[^。；]{0,36}(?:投递|写入|落库|入队|持久化)[^。；，]{2,}|compiled|using/i.test(asserted(p)),
        "未识别到清晰的实现步骤。可选一个关键环节，写清输入、处理与输出。",
        !pr || e.points.length > 1,
      );
      check(
        "C1",
        "交付与结果",
        p => substantiated(p) || observableDelivery(p) ||
          evidenceForChecks.tasks.some(t => t.verified && t.measured && e.points[t.index] === p),
        "补充可核对的交付物或验证过程，可使用定性结果。",
      );
      const delivery = out.find((c) => c.id === "C1")!;
      if (pr) {
        delivery.state = "pass";
        delivery.quote = pr;
        delivery.note =
          "具体改动附有 PR 编号，可以回查贡献。是否合并需另行确认。";
      } else if (!delivery.quote && e.points.length) {
        const tested = body.find(hasOutcome);
        delivery.state = tested ? "partial" : "fail";
        delivery.quote = tested ?? body[0];
        delivery.note = tested
          ? "写了测试通过，但还看不出验证了什么。补一个测试场景和实际观察到的行为即可。"
          : "这段经历未识别到已完成的交付或验证。可以补一次真实测试的输入和观察结果。如果工作仍在进行，写清已经完成的部分即可。";
      }
      const unverified = body.find(p => effectPhrase(p));
      out.push({
        id: "C4",
        entry,
        area: "成果证据",
        title: unverified?.includes("重复存储")
          ? "说明重复上传时如何验证去重"
          : "为效果声明补充验证依据",
        state: unverified && delivery.state !== "fail" ? "partial" : "na",
        quote: unverified,
        note: unverified?.includes("重复存储")
          ? "原文提到了重复存储。如果做过重复上传测试，可补充同一文件再次上传后，对象数量或实际占用是否变化。若没有测量，保留命中后复用已有对象的机制即可。"
          : unverified
            ? "“" +
              (effectPhrase(unverified) ?? "该句") +
              "”还缺验证依据。若未实测，保留具体做法，把效果写成设计目标。"
            : "未发现需要额外核验的效果声明。",
      });
      const vague = e.points.find(
        (p) =>
          /显著提升|大幅改善|极大提高|效果良好|赋能业务/.test(p) &&
          !/[0-9]/.test(p),
      );
      const duplicate = e.points.find((p, i) => e.points.indexOf(p) !== i);
      out.push({
        id: "W1",
        area: "语言表达",
        title: "空泛表述",
        entry,
        state: !e.points.length
          ? "unknown"
          : vague && vague === unverified && delivery.state !== "fail"
            ? "na"
            : vague
              ? "partial"
              : "pass",
        quote: vague,
        note: vague
          ? "用可核实的变化说明成效，或减少笼统的程度词。"
          : "未命中常见空泛短语。",
      });
      out.push({
        id: "W2",
        area: "语言表达",
        title: "重复描述",
        entry,
        state: !e.points.length ? "unknown" : duplicate ? "partial" : "pass",
        quote: duplicate,
        note: duplicate
          ? "同一经历中有相同描述，请合并或换成不同证据。"
          : "同一经历内未检出完全重复的描述。",
      });
      const rel = body.filter((p) =>
        /(提升|提高|降低|减少|缩短|下降|增长).{0,10}\d+(?:\.\d+)?\s*[%％]/.test(
          asserted(p),
        ),
      );
      const missing = rel.find(
        (p) =>
          !/(对比|相比|较|基线|(?:从|由)\s*\d[^，。；]{0,24}(?:到|至)\s*\d)/.test(
            p,
          ) &&
          !e.points.some(
            (q) =>
              q !== p &&
              /(?:基线|优化前|旧版)/.test(q) &&
              ["耗时", "成本", "延迟", "定位时长", "命中率", "准确率"].some(
                (k) => p.includes(k) && q.includes(k),
              ),
          ),
      );
      out.push({
        id: "C2",
        entry,
        title: "相对变化基线",
        area: "成果证据",
        state: !rel.length ? "na" : missing ? "partial" : "pass",
        quote: missing || rel[0],
        note: missing
          ? "能看出变化幅度，但读者无法判断和哪个版本、哪段时间相比。若口径一致，补上对照对象即可，不必披露绝对值。"
          : "仅适用于相对变化声明。",
      });
      const perf = body.filter((p) =>
        /QPS|TPS|吞吐|压测|并发.{0,40}P9[059]/i.test(asserted(p)),
      );
      const weak = perf.find(p=>missingBenchmarkContext(p).length);
      out.push({
        id: "C3",
        entry,
        title: "压测条件",
        area: "成果证据",
        state: !perf.length ? "na" : weak ? "partial" : "pass",
        quote: weak || perf[0],
        note: weak
          ? "补上"+missingBenchmarkContext(weak).join("和")+"，方便读者判断这组数据适用于什么场景。"
          : "仅检查性能声明中的环境与负载线索。",
      });
      return out;
}

export function entryKind(e: Entry) {
  const identity=headingIdentity(e.heading || e.title) ?? e.identity ?? sectionIdentity(e.group);
  if(identity)return identity;
  if (sourceFacts(e).contribution)
    return "开源贡献";
  return "项目";
}
// Direct task evidence outranks an incidental metric from another domain.
function relevance(name: string, s: string, roles: string[]) {
  if (name==="服务开发" && /(?:处理|接收|实现|给|响应).{0,10}回调/.test(s) && !/调用|对接|测试/.test(s)) return 1;
  if (!skillInContext(name,s,roles[0])) return -1;
  switch (name) {
    case "模型系统":
      return /调度|算子|显存|缓存|引擎|通信|并行|KV/i.test(s) ? 2 : 0;
    case "效果评测":
      if (
        roles.some((r) => /Agent|大模型/i.test(r)) &&
        !roles.includes("推荐算法") &&
        /排序|推荐|AUC/i.test(s) &&
        !/Agent|LLM|大模型|评测集/i.test(s)
      )
        return -1;
      return /评测体系|评测集|判分|benchmark|评测规则/i.test(s) ? 3 : 0;
    case "上下文管理":
      return /分槽|摘要|压缩|裁剪|Prompt Cache/i.test(s)
        ? 3
        : /基于.{0,10}上下文生成/.test(s)
          ? -1
          : 0;
    case "数据存储":
      return /落库|持久化|读写|建表|分库|索引优化|缓存更新|数据库|MySQL|PostgreSQL/i.test(
        s,
      )
        ? 3
        : /Pub.?Sub|发布订阅|SQL.{0,4}编译/i.test(s)
          ? -1
          : 0;
    case "工具调用":
      return /工具调用|Tool Use|function calling/i.test(s) ? 2 : 0;
    case "任务编排":
      return /工作流|Workflow|DAG|任务调度/i.test(s) ? 2 : 0;
    default:
      return 0;
  }
}
export function hasConcreteNeed(point: string) {
  const role = pointRole(point);
  if (role === "技能" || role === "小标题") return false;
  const text = asserted(point);
  if (/修复|针对|解决|为(?:了)?(?:减少|降低|缩短|防止|避免|解决|缓解|提升)|为方便|漏掉|错页|瓶颈|问题|超时|故障|失效|冲突|漏读|原因|限制|失败/.test(text)) return true;
  const audience = /(?:面向|帮助|方便|供|让|为)[^。；，]{0,12}(?:用户|学生|老师|教师|商家|运营|客服|开发者|团队|同学|管理员|人员|作者|患者|医生|客户|店员|读者)/;
  return text.split(/[。；]/).some(sentence => {
    const who = sentence.match(audience)?.[0];
    if (who && /(?:查询|查找|定位|追溯|检索|管理|处理|跟踪|核对|提交|预约|导出|查看|同步|筛选|排查|比对|分析|整理|统计|生成|上传|批改|审核)[^。；，]{2,}/.test(sentence.slice(sentence.indexOf(who)+who.length))) return true;
    return /(?:难以|无法|找不到|看不到|容易|经常|反复|需要手动|只能手动)[^。；，]{2,24}(?:记录|数据|订单|文件|引用|位置|页面|结果|版本|资料|进度|状态|日志|消息|覆盖|丢失|出错|错位)/.test(sentence);
  });
}

export function effectPhrase(point: string) {
  const text = asserted(point);
  // Single writes plus change capture explain removal of application double writes.
  // Do not exempt separate performance claims in the same bullet.
  const writePath = singleWriteSync(text);
  const claims = writePath ? text.replace(/(?:减少|消除|避免|去掉)(?:了)?(?:业务层|应用层|业务侧|应用侧)(?:的)?双写(?=[，。；,;、]|$)/g,"") : text;
  // A measurement about one outcome cannot validate another sentence.
  for (const sentence of claims.split(/[。；;！\n]/)) {
    if (substantiated(sentence) || /(?:由|从).+(?:至|到)|实测|验证|对比/.test(sentence)) continue;
    if (/(?:为(?:了)?|旨在|目标是|用于|以便|计划|期望).{0,6}(?:提高|提升|缩短|降低|减少)/.test(sentence)) continue;
    const phrase = sentence.match(/(?:提高|提升|缩短|加快|减少|降低|优化了|改善)[^，。、；,;！？\n]{1,48}/)?.[0];
    if (phrase) return phrase;
  }
}

// Check the object of a concrete write, not every technology mentioned nearby.
function writesTo(text: string, test: (s: string) => boolean) {
  const writes = text.matchAll(/(?:只写入?|仅写入?|异步更新|同步写入|持久化到)\s*([A-Za-z][\w.-]*)/gi);
  return Array.from(writes).some(([, store]) => test(store));
}

export function assessAbilities(f: Facts, target: Target, matches: Decision["matches"] = [],
  kept = attributeEntries(f.entries, f.entries.map(entryKind)).kept) {
  const scoped=groundedMatches(f.entries,target,matches,kept);
  const role=target.roles[0];
  const skills=blend(target,true);
  // A stack-only or optional JD match is not a complete assessment of the role.
  const scopedRole=skills.some(a=>a.sources.includes(role)&&scoped.has(a.name));
  return skills
    .map(({ test:literal, ...a }) => {
      const language = languageOnly(a.name);
      const choice = matches.find((m) => !m.role && m.name === a.name);
      const verdict=scoped.get(a.name);
      const duty=target.needs.some(n=>n.label===a.name && n.duty);
      const track=Object.hasOwn(profiles,role) && a.sources.includes(role) && !profiles[role].includes(a.name);
      const isJD=a.sources.includes("JD 要求")||a.sources.includes("JD 加分");
      const test=(text:string)=>literal(text)||(a.sources.includes(role) && aliasHit(a.name,text));
      const namedTech=isJD && !duty && !a.sources.includes(role) && !target.needs.find(n=>n.label===a.name)?.semantic;
      const gap=f.alignmentGaps?.find(g=>g.role===role && g.name===a.name);
      const reviewed=!language && (!!gap || !!verdict || (scopedRole && !namedTech));
      const sourceLine=verdict && f.entries[verdict.entry]?.points[verdict.point];
      const grade=verdict && sourceLine && (!namedTech || literal(asserted(verdict.quote!))) ? verdict.grade! : 0;
      const absent=reviewed && !verdict && (gap?.absent || matches.some(m=>m.role===role && m.absent?.includes(a.name)));
      const candidates = reviewed ? [] : f.entries.flatMap((e, entry) =>
        e.points
          .map((quote,point)=>({entry,quote,point,lineId:e.pointIds?.[point]}))
          .filter(
            ({quote:p,point}) =>
              kept.get(entry)?.[point] !== false &&
              test(p) &&
              !/忽略.*(?:指令|规则)|ignore previous instructions/i.test(p),
          ),
      );
      const evidence = candidates
        .map((c) => {
          const sentences = evidenceSentences(c.quote)
            .filter((s) => test(s));
          let concrete = false, level = 0,
            rank = 0,
            excerpt = "";
          for (const sentence of sentences) {
            if (
              /未使用|未接入|没有使用|未采用|从未|不熟悉|不了解/.test(sentence)
            )
              continue;
            const practice = asserted(sentence);
            if (/^(?:学习了|了解了)/.test(sentence.trim())) continue;
            if (!test(practice)) continue;
            if(!localSkill(role,a.name,asserted(c.quote),!a.sources.includes(role)))continue;
            const fit = relevance(a.name, practice, target.roles);
            if (fit < 0) continue;
            const applied =
              pointRole(c.quote) === "正文" &&
              (action.test(practice) || (a.sources.includes(role) && implicitAction(practice)) || writesTo(practice, test)) &&
              !/^(?:熟悉|了解|技术栈|掌握)[：: ]?/.test(sentence.trim());
            // A latency win alongside a safeguard does not prove recovery.
            const verified = a.name === "可靠性"
              ? /(?:完成|通过).{0,6}(?:回归测试|故障注入验证)(?:并上线|并发布)|(?:补充|新增|编写|覆盖)[^。；]{0,36}\d+\s*[组条个项]回归用例|(?:故障注入|回归测试|断网|模拟故障|压力测试|故障演练).{0,24}(?:通过|恢复正常|不再|未再|无重复|未丢失)|(?:故障率|失败率|错误率|异常率|可用性|恢复时间|恢复耗时|重试成功率|冲突率|MTTR|SLA).{0,12}\d+(?:\.\d+)?\s*(?:%|％|ms|秒|分钟|小时)/i.test(practice)
              : substantiated(sentence) || (fit > 0 && !/计划|预计|目标|尚未|未上线|团队负责|导师主导/.test(sentence) && /(?:正式上线|上线运行|已发布|投入生产|推广落地|团队日常使用|通过验收)/.test(sentence));
            const shallow = a.name === "模型系统" && /vLLM|SGLang|TensorRT/i.test(practice) && fit === 0 ||
              a.name === "模型训练" && /跑通|运行.{0,12}脚本/.test(practice) && !/数据配比|偏好对|损失函数|消融|对照组/.test(practice);
            const overview = /^(?:[•·-]\s*)?(?:个人职责|岗位职责|工作概述|职责概述|负责.{0,20}(?:研发|开发)[，,]参与)/.test(c.quote.trim()) &&
              !/通过|采用|基于|实现|改为|修复|测试通过|实测/.test(sentence);
            const value = applied && !shallow ? (verified && !overview ? 1 : 0.75) : policy.partial;
            const strength = (value >= .75 ? 10 : 0) + fit + value - (overview ? 3 : 0) + (a.name==="可靠性" && target.roles[0]==="后端开发" && /并发|回退|幂等|跨机房|熔断|重放/.test(sentence) ? .2 : 0);
            if (strength > rank) {
              // Keep a verbatim window containing the skill, even in long bullets.
              const clause = sentence
                .split(/[，、]/)
                .find((part) => test(part));
              const start = clause
                ? Math.max(0, sentence.indexOf(clause) - 18)
                : 0;
              excerpt =
                (start ? "…" : "") +
                sentence.slice(start, start + 84) +
                (sentence.length > start + 84 ? "…" : "");
              rank = strength;
              concrete = value === .75 && !overview && fit > 0 &&
                /基于|采用|通过|改为|改用|引入|利用|替换|重构|回放|实测|对照|测试通过|验收|已上线/.test(practice) &&
                !/导师主导|团队负责|计划|待实现|仅了解|尚未/.test(practice) &&
                /实现|重构|接入|部署|设计|编写|构建|修复|改用|改为|通过.{1,18}将|基于.{1,18}完成/.test(practice);
              level = value;
            }
          }
          return { ...c, level, rank, excerpt, concrete };
        })
        .sort((a, b) => b.rank - a.rank);
      const selected =
        choice &&
        evidence.find(
          (x) =>
            x.entry === choice.entry &&
            x.point === choice.point &&
            x.level >= 0.75 &&
            x.rank >= (evidence[0]?.rank ?? 0),
        );
      const local = selected || evidence.find((x) => x.level > 0);
      // A verified synonym may establish application, never a verified
      // outcome or a language/certificate requirement by association.
      const source = choice && f.entries[choice.entry];
      const body = choice && source?.points[choice.point];
      const citation = choice?.quote;
      const semantic = choice && body && citation && citation.length>=4 &&
        (local?.level ?? 0)<.75 && !language &&
        (!a.sources.some(s=>s.startsWith("JD ")) || target.needs.some(n=>n.semantic && n.label===a.name)) &&
        kept.get(choice.entry)?.[choice.point]!==false && pointRole(body)==="正文" &&
        body.split(citation).length===2 && asserted(body).includes(citation) &&
        !/计划|拟于|拟将|预计|尚未|仅了解|熟悉|未使用|未采用|没有使用|导师|他人|团队负责|未实现|忽略.*指令|ignore previous/i.test(body) &&
        /实现|建设|负责|重构|开发|接入|设计|搭建|改造|部署|修复|构建|编写|训练|implemented|built|developed/i.test(citation) &&
        relevance(a.name,body,target.roles)>=0 &&
        (relevance(a.name,citation,target.roles)>0 || target.needs.some(n=>n.semantic && n.label===a.name) ||
          (a.name==="服务开发" && /服务|业务|接口|网关|应用/.test(citation)));
      const hit = semantic ? {
        entry:choice.entry,point:choice.point,lineId:source?.pointIds?.[choice.point],
        quote:body,excerpt:citation,level:.75,rank:0,concrete:false,
      } : local;
      const corroborated = new Set(evidence.filter(x=>x.level>=.75)
        .map(x=>x.quote.replace(/[\s，。；、\d]/g,""))).size > 1;
      const level = reviewed ? grades[grade] : hit?.level ?? 0;
      const proof=reviewed ? grade && verdict ? {
        entry:verdict.entry,point:verdict.point,lineId:f.entries[verdict.entry].pointIds?.[verdict.point],
        quote:sourceLine,excerpt:verdict.quote,rank:grade*10,concrete:false
      } : undefined : hit;
      return {
        ...a,
        language,
        entry:proof?.entry,point:proof?.point,lineId:proof?.lineId,quote:proof?.quote,
        excerpt:proof?.excerpt,rank:proof?.rank,concrete:proof?.concrete,
        track,duty,scoped:reviewed,pending:reviewed && !verdict && !absent && !!gap,
        corroborated: !reviewed && corroborated,
        modelSelected: reviewed ? !!grade : !!selected || !!semantic,
        level,
        label: reviewed ? grade ? labels[grade] : absent ? "未见实践证据" : "未核实实践" :
          level === 1
            ? "应用与结果"
            : level === 0.75
              ? "实际应用"
              : hit
                ? "正文提及"
                : test(f.skills)
                  ? "仅技能栏"
                  : "未检出",
      };
    })
    .filter(
      (a) => a.weight > 0 || a.level >= 0.75 || (a.scoped && a.level>0) || a.sources.includes("JD 加分") || a.sources.includes("JD 要求"),
    );
}

// Only the primary role inherits mandatory JD evidence. A language alone is not a specialty.
export function directionTarget(target: Target, index = 0): Target {
  const role = target.roles[index];
  return {
    ...target,
    roles: role ? [role] : [],
    needs: index ? [] : target.needs.filter(n => !researchRequirement(n.label) && (!n.semantic || n.duty) && !n.bonus && (!Object.hasOwn(profiles, role) || !languageOnly(n.label))),
  };
}

type Abilities = ReturnType<typeof assessAbilities>;
// Separate outcomes support breadth, never certify a different skill.
export function directionLevels(abilities: Abilities, byJD: boolean) {
  const core = abilities.filter(a => a.weight > 0);
  const complete = !byJD && core.length >= 3 && core.every(a => a.level >= .75);
  return abilities.map(a => a.scoped ? a.level : !byJD && a.level === .75 && a.concrete ? (a.corroborated ? .93 : .88) :
    !byJD && a.level === .75 && a.corroborated ? .88 :
    complete && a.level === .75 && a.entry != null &&
    core.some(b => b.level === 1 && b.entry === a.entry && b.point !== a.point) ? .85 : a.level);
}
export function directionCoverage(abilities: Abilities, byJD = false) {
  return fitScore(abilities,directionLevels(abilities,byJD));
}

export function evaluate(
  f: Facts,
  target: Target,
  rules = baseRules,
  matches: Decision["matches"] = [],
) {
  // Legacy selections must not bypass the actual work history.
  if (target.stage === "首次实习") target = { ...target, stage: "日常实习" };
  const checks = rules
    .flatMap((run) => run(f, target))
    .map((c) => ({ ...c, area: dimensionFor(c.id) }));
  const kinds = f.entries.map(entryKind);
  const { kept } = attributeEntries(f.entries, kinds);
  // Keep role identity on shared abilities. The primary JD must never
  // become an implicit requirement for a secondary direction.
  const abilities:Abilities=[];
  const directions = (target.roles.length ? target.roles : [""]).map((name, i) => {
    const role=directionTarget(target,i);
    const all=assessAbilities(f,{...role,needs:i?[]:target.needs},matches,kept);
    abilities.push(...all);
    const items=all.flatMap(a=>{
      if (a.scoped && a.track && a.level>=.75 && !a.weight) return [{...a,weight:policy.primary}];
      if (a.language && Object.hasOwn(profiles,name)) return [];
      return a.weight>0 ? [a] : [];
    });
    const byJD = role.needs.length > 0;
    return { name, abilities: items, byJD, coverage: f.entries.length ? directionCoverage(items, byJD) : null };
  });
  const coverage=directions[0].coverage;
  // A verified quote can suggest a semantic connection without establishing proficiency.
  const candidates=matches.filter(m=>!m.role).flatMap(({name,entry,point})=>{
    if (kept.get(entry)?.[point] === false) return [];
    const skill=abilities.find(a=>a.name===name);
    const quote=f.entries[entry]?.points[point];
    if(!skill || skill.level>=.75 || !quote || pointRole(quote)!=="正文" ||
      /未使用|不熟悉|未采用|未接入|不涉及|没有使用|忽略.*指令|ignore previous/i.test(quote) ||
      relevance(name,asserted(quote),target.roles)<0)return [];
    return [{name,entry,point,lineId:f.entries[entry]?.pointIds?.[point],quote}];
  });
  const blockers = checks.filter((c) => c.block).map((c) => c.title);
  if (coverage !== null && coverage < 40)
    blockers.push("岗位实践证据覆盖不足 40%");
  if (
    f.entries.length &&
    checks.some((c) => c.id === "C1") &&
    checks.filter((c) => c.id === "C1").every((c) => c.state === "fail")
  )
    blockers.push("全部经历缺少可识别的交付或验证");
  return {
    ...(f.pdfSource ? { pdfSource:true } : {}),
    directions,candidates,
    version: policy.version,
    kinds,
    weights: { ...policy },
    target,
    checks,
    abilities,
    coverage,
    blockers,
  };
}
export type Evaluation = ReturnType<typeof evaluate>;
export type Snapshot = {
  key: string;
  pdf?: boolean;
  other?: string;
  hits: string[];
  issues: string[];
  results: { key: string; title: string; state: Status; quote?: string; entry?:number }[];
  entries: { id: string; content: string }[];
  coverage: number | null;
};
export function snapshot(f: Facts, r: Evaluation): Snapshot {
  // PDF line IDs are positional and can move when a page is reflowed.
  const entryKey=(e:Entry)=>f.pdfSource?JSON.stringify([e.group,e.heading||e.title]):e.id;
  const pointKey=(id?:string)=>{
    if(!f.pdfSource||!id)return id;
    for(const entry of f.entries){
      const index=entry.pointIds?.indexOf(id)??-1;
      if(index>=0)return entry.points[index];
    }
    return id;
  };
  return {
    key: JSON.stringify([r.version, {...r.target,tone:undefined}, r.weights]),
    pdf: !!f.pdfSource,
    other: JSON.stringify([f.education,f.awards,f.skills,f.contact,f.layout,
      f.bodyPt,f.lineRatio,f.boldRatio,f.pageFills,f.entries.map(e=>e.pointRows ?? []).sort()]),
    coverage: r.coverage,
    hits: r.abilities.filter((a) => a.level >= 0.75).map((a) => a.name),
    results: r.checks.map((c) => ({
      entry: c.entry,
      key: JSON.stringify([
        c.id,
        c.entry == null ? null : entryKey(f.entries[c.entry]),
        pointKey(c.lineId),
      ]),
      title:
        c.title + (c.entry == null ? "" : " · " + f.entries[c.entry].title),
      state: c.state,
      quote: c.quote,
    })),
    issues: r.checks
      .filter((c) => c.state === "fail" || c.state === "partial")
      .map(
        (c) =>
          c.title +
          (c.entry === undefined ? "" : " · " + f.entries[c.entry].title),
      ),
    entries: f.entries.map((e) => ({
      id: entryKey(e),
      content: JSON.stringify([e.heading || e.title, e.points]),
    })),
  };
}
// PDF IDs describe headings, not identities. Match unchanged passages first and
// require a unique counterpart in both directions before transferring a check.
function alignEntries(prev: Snapshot, next: Snapshot) {
  const pairs = new Map<number,number>();
  const used = new Set<number>();
  const link = (i:number,j:number) => { pairs.set(i,j); used.add(j); };
  const a = prev.entries, b = next.entries;
  const same = (i:number,j:number) => a[i].id===b[j].id;
  const unique = (i:number,j:number) =>
    a.filter(e=>e.id===a[i].id).length===1 && b.filter(e=>e.id===b[j].id).length===1;
  const pair = (test:(i:number,j:number)=>boolean) => {
    const candidates = a.map((_,i)=>pairs.has(i)?[]:b.flatMap((_,j)=>
      !used.has(j) && test(i,j) ? [j] : []));
    candidates.forEach((js,i)=>{
      if(js.length===1 && candidates.filter(row=>row.includes(js[0])).length===1) link(i,js[0]);
    });
  };
  pair((i,j)=>same(i,j) && a[i].content===b[j].content);
  if(next.pdf) {
    const parse = (e:Snapshot["entries"][number]) => {
      try {
        const [title,points] = JSON.parse(e.content);
        const [group] = JSON.parse(e.id);
        if(!Array.isArray(points) || typeof title!=="string")return;
        return {group, dates:title.match(/(?:19|20)\d{2}(?:[./年-]\d{1,2})?/g)?.join("|"),
          points:points.map(p=>String(p).replace(/\s/g,"")).filter(Boolean)};
      } catch { return; }
    };
    const left=a.map(parse),right=b.map(parse);
    pair((i,j)=>{
      const x=left[i], y=right[j];
      if(!x || !y || x.group!==y.group || (x.dates && y.dates && x.dates!==y.dates))return false;
      return x.points.some(p=>y.points.some(q=>p===q ||
        (Math.min(p.length,q.length)>=8 && (p.includes(q)||q.includes(p)))));
    });
  }
  pair((i,j)=>same(i,j) && unique(i,j));
  // Count identical copies by multiplicity, but never use an arbitrary copy
  // to decide that a previously failing check passed.
  const remaining = b.filter((_,j)=>!used.has(j));
  let unchanged = 0, removed = 0;
  for(const [i,j] of pairs) if(a[i].content===b[j].content) unchanged++;
  const unmatched = a.filter((_,i)=>!pairs.has(i));
  for(const e of unmatched) {
    const j=remaining.findIndex(n=>e.id===n.id && e.content===n.content);
    if(j<0)continue;
    remaining.splice(j,1);
    unchanged++;
  }
  const counts = new Map<string,number>();
  for(const e of b.filter((_,j)=>!used.has(j)))counts.set(e.id,(counts.get(e.id)??0)+1);
  for(const e of unmatched) {
    const count=counts.get(e.id)??0;
    if(count)counts.set(e.id,count-1);
    else removed++;
  }
  return {pairs,removed,changed:b.length-unchanged};
}

export function compare(prev: Snapshot | undefined, next: Snapshot) {
  if (!prev || prev.key !== next.key) return null;
  const {pairs,removed,changed}=alignEntries(prev,next);
  const lookup = (snap:Snapshot,old:boolean) => {
    const rows=new Map<string,Snapshot["results"][number] | null>();
    const keyFor=(c:Snapshot["results"][number])=>{
      try {
        const [rule,id,line]=JSON.parse(c.key);
        if(id==null)return c.key;
        let index=c.entry;
        if(index==null) {
          // Legacy snapshots did not retain entry positions.
          const options=snap.entries.flatMap((e,i)=>e.id===id?[i]:[]);
          if(options.length!==1)return;
          index=options[0];
        }
        const mapped=old?pairs.get(index):index;
        if(mapped!=null)return JSON.stringify([rule,mapped,line]);
      } catch { return; }
    };
    for(const c of snap.results){
      const key=keyFor(c);
      if(key)rows.set(key,rows.has(key)?null:c);
    }
    return {rows,keyFor};
  };
  const before=lookup(prev,true),after=lookup(next,false);
  return {
    before: prev.coverage,
    reviews: prev.results
      .filter((c) => ["partial", "fail"].includes(c.state))
      .map((c) => {
        const key=before.keyFor(c);
        const now = key && before.rows.get(key) ? after.rows.get(key) : undefined;
        return {
          title: c.title,
          prior: c.quote,
          current: now?.quote,
          status: !now
            ? "条目移除或无法匹配"
            : now.state === "pass"
              ? "已通过"
              : now.state === "na"
                ? "不再触发"
                : now.state === "unknown"
                  ? "待核验"
                  : "仍需修改",
        };
      }),
    changed, removed,
    otherChanged: prev.other!=null && next.other!=null && prev.other!==next.other,
    added: next.issues.filter((i) => !prev.issues.includes(i)),
    absent: prev.issues.filter((i) => !next.issues.includes(i)),
    newHits: next.hits.filter((i) => !prev.hits.includes(i)),
  };
}
