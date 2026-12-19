import type { Facts } from "../engine";

const programming = /(?:ACM\s*[-/·]?\s*)?(?<![a-z])(?:ICPC|CCPC)(?![a-z])|国际大学生程序设计竞赛|国际大学生程序设计大赛|中国大学生程序设计竞赛|ACM\s*(?:程序设计|亚洲|区域|国际大学生)|\b(?:IOI|NOI)\b/i;
const result = /(?:[金银铜](?:牌|奖)|[一二三特]等奖|冠军|亚军|季军|Outstanding Winner|\b(?:gold|silver|bronze)(?:\s+medal)?\b)/i;
const excluded = /指导(?:学生|学弟|学妹|他人|教师)|辅导|培训|带教|曾任教练|担任教练|命题人|评委|志愿者|队友曾|他人|候选|教练带队|指导老师|担任指导|指导队伍|校内选拔|他校|参赛目标|未曾获得|未取得|未拿到|尚无|没有获得|仅参赛|没能获得|拟获|预计|目标(?!检测|识别|跟踪)|有望|计划|申请|力争|冲击|未获|未能|未拿|未得|没获|无缘|落选|尚未|模拟|示例|模板|争取|仅入围|未通过|not awarded|did not win/i;

// Separators often split competition, round and placement across table cells.
// Join only a placement or a round, never carry the previous event into a new one.
function events(text: string) {
  const out: string[] = [];
  for (const line of text.split(/[\n。;；]/)) {
    let pending = "";
    for (const cell of line.split(/[、|｜,，]/).map(s => s.trim()).filter(Boolean)) {
      if (pending && /^(?:本人|我负责|负责|主导|独立)/.test(cell) && result.test(pending) && !result.test(cell)) {
        pending += "，" + cell;
        continue;
      }
      const continuation = /^(?:获(?:得)?|荣获|斩获|拿下|亚洲|Asia|区域赛|全国总决赛|全球总决赛|世界总决赛|World Finals|省级|国家级|国赛|全国|第?\d+届|[\s·-])*?(?:[金银铜][牌奖]|[一二三特]等奖|冠军|亚军|季军|Gold|Silver|Bronze|Outstanding Winner|$)/i;
      if (pending && !/奖学金/.test(pending) && !result.test(pending) && continuation.test(cell)) pending += " " + cell;
      else {
        if (pending) out.push(pending);
        pending = cell;
      }
    }
    if (pending) out.push(pending);
  }
  return [...new Set(out)];
}

const compact = (s: string) => s.normalize("NFKC").replace(/[\s|,]/g, "").toLowerCase();
export function competitions(f: Facts) {
  const scored = [];
  for (const reason of events(f.awards ?? "")) {
    const s = reason.normalize("NFKC");
    if (!result.test(s) || excluded.test(s) || /奖学金|校赛|校内|校级|预选|选拔赛|邀请训练|模拟赛|网络赛/.test(s)) continue;
    const cites = f.achievementEvidence?.filter(([ref,,q]) => ref === "award" && compact(s).includes(compact(q)));
    if (cites?.some(([,k]) => k === "externalResult")) continue;
    const gold = /金[牌奖]|冠军|[一特]等奖|\bgold\b/i.test(s);
    const silver = /银[牌奖]|亚军|二等奖|\bsilver\b/i.test(s);
    if (programming.test(s) && !/挑战杯|Kaggle|数学建模|创新创业|RoboMaster/i.test(s)) {
      const world = /World Finals|全球总决赛|世界总决赛|\bIOI\b/i.test(s);
      const major = /区域|亚洲|Asia|Regional|全国|总决赛|国家级|国赛|\bNOI\b/i.test(s);
      const points = world ? 3 : major ? gold ? 2.5 : silver ? 1.5 : 1 : gold ? 1.5 : silver ? 1 : 0.5;
      scored.push({reason, points});
      continue;
    }
    const eligible = /国家级|全国|国赛|国家一等|Kaggle|Outstanding Winner/i.test(s) ||
      (gold && /省级|省赛|省一等奖|区域赛/.test(s));
    if (!eligible) continue;
    const linked = cites?.some(([,k,q]) => k === "contestFit" && result.test(q) &&
      /实现|开发|构建|优化|训练|设计|搭建|验证|编写|部署|调优|调度|回归|测试|重构/.test(q));
    scored.push({reason, points: linked ? 1 : 0.5});
  }
  return scored;
}
