import { asserted, comparisonEvidence, singleWriteSync } from "./claims";

export function contributionAction(point: string) {
  const text = asserted(point);
  return /(?:负责|实现|设计|开发|构建|搭建|排查|部署|复现|修复|提出|新增|重构|维护|主导|编写|完成|引入|验证|改为|提取|切分|标注|重建|绑定|合并|implemented|developed|built).{2,}/i.test(text) ||
    /(?:为|给|对).{1,24}(?:增加|接入|加入|补充|改造).{2,}|(?:增加|加入|补充).{0,12}(?:重试|幂等|用例|告警|校验)/.test(text);
}

export function pointRole(text: string) {
  const t = text.trim();
  if (
    /^(?:产品|项目|业务|团队|公司|系统)?(?:背景|简介|概述|介绍|概况|说明|background|overview)\s*[:：]/i.test(
      t,
    ) &&
    !/本人|我负责|我主导|由我/.test(t)
  )
    return "背景";
  if (/^(技术栈|开发环境|技术选型列表|相关技能|tools|stack)\s*[:：]/i.test(t))
    return "技能";
  if (/^[^，。；！？,;]{2,32}[:：]$/.test(t)) return "小标题";
  return "正文";
}

export function taskGroups(points: string[]) {
  const groups: { context: string; lines: string[] }[] = [];
  let startTask = true;
  let context = "",
    heading = "";
  for (const original of points) {
    const role = pointRole(original);
    const text = asserted(original).trim();
    if (!text) continue;
    if (role === "背景") {
      heading = "";
      context = text;
      startTask = true;
      continue;
    }
    if (role === "技能") continue;
    if (role === "小标题") {
      heading = text;
      continue;
    }
    const label = text.match(/^([^，。；！？,:：]{2,24})[:：]/)?.[1];
    const separate =
      label &&
      !/^(职责|任务|工作内容|实现|方案|成果|效果|结果|验证|个人贡献|难点|解决方案|优化前|优化后)$/.test(
        label,
      );
    if (startTask || heading || separate)
      groups.push({ context: context + heading, lines: [] });
    startTask = false;
    groups[groups.length - 1].lines.push(text);
    heading = "";
  }
  return groups;
}

export function contradictsBaseline(comment: string, source: string, quote?: string) {
  const clauses = source.split(/[，。；;]|,(?!\d)/);
  const focused = clauses.filter(c=>quote && c.includes(quote));
  const metric = /(?:P\d{2,3}|延迟|吞吐|QPS|帧率|耗时|峰值|准确率|召回率)/ig;
  const measurements = clauses.filter(c=>/\d/.test(c));
  const named = measurements.filter(c=>c.match(metric)?.some(m=>comment.toLowerCase().includes(m.toLowerCase())));
  const claim = measurements.length>1 && named.length===1 ? named[0] :
    measurements.length>1 && focused.length===1 ? focused[0] : source;
  // A measured operating point makes no before/after claim.
  if (/(?:缺少|未给出|未提供|补充|补上)(?:改造前|优化前|对照)?基线/.test(comment) &&
      /(?:P\d{2,3}|延迟|吞吐|QPS|帧率|耗时|峰值|准确率|召回率)[^。；]{0,14}\d/i.test(claim) &&
      !/提升|提高|降[低至到]|下降|减少|缩短|加快|加速|相比|对比|基线|增[加长]|优于|→|改进|改善|翻倍|由.+到/.test(claim)) return true;
  const reference = source.match(/(?:相比|相较于|对比基线为|对照组为|相对于|对照版本为)([^，。；]{2,42})/);
  if (reference && !/未对比|尚未|计划|拟对比|待验证|不确定/.test(source)) {
    const norm = (s:string) => s.replace(/\s/g,"").toLowerCase();
    const named = comment.match(/(?:未说明|未交代|缺少|没写明)(?:对照组?|基线|比较对象)(?:是|为|是否为)([^，。；？]{2,40}?)(?:还是|或|[，。；？]|$)/);
    if (named && norm(reference[1]).includes(norm(named[1]))) return true;
    if (/未说明对照组[。，]|未给出对照基线[。，]|没有对照对象[。，]/.test(comment) &&
        !/负载|环境|版本号|统计|口径|样本|具体范围/.test(comment)) return true;
  }
  const evidence = comparisonEvidence(source);
  const asks = /(?:补充|补上|补齐|缺少|未(?:写明|说明|给出|交代)|没有|缺乏|交代一下|请注明|需说明)(?:基本|具体|实验的|相同的|相应的|本次)?/;
  if (singleWriteSync(source) && /(?:消除|减少|避免).{0,8}双写/.test(comment) &&
      /量化|前后对照|对照实验/.test(comment) && !/延迟|吞吐|一致性|恢复|重试/.test(comment)) return true;
  if (evidence.comparable && /(?:把|将)(?:已有的)?(?:测试|评测|对照)条件.{0,14}(?:放在一起|放到一起|写在一起|并列|放在同一句)/.test(comment)) return true;
  for (const clause of comment.split(/[，。；]/)) {
    const request = asks.exec(clause);
    if (!request || /(?:无需|不用|不必|不需要)$/.test(clause.slice(0,request.index))) continue;
    const object = clause.slice(request.index + request[0].length);
    if (evidence.comparable && /^(?:测试条件|评测条件|对照条件|前后对照|测试场景)(?:$|和|与|以便|来|[、：])/.test(object)) return true;
    if (evidence.size && /^(?:样本量|样本数量)/.test(object)) return true;
    if (evidence.images && /^图片数量/.test(object)) return true;
    if (evidence.questions && /^(?:题集规模|测试集大小)/.test(object)) return true;
    if (evidence.corpus && /^(?:是否使用|是否采用)?同一(?:题集|数据集)/.test(object)) return true;
  }
  return (
    evidence.pair &&
    /(?:缺(?:乏|少)?|未(?:给出|列出|说明|提供|写明)|没有|补充|补上|补齐)(?:了|任何|原始|优化前的|对照|具体|性能|样本和|样本与|样本及|样本、){0,3}(?:基线|起点值|优化前的数值)(?!条件|环境|口径|是否)/.test(
      comment,
    )
  );
}

type ProjectSource = { heading?: string; title?: string; points: string[] };

export function projectScope(e: ProjectSource) {
  const heading = [e.title, e.heading].join(" ");
  const text = heading + " " + e.points.map(asserted).join(" ");
  if (/团队项目|团队开发|小组项目|合作项目|团队合作|团队协作|共同开发|合作开发|多人协作|与.{1,10}(?:同学|同伴|成员)合作|团队分工|[2-9二两三四五六七八九]人(?:团队|小组)/.test(text)) return "team";
  if (/非个人|并非独立|非独立/.test(text)) return "unknown";
  if (/个人(?:开源|项目|作品|开发|独立)|独立(?:开发|完成|项目)|solo project|personal project/i.test(heading)
    || /独立(?:开发|完成)(?:了)?(?:整个|该|本)(?:系统|项目|应用)/.test(text)) return "solo";
  return "unknown";
}

// The number of listed projects is not a missing qualification. Keep advice
// about an extra test, feature or scenario inside an existing project.
export function asksForMoreProjects(text: string) {
  const proposal = text.replace(/(?:无需|不用|不必|不建议|不需要|不要求|已经|已|独立)(?:再)?(?:做|写|补|增加|补充|完成|开发)/g, "");
  return /项目(?:经历|数量|个数)?(?:太少|偏少|数量不足)|项目数量不足|凑够.{0,3}个项目/.test(proposal) ||
    /(?:再做|再写|再加|新增|新做|另做|新建|新开|再补|增加|补充|完成|开发|补做|还缺|缺少|添加|扩充)(?:一个|一段|第二个|第三个|两段|两个|一项|新的|一份|1个|2个|3个|至少一个|额外的|更多)[\w\u4e00-\u9fa5 ]{0,14}项目(?:经历)?(?!中|的|内|功能|模块|测试|验证|场景|细节|需求)/.test(proposal);
}

export function unsupportedDivision(text: string, entries: ProjectSource[]) {
  if (entries.some(e => projectScope(e) !== "team" &&
      /接手任务|接手后|与.{0,8}联调|实现、联调/.test(text) &&
      !/接手|联调/.test(e.points.join(" ")))) return true;
  const division = /分工|与同伴|团队职责|个人与团队|团队与个人|和队友/.test(text);
  const vague = /(?:个人边界|职责边界|个人贡献|个人职责|个人负责的部分).{0,8}(?:待|不明|不清|模糊|需|难)|(?:缺少|未说明|未交代|核实|明确).{0,5}(?:个人边界|职责边界|个人职责)/.test(text);
  if (!division && !vague) return false;
  return entries.some(e => projectScope(e) === "solo" || (division && projectScope(e) === "unknown"));
}
