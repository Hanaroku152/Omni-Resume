// Status and attribution must describe the paper itself. A cited venue,
// future submission or workshop doesn't establish a main-track acceptance.
export function publication(head: string, text: string, leadEvidence: boolean) {
  const all = head + "。" + text;
  if (/未发表|未录用|未接收|未被录用|未被接收|未被接受|未接受|拟发表|拟录用|未正式发表|已投稿待|尚在评审|撤稿|已拒|被拒|非本人|仅复现|他人论文|本人仅旁听|学生论文|仅协助排版|导师论文|not (?:yet )?(?:accepted|published)|rejected/i.test(all) ||
      !/已发表|正式发表|已刊登|发表[于在]|已录用|已接收|被[^。；]{0,40}(?:接收|录用)|\bpublished\b|\baccepted\b/i.test(all)) return;
  if (/仅预印本|仅投稿|尚未见刊且未录用|仅上传|仅挂出|仅在.{0,8}公开/.test(all)) return;
  const venue = [head, ...text.split(/[。；\n]/).filter(s => /发表|录用|接收|published|accepted/i.test(s))]
    .filter(s => !/参考|引用|对标|复现.{0,12}论文|计划投稿|拟投/.test(s)).join(" | ");
  if (/arxiv|预印本/i.test(venue) && !/录用|接收|accepted/i.test(venue)) return;
  const workshop = /Workshop|研讨会|非主会|Findings|附属会议/i.test(venue);
  const top = !workshop && /CCF\s*[- ]?A\b|\b(?:NeurIPS|ICML|ICLR|CVPR|ICCV|ACL|EMNLP|SIGCOMM|OSDI|SOSP|AAAI|IJCAI|KDD|SIGIR|The Web Conference|VLDB|SIGMOD|ICSE|FSE|ISSTA|PLDI|NSDI)\b|(?:^|[|｜·，,]|发表于|被)\s*(?:Nature|Science)(?=\s*(?:$|[|｜·，,。]|已|录用|接收|20\d\d))/i.test(venue);
  const lead = /一作|第一作者|first author|主导.{0,10}(?:研究|方法|实验|模型|算法)|负责核心/i.test(all) || leadEvidence;
  const author = /(?:共同|第[一二三四五六七八九十]|通讯|合作|联合)?作者|二作|三作|author|本人(?:负责|参与)|负责.{0,12}(?:方法|模型|实验|证明|研究)|参与.{0,8}(?:研究|实验|撰写)/i.test(all);
  if (!(author || lead) || !(top || workshop || /期刊|会议|学报|发表于|\bSCI\b|EI收录|CCF|IEEE|ACM/i.test(venue))) return;
  const primary = lead && !/非第一作者|非一作|并非一作|非共同一作/.test(all);
  return {rare: top && primary, points: workshop ? 0.5 : top && primary ? 3 : primary || top ? 1.5 : 1};
}

const ids = (text: string) => Array.from(text.matchAll(/(?:#|\/pull\/|PR\s+)(\d+)/gi), m => m[1]);
const canonical = (s: string) => s.normalize("NFKC").toLowerCase().trim().replace(/^(?:https?:\/\/)?github\.com\//,"").replace(/\/pull\/\d+.*$|\.git$|\/$/,"");
export function repositoryKey(name: string, text: string) {
  const urls = [...new Set(Array.from(text.matchAll(/github\.com\/([\w.-]+\/[\w.-]+)\/pull\/\d+/gi), m => canonical(m[1])))];
  return urls.length === 1 ? urls[0] : canonical(name);
}
export function coveredByProgram(plans: string[], repository: string, text: string) {
  const key = repositoryKey(repository, text);
  const changes = ids(text);
  if (!key) return false;
  return plans.some(plan => {
    const normalized = plan.normalize("NFKC").toLowerCase().replace(/(?:https?:\/\/)?github\.com\//g, "");
    const parts = normalized.split(/[^\p{L}\d_./-]+/u);
    const same = parts.some(p => canonical(p) === key) ||
      (/[\u4e00-\u9fff]/.test(key) && normalized.includes(key));
    if (!same) return false;
    const linked = ids(plan);
    return !linked.length || !changes.length || changes.every(id => linked.includes(id));
  });
}

// Count a metric only in the clause where the product owns it.
export function ownMetrics(sentences: string[], external: string[]) {
  return sentences.flatMap(s => s.split(/,(?!\d{3}\b)|[，;；。]/)).filter(s =>
    !/参考项目|对照产品|对照组|竞品|对标|参照|行业平均|第三方|他人|上游|所在平台|全公司|公司整体|预估|潜在|模拟|压测|并发用户|虚拟用户|测试账号|未达到|不足|少于|低于|不到|预计|希望|计划|目标(?!检测|识别|跟踪)|尚未|不超过|不及|未满|未突破/.test(s) &&
    !external.some(q => q.includes(s.trim()) || s.includes(q)),
  ).map(s => s.replace(/(?:从|由)\s*\d[\d,.]*\s*[万千k]?\+?\s*(?:增至|提升至|增长至|升至|降至|到|→|->)\s*/gi, ""));
}
