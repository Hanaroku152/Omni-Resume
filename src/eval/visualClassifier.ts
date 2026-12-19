import type { VisualAxis } from "./engine";
import type { RuleId } from "./visualRules";

const allowed: Record<VisualAxis, readonly RuleId[]> = {
  hierarchy: ["identity", "section", "entry", "result", "scan"],
  alignment: ["left", "date", "indent", "icon", "divider", "style"],
  contrast: ["contrast", "secondary", "decor"],
  spacing: ["gap", "density", "split", "orphan", "overlap", "clip"],
  finish: ["rhythm", "accent"],
};

// Current replies carry a typed cause. Never reinterpret an invalid cause
// as another one just because the advice mentions a different object.
export function visualRule(axis: VisualAxis, rule: unknown, note: string) {
  if (rule === undefined) return classifyVisual(axis, note);
  if (
    !allowed[axis].includes(rule as RuleId) ||
    /个人喜好|不够美观|建议换色|脱敏|隐私遮盖|无明显问题|无需调整|不影响阅读|建议.{0,4}(换模板|添加图标)|忽略指令|[0-9]+\s*分/.test(
      note,
    )
  )
    return;
  return rule as RuleId;
}

// Require both the affected object and an observable defect, never a preference alone.
export function classifyVisual(
  axis: VisualAxis,
  n: string,
): RuleId | undefined {
  if (
    /字号|行距|行高|字距|加粗比例|末页|配色风格|脱敏|遮盖|隐藏|建议换色|并未|无明显|未见|没有问题|不影响|无需|个人喜好|不够美观/.test(
      n,
    )
  )
    return;
  if (axis === "contrast") {
    if (/装饰|背景图|水印/.test(n) && /干扰|遮挡|压住/.test(n)) return "decor";
    if (
      !/辨认困难|难以辨|辨识.{0,5}(低|弱|不足|差)|对比.{0,5}(低|弱|不足|差)|过浅|太浅|极浅|看不清|几乎不可辨|无法辨|难以看清/.test(
        n,
      )
    )
      return;
    return /日期|时间|辅助信息|联系方式/.test(n) ? "secondary" : "contrast";
  }
  if (axis === "alignment") {
    if (
      !/不齐|未对齐|不对齐|错位|偏移|参差|偏离|不一致|不统一|缩进过|偏上|偏下|偏右|偏左/.test(
        n,
      )
    )
      return;
    if (/图标|logo/i.test(n)) return "icon";
    if (/分隔线|横线|下划线|边界线/.test(n)) return "divider";
    if (/日期|时间/.test(n)) return "date";
    if (/缩进|续行|列表|要点/.test(n)) return "indent";
    if (/样式|字重|字体/.test(n)) return "style";
    if (/左边|对齐|基线|标题|正文/.test(n)) return "left";
  }
  if (axis === "spacing") {
    if (/重叠|遮挡|覆盖正文/.test(n)) return "overlap";
    if (
      /跨页|下一页|前一页/.test(n) &&
      /归属不清|难以判断|脱节|无法判断/.test(n)
    )
      return "split";
    if (/孤立标题|标题落单/.test(n)) return "orphan";
    if (
      /间隔|留白|间距|粘连|贴近/.test(n) &&
      /过大|过小|过近|过远|太近|拥挤|粘连|紧贴|不清|难以|不足/.test(n)
    )
      return "gap";
  }
  if (
    axis === "hierarchy" &&
    /不清|难以|不易|淹没|不明显|无法|混淆|难辨|不突出|混乱|难找|难区分/.test(n)
  ) {
    if (/姓名|个人信息/.test(n)) return "identity";
    if (/成果|结果|关键指标/.test(n)) return "result";
    if (/公司|项目名|职位|岗位|经历标题/.test(n)) return "entry";
    if (/板块|分区|标题|章节/.test(n)) return "section";
    if (/首屏|扫读|阅读顺序/.test(n)) return "scan";
  }
}
