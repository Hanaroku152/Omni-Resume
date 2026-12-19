import {ambiguousLatency} from "./proofAdvice";
import {asserted, unsupportedSplit} from "./claims";
import type { Entry } from "./engine";
import type { WorkRecord } from "./experience";
import { pointRole, unsupportedDivision } from "./structure";

export function entryReview(
  e: Entry,
  job?: WorkRecord,
  assessment?: string,
  design?: string,
) {
  const points = e.points.filter(p=>pointRole(p)==="正文").map(asserted).filter(p=>/[a-z0-9一-龥]/i.test(p));
  const text = points.join("。");
  const topics = points
    .map((p) => p.replace(/^[•●▪◦]\s*/,"").match(/^([^：:。；，]{2,22})[：:]/)?.[1])
    .filter(t => t && !/^(?:我的职责|职责|个人职责|主要职责|工作职责|项目职责)$/.test(t));
  const subject = [...new Set(topics)].slice(0, 2).join("和");
  // A task inventory says little about quality. Prefer a grounded design judgement
  // when the primary assessment just lists duties or generalises across unrelated tasks.
  const usable = (s?: string) =>
    s &&
    !(job && !job.owned && /独立负责|独立完成|承担完整交付|主导了|职责明确|交付边界清楚/.test(s)) &&
    s.length <= 98 && !unsupportedSplit(s,text) &&
    !(job && (job.ownership ?? 0) < 15 && /独立负责|主导了|独立完成|独自承担/.test(s)) &&
    (job || !unsupportedDivision(s, [e])) &&
    !/建议|补充|可以先|改写|教程复刻|照搬|(?:其他|其余|所有|全部).{0,8}(?:缺少|缺乏|都没|均未)/.test(
      s,
    )
      ? s
      : "";
  const primary = usable(assessment);
  const inventory =
    /^你(?:负责|参与|完成|实现|开发)/.test(primary) &&
    !/独立|体现|证明|价值|优势|清楚|明确|难以|尚|但|不足|亮点/.test(primary);
  const genericGap = /缺少验证|验证不足|缺少指标|未给出指标|缺少对照/.test(primary);
  const model = (!inventory && !genericGap && primary) || usable(design) || (genericGap ? "" : primary);
  if (job) {
    if (!job.merit)
      return "这段经历只有岗位信息或背景介绍，暂时看不出具体交付。";
    if (model) return model;
    const focus = subject || "这段工作";
    if (!job.relevant)
      return (
        focus +
        "与目标岗位的核心职责关联有限。" +
        (job.owned ? "个人分工比较清楚。" : "")
      );
    const regression = points.find(p=>/回归用例/.test(p));
    const issue = points.find(p=>/漏读|重复提交|写冲突/.test(p) && /改用|改为/.test(p));
    if (regression && issue) {
      const label = issue.match(/^([^：:。；，]{2,18})[：:]/)?.[1];
      if (label) return "「"+label+"」这段写清了问题成因和修复方法。联调时还考虑了异常场景，体现了你对接口可靠性的关注。";
    }
    if (/(?:复现|排查|定位).{0,12}(?:故障|异常|错误)/.test(text) && /回归验证|故障注入/.test(text))
      return (
        focus + "体现了处理异常的能力。从复现故障到回归验证，修复效果有据可查。"
      );
    if (job.owned && job.measured)
      return focus + "有明确的个人分工，也有可核对的结果。" + job.summary;
    if (job.owned) return focus + "能看出你负责的环节。" + job.summary;
    return subject
      ? "能看出团队在做" + subject + "，个人负责的部分还不够明确。"
      : job.summary;
  }
  if (model) return model;
  const common =
    /苍穹外卖|瑞吉外卖|黑马(?:商城|点评)|谷粒商城|外卖系统|电商商城|秒杀商城|图书管理系统/.test(
      e.title,
    );
  const extra =
    /故障注入|对照组|冲突|回归|压测|复现|幂等|消融|实测|相比|改用|瓶颈|重试|超卖|并发验证/.test(
      text,
    );
  const contrast = text.match(
    /(?:由|从)\s*[\d,.]+\s*(?:道|条|次|%|ms|秒|MB)?\s*(?:增至|降至|提高到|提升至|缩短至)\s*[\d,.]+\s*(?:道|条|次|%|ms|秒|MB)?/i,
  )?.[0];
  const benchmark = points.find(
    (p) => /P(?:95|99)/i.test(p) && /连接|请求量|并发数|QPS/.test(p),
  );
  const latency = benchmark?.match(
    /P(?:95|99)\s*延迟(?:为|约)?\s*[\d.]+\s*(?:ms|毫秒|秒)/i,
  )?.[0];
  if (
    common &&
    !extra &&
    !contrast &&
    !latency &&
    /登录|下单|购物车|增删改查|订单管理|商品管理|用户管理/.test(text) &&
    points.length <= 3 &&
    text.length < 130 &&
    !/上线|落地|用户反馈|真实用户/.test(text)
  )
    return "题材常见，现有功能与入门练习重合较多。仅凭这些描述，很难看出你独立解决了什么难题。";
  const prefix = common && !/常见|同质化|雷同/.test(model) ? "题材常见。" : "";
  if (latency)
    return (
      prefix +
      (benchmark?.match(/^([^：:。；，]{2,22})[：:]/)?.[1] || "性能测试") +
      "的亮点是明确了负载条件。" +
      latency +
      (benchmark && ambiguousLatency(benchmark) ? "，还需要明确计时范围，才能与其他方案比较。" : "，可与负载和计时范围相同的方案比较。")
    );
  if (contrast && /同一|相同|同样/.test(text))
    return (
      prefix +
      "在相同条件下，" +
      (points
        .find((p) => p.includes(contrast))
        ?.split(/[，。；：]/)
        .find((t) => t.includes(contrast) && t.length <= 38) ||
        "指标" + contrast) +
      "，能看出方案调整带来的实际收益。"
    );
  if (!text) return prefix + "项目的实现和验证过程尚不清楚。";
  if (/\bPR\s*#?\d+/i.test(text) && /修复|提交|新增|改进|实现/.test(text)) {
    const anchor = text.match(/\bPR\s*#?\d+/i)?.[0];
    return prefix + anchor + (/已合并|已采纳|已合入/.test(text)
      ? " 等改动有上游采纳记录，贡献范围可以追溯。"
      : " 等提交提供了具体修改线索，尚不能据此确认上游采纳情况。");
  }
  const focus = subject || "这项实践";
  if (extra)
    return (
      prefix +
      focus +
      "涉及具体的工程难点。" +
      (/回归|压测|故障注入/.test(text)
        ? "测试记录让方案的可靠性更容易判断。"
        : "项目的价值主要体现在对实际约束的处理上。")
    );
  return (
    prefix +
    focus +
    (/上线|验收|用户反馈/.test(text)
      ? "有交付或使用记录，实际用途比较清楚。"
      : "主要展示了基础功能，技术难点和方案取舍还不突出。")
  );
}
