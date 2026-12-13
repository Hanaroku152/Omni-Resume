// Select one education record so that grades and school stay with the degree.
const levels = [
  { label: "博士", pattern: /博士(?!后)|\bPh\.?D\b/i, points: 20 },
  {
    label: "硕士",
    pattern:
      /硕士|专硕|学硕|硕研|研[一二三]|\b(?:Master(?:'s)?|M\.?Sc|MEng|MBA)\b/i,
    points: 12,
  },
  {
    label: "研究生（层次未注明）",
    pattern: /研究生(?!会|考试|招生)/,
    points: 6,
  },
  {
    label: "本科",
    pattern: /本科|学士|\b(?:Bachelor(?:'s)?|B\.?Sc|BEng)\b/i,
    points: 0,
  },
  { label: "专科", pattern: /专科|大专|高职/, points: -12 },
];
export function educationRecord(text: string) {
  const records: { text: string; index: number }[] = [];
  for (const raw of text.split(/[\n；;]/)) {
    const line = raw.trim();
    if (!line) continue;
    // Ignore prospective qualifications, including suffixes such as 硕士（拟录取）.
    if (
      /拟录取|待入学|尚未入学|申请中|未入学/.test(line) &&
      !/本科.*硕士|硕士.*博士/.test(line)
    )
      continue;
    const clean = line.split(
      /计划(?=.{0,15}(?:读|申请|考|赴|硕士|博士|研究生))|拟攻读|准备考|目标院校|意向|拟录取|申请(?:攻读|硕士|博士|研究生)|报考|考取|备考|考研|希望攻读|硕士生导师|博士生导师|硕士研究生入学考试/,
    )[0];
    const index = levels.findIndex((level) => level.pattern.test(clean));
    const last = records.at(-1);
    if (index < 0 && last && !/大学|学院|学校/.test(clean))
      last.text += " " + clean;
    else if (
      last?.index === -1 &&
      index >= 0 &&
      !/大学|学院|学校/.test(clean)
    ) {
      last.index = index;
      last.text += " " + clean;
    } else if (clean) records.push({ text: clean, index });
  }
  const best = records.sort(
    (a, b) =>
      (a.index < 0 ? levels.length : a.index) -
      (b.index < 0 ? levels.length : b.index),
  )[0];
  const source = best?.text || "";
  const level = levels[best?.index ?? -1];
  const studying =
    /在读|攻读|预计毕业|预计.*毕业|预毕业|至今|在学|目前就读|expected|present|candidate|研[一二三]|研修中|在校生/i.test(
      source,
    );
  return {
    source,
    degree: level ? level.label + (studying ? "在读" : "") : "",
    points: level
      ? Math.round(level.points * (studying && level.points > 0 ? 0.65 : 1))
      : -15,
  };
}
