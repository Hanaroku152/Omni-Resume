// Match the built-in example exactly. Real names, employer names and ordinary phone numbers are not placeholders.
export function placeholderMatches(text: string) {
  return text.matchAll(
    /(?<!\d)123[ \u00a0\u2009\u202f-]*4567[ \u00a0\u2009\u202f-]*8910(?!\d)|[\w.+-]+@example\.com(?![\w.-])|20\d\d[.年/-](?:[01x]?x|x\d)(?!\w)|202X|20XX|X\s*等奖|\[填写[^\]]*\]|填写(?:熟悉|使用|常用|相关|其他|与)[^。；\n]{0,26}/gi,
  );
}

export function hasPlaceholder(text: string) {
  return !placeholderMatches(text).next().done;
}
