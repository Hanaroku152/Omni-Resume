# 原稿批注调研与实现建议

2026-12-13 · 初始调研与设计提案。下文的约束描述改造前的实现，现行协议见 [MVP 使用说明](MVP.md)。

一条审阅意见可引用多个证据。文字、版面、缺失信息分别使用不同的定位方式。批注是给读者的解释，分数按规则判定统计，同一条证据出现三处也只计一次判定。

## 可借鉴的实现

| 实现 | 可用能力 | 在 Omni-Resume 中的取舍 |
|---|---|---|
| [Zotero](https://www.zotero.org/support/pdf_reader) | 高亮、下划线、边注、返回原文 | 用于阅读交互参考。原稿默认低干扰，选中批注后显示相关证据 |
| [Hypothesis](https://web.hypothes.is/blog/fuzzy-anchoring/) | 引文、上下文和字符位置组合定位 | 同一文档复评时重找原文，遇到歧义保留待确认 |
| [Recogito Text Annotator](https://github.com/recogito/text-annotator-js) | 文本选区、重叠命中、React 封装 | 编辑器手动选词可试用。仅有位图的报告不能直接按文本选区操作 |
| [Annotorious](https://annotorious.dev/react/component-reference/) | 图片矩形和多边形 | 后续开放手动画框时评估。自动生成的几何区域可直接画 SVG |
| [React PDF Highlighter Extended](https://github.com/XiaoweiQian/react-pdf-highlighter-extended) | PDF.js 文本与区域高亮、独立于视口的坐标 | 未来支持外部 PDF 时再评估。当前直接采集 DOM |
| [W3C Web Annotation](https://www.w3.org/TR/annotation-model/) | 多目标、引文和位置选择器 | 内部采用简化结构，不宣称符合完整标准 |

## 当前约束

- src/eval/deep.ts 要求每条经历或页面恰好一个判定和一段引用，重复编号会被拒绝。保留判定唯一性，把多个批注放在该判定的 comments 数组中。
- src/eval/manuscript.ts 将引用归并到一个 lineId，重复文本会命中第一处。将 ID 保留为检索范围，另存引文及前后文。
- src/eval/paperView.js 使用整个区域作为按钮。同一段中的多个按钮互相遮挡。把高亮几何与交互分离，侧栏、页边标记与 SVG 共用 commentId。

## 建议协议

```ts
type Target =
  | { kind: "quote"; blockId: string; exact: string; prefix?: string; suffix?: string }
  | { kind: "region"; page: number; boxes: [number, number, number, number][] }
  | { kind: "scope"; level: "entry" | "section" | "document"; id?: string }
type Comment = {
  id: string
  issue: string
  suggestion: string
  targets: Target[]
}
type Verdict = {
  ruleId: string
  subjectId: string
  state: "pass" | "partial" | "fail" | "na" | "unknown"
  comments: Comment[]
}
```

模型只引用可见原文和已提供的 ID。文字偏移与矩形由脚本生成。视觉意见可引用页面和相邻实体 ID，由脚本计算间距、对齐线与空白区域。无法验证的证据不参与自动判分。缺项由规则基于已解析范围判定，归属章节或全文。

## 渲染与复评

1. 从同一次预览快照生成截图和文本索引。遍历文本节点，保留标准化文本到 DOM 节点及 UTF-16 偏移的映射。处理粗体、链接、空格、换行和组合字符。不同页用各自页面原点。
2. 现有截图副本在模型返回前就被释放。可以在采集时建立分段字符边界索引并只保存在内存，或保留不可变副本直到评测结束。先对两种方案测量耗时和内存。后者需要在关闭、取消和错误路径都释放副本。
3. 对唯一匹配的引文使用 [Range.getClientRects()](https://developer.mozilla.org/en-US/docs/Web/API/Range/getClientRects) 获得多个矩形，按页归一化为 x、y、w、h。合并同一基线的相邻片段，禁止用整段包围框代替折行文本。离线 HTML 仅携带最终命中的矩形和原稿。
4. 每页一层 SVG。短语用细下划线，区域用角标，间距用尺寸线。多处证据共用一张卡片，显示「证据 1 / 2」和跳转控件。重叠时可切换全部命中，页边标记独立避让。
5. 复评时先核对 blockId 与引文，再用上下文消歧。改模板重新计算几何位置。重复且无法区分、引用删除或语义变化时标为待复核。判定通过才记为解决。

## 验收场景

- 同一段内分别圈出「10,000 个连接」和「P95 延迟为 69 ms」，解释测试条件与指标的关系，中间文字不着色。
- 跨页对照技能栏与项目经历，一条意见可在两处间切换。
- 标题与下一段跨页时标示页底和下一页开头。缺少岗位证据时不虚构引用。
- 同一句出现两次、粗体跨行、同一位置多条意见、字体变化、窄屏缩放、离线重开均有定位回归用例。
- 添加更多解释性批注不改变同一规则的分值。
