# Omni-Eval Loop

## 2.0 离线回归与质量对比

无需真实简历或模型密钥。在仓库根目录运行以下命令。

```sh
npm run --silent eval:loop -- suite baseline
npm run --silent eval:loop -- suite
npm run --silent eval:loop -- audit latest
npm run --silent eval:loop -- compare OLD_ID latest
```

首次使用 suite baseline 将七组虚构场景写入本地 baseline.json，已存在时拒绝覆盖。普通 suite 不写文件，检查有验证的项目、基础描述、堆砌技能、语气变化、两档实习与科研案例。failed 非空会返回失败状态。baselineChanges 为 null 表示未建立基线，空数组表示与已存样本一致。预期内的评分变化也会列出，需结合规则审阅。

新报告附带 quality.json。audit 会根据当前代码重新分析，兼容旧记录。重复批注按原文位置、规则、类型、标题与正文匹配；未定位指缺少可显示的坐标框。建议重复按去空白后文本计算。无效引用仅检查维度证据 ID 是否指向已有要点。unsupportedDrafts 检查草稿片段是否可以在原文顺序找到，不能判断删句后语义是否改变。flags 给出零基数组下标或证据 ID。比率为 0 至 1，无样本返回 null。

compare 的 review 给出新旧批注下标与变化的报告字段。qualityChanges 包含指标差异。promptHashes 是实际调用的系统提示词去重摘要，缓存复用或任务变化也会改变集合。elapsedMs 统计面板 AI 审阅耗时，requestMsSum 逐次累加，包含并发重叠。knownTokens 仅统计已报告用量的请求，缺失数量见 missingUsage。未接入费用表，不估算金额。

用 Codex 打开克隆后的仓库根目录。首次运行 npm ci，然后运行 npm run dev:loop，使用终端打印的 127.0.0.1 地址。选择本地检查可以完全离线测试。成功打开评测报告后，等终端出现 [Omni-Eval Loop] 和记录路径。普通 npm run dev、预览及发布版不会自动记录。

在 Codex 新会话中输入：

> $omni-eval-loop 复盘最新报告，先找出一处有原文依据的误判，写合成回归测试，修复并用相同输入重算。

若客户端未发现技能，可直接让它按 .agents/skills/omni-eval-loop/SKILL.md 操作。

## 记录

latest.json 指向最后写完的记录。runs/<ID>/ 使用 UTC 时间和 UUID 命名，每次写入独立目录。仅有 complete.json 的目录视为完整。失败时检查浏览器控制台，单次上限 8 MiB。关闭窗口或连接中断可能丢失未完成的保存。

| 文件 | 内容 |
| --- | --- |
| manifest.json | schema、模式、输入摘要、分数、阻断项 |
| input.json | 脱敏后的结构化事实、目标、JD、已接受的模型判定 |
| prompts.json、responses.json | 本次面板中调用的系统提示、文本输入和经遮盖的回复正文，按 index 对齐 |
| trace.json | 调用耗时、状态、模型、可用的令牌数、任务重试和复用情况 |
| scoring.json | 分组、明细、加分、原始分与最终分 |
| report.json | 检查项、批注、综合评价和修改建议 |
| report.html | 供本地打开的静态数据摘要，不含原始页面或截图 |

只在生成报告时写入。复用缓存不会制造新的调用。模型请求失败后若没有打开报告，也不会生成记录。

## 复盘

```sh
npm run --silent eval:loop -- latest
npm run --silent eval:loop -- list
npm run --silent eval:loop -- replay ID
npm run --silent eval:loop -- compare OLD_ID latest
npm run benchmark
```

ID 替换为 list 输出的完整 id。replay 使用当前代码和已保存的判定，changes 为空表示被比较的指标未变。脱敏可能改变原始打分，修改前先重放一次。compare 在输入摘要不同时返回 sameInput=false。更改提示词后请在界面重新生成并检查 trace 是否复用旧结果，模型可能计费。命令不会调用模型或覆盖历史。

运行 node scripts/test-eval-loop.mjs 可在隔离目录验证浏览器归档和回放，需要 Playwright 浏览器（Windows 用 Edge，其他平台用 Chromium）。

## 隐私

仅在自己信任的本地工作区开启。归档不采集请求头、接口配置、图片或推理过程。文本会遮盖常见邮箱、手机号、链接及部分密钥格式，仍可能含姓名、学校、公司和业务细节。不要将密钥写进简历。记录明文保存在本机，不自动清理，避免同步该目录。授权 Codex 阅读时内容会进入当前会话。分享问题请使用合成样例。清理时关闭开发服务器，移除 runs 和 latest.json，保留本说明。

## 按模块离线复测

日常改动先跑相关模块，再跑通用回归。以下命令不读取 API Key，也不调用模型。

```bash
npm run eval:check -- -t "qa|llm"
npm run eval:check -- -t "archive|layout|summary"
npm run eval:check
npm test
```

岗位筛选词为 agent、backend、frontend、infra、ranking、qa、llm。用例位于 `src/eval/moduleReplay.test.ts` 和 `src/eval/qualityGuard.test.ts`。新增问题时同时添加应拦截的建议和应保留的反例。只提交虚构样本。七方向样本保留了旧实验的分项输出，搜广推使用复测结果，Agent 缺少综合评价，只有边界测试。离线结果不用于计算模型生成成功率或耗时。

### 从开发模式归档回放

用 `npm run dev:loop` 生成报告会产生正常模型费用。仅使用虚构测试简历，遮盖联系方式仍可能保留姓名、公司与项目。不要提交 runs。已有归档可直接执行以下命令，将 latest 替换成具体运行 ID 可固定输入。

```bash
npm run eval:loop -- list
npm run eval:loop -- modules latest batch
npm run eval:loop -- modules latest match
npm run eval:loop -- modules latest layout
npm run eval:loop -- modules latest summary
npm run eval:loop -- replay latest
```

- batch 重验分段审阅的 M1、M2、M4、M6 和逐点批注，match 重验 M5 岗位匹配，layout 用原页文字复核 M3 引用，不重做图像识别。
- summary 重验综合评价、维度解读、改写和批注。narrative 表示综合评价通过核验，其余数字为保留数量。
- modules 按请求编号配对，仅输出状态和数量。没有匹配请求、回复缺失或解析出错时返回非零退出码。unknown、incomplete 和 narrative 为 false 需人工检查。缓存命中时该次运行可能没有对应请求，请使用最初生成结果的归档。
- replay 以原归档的评分输入重算分数。各模块独立核验，不把变更自动串到下游。改 Prompt 后需要另行验证模型新输出，发布前再用全新样本盲测。

## 本地评分诊断

新导出的 HTML 中，`report.run.diagnosticTime` 对应本次诊断记录的 UTC 时间 `time`。结合入口 `source` 核对同次运行。诊断记录只保留最近七天内的二十次运行，早期导出可能没有对应记录。无需开启包含原文的 Loop 存档。

`trace.scoring` 是数值行，第一列区分用途。经历和方向编号从零开始，标志位用 1 和 0。可选分数缺失时记 0，请同时检查报告中该维度是否参评。

|首列|后续各列|
|---|---|
|2|版本 2 的首行，基础分和总分，均以 0.1 分为单位|
|10|经历编号、是否保留为任期代表、是否入选前三段、原始价值分、校验后价值分、技术深度、是否有量化、是否有交付、技术深度是否采纳模型评分|
|20 至 23|当前、当天、数周、数月的综合分（0.1 分），随后依次为实习、项目、教育、科研、匹配、表达、视觉原始分|
|30|方向编号、匹配分、按本次评估顺序记录的专项能力等级百分值|

岗位审阅的 alignment 检查码分别统计首轮漏答（missing）、引文或格式未通过（rejected）、模型明确未找到证据（absent）和补审找回（recovered）的核心能力数量。未核实的实践不计作正向证据。技术深度取自工作经历 M6 的 designDepth，须有可定位的本人职责引文。旧响应和无效值会回退到原有估计。

先核对任务的 `attempts`、`checks` 和最终状态。首次出现拒收码不表示最终失败。事实补审仅接受待补编号，综合解读缺失项按 strength 和 improvement 分别记录。按条目对照 `trace.projects` 和 `trace.work`，再查 `trace.funnel` 的批注筛选结果。表格最多 80 行，每行最多 20 列。
