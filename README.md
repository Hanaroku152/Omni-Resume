<div align="center">

<img src="public/favicon.svg" width="60" alt="">

# Omni-Resume

**能在原稿上逐句批注的 AI 简历编辑器**

无需注册 · 本地优先 · 自选 AI 模型 · 四种编辑方式

**[批注演示](#demo)　｜　[下载示例报告](docs/omni-eval/sample.html?raw=1)　｜　[本地运行](#start)**　｜　[English](README.en.md)

</div>

<a id="demo"></a>

从报告里点一条批注，编辑器就会高亮原句。改写前后占几行、会不会多出一页，**确认前就能看到**。改完再评，看看哪些问题还在。

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/showcase/comments.png">
  <img src="docs/omni-eval/review-flow.png" alt="从缓存一致性批注返回编辑器，核对改写稿和分页，确认应用后旧批注转为仅供参考">
</picture>

<p align="center">14 秒演示 · 下载示例 HTML 后用浏览器打开，可离线操作雷达图和批注。返回编辑器需使用评测时打开的报告。</p>

<a id="review"></a>

## 原稿批注｜同一句话，既有亮点也有疑点

> 在 120 道课程题中，前 5 条检索结果命中参考段落的题数从 **82 道增至 101 道**。

- **⑤ 建议修改**　调参和评测用了同一套题。要说明改进对新题也有效，还需要独立题集。
- **⑥ 值得保留**　前后题集和命中标准一致，这组对照能说明在这套题上的提升。

点击页边编号或右侧意见，原文和批注会同步定位。还可以按核对、修改、优化、亮点逐类处理。

![第 5、6 条批注从不同角度审阅同一段检索评测经历](docs/showcase/comments.png)

## Omni-Eval｜按目标岗位审阅

选择求职阶段和方向，报告会从经历中提炼优势，指出缺少依据的结论。审阅风格可选「幼师」「经典」「mean」。图文模式还会结合实际页面检查排版。

![后端校招综合评价引用同一相册冷启动时传输量从 8.6 MB 降至 1.9 MB 的对照](docs/showcase/overview.png)

## 竞争力分析｜换个岗位，重点写什么？

同一个视频平台项目，投后端可以讲万连接下的弹幕推送，投 Agent 可以讲工具编排和评论溯源。粘贴 JD，还能逐项核对必备条件与加分项，区分**提到过**和**有实践依据**。

点击六维雷达图查看评分依据，拖动时间轴对比当天、数周、数月的改进建议和预估。[了解评分方式](docs/omni-eval/MVP.md#scoring)

![雷达图分开展示履历竞争力与简历呈现，选中实习与工作后展开对应经历](docs/showcase/radar.png)

## 实时排版｜一份简历，四种编辑方式

点击纸面即可定位左侧段落。第二页只多几行时，用「优化至一页」先试排，再决定是否应用。支持本地历史版本、跨标签页冲突提醒和[深色模式](docs/dark.png)。

![简历编辑器同步显示分段编辑区与 A4 预览，支持批注、格式刷和 PDF 导出](docs/showcase/editor.png)

| 简单编辑 | Markdown | 自由模式 | 模板制造 |
| --- | --- | --- | --- |
| 逐段填写，拖动经历排序 | 用纯文本编辑同一份正文 | 在画板上拖放元素、调整图层 | 自定义布局，复用到其他简历 |

<a id="start"></a>

## 快速开始

安装 [Node.js](https://nodejs.org/) 22 或 24，运行以下命令，打开终端显示的本地地址。

```sh
git clone https://github.com/blackirlsama/Omni-Resume.git
cd Omni-Resume
npm ci
npm run dev
```

**免密钥体验**　打开脱敏示例，在简单编辑或 Markdown 模式选择「简历评测 → 评测设置 → 仅本地检查」，允许本站打开报告标签页。不同模式的评语和批注数量会有差异。

**保存与投递**　用「导出 PDF」预览并另存为 PDF。换设备前用「文件 → 下载可编辑备份」保存 JSON，保留正文、图片和版式。

## 数据与隐私

草稿保存在当前浏览器。编辑、排版、本地检查和 PDF 导出无需 API Key。默认图文审阅需要模型服务，发送前可核对文字、截图和接收地址。**自行导出的 HTML 包含未遮盖的原稿**，分享前请检查。[隐私说明](docs/privacy.md)

## 开发与部署

<details>
<summary><strong>Omni-Eval Loop · 离线重放与回归对比</strong></summary>

用 `npm run dev:loop` 在本机记录评测过程。重放时复用已保存的模型判定，用当前代码重新计算，检查重复批注、引用和分数变化。验证新提示词需要重新请求模型。记录可能含个人信息，默认关闭。

```sh
npm run --silent eval:loop -- suite baseline
npm run --silent eval:loop -- suite
npm run --silent eval:loop -- audit latest
```

[复盘与 Codex Skill](eval-reports/README.md) · [离线基准](benchmark/README.md)

</details>

[测试与部署](docs/release.md) · [Git 协作](docs/collaboration.md) · [评测指南](docs/omni-eval/MVP.md) · [模型代理](docs/omni-eval/gateway.md)

## 致谢与许可

感谢 [@Xiaoc7r](https://github.com/Xiaoc7r) 创建并分享 [DiyJobResume](https://github.com/Xiaoc7r/DiyJobResume)。[@blackirlsama](https://github.com/blackirlsama) 在此基础上维护 Omni-Resume，重新设计了编辑界面，加入本地版本历史、跨标签页冲突保护和评测报告。

项目采用 [PolyForm Noncommercial 1.0.0](LICENSE.md)。个人制作、导出和投递自己的求职简历免费。分发时请保留协议文本或链接及下方声明。商业用途请阅读[使用与商业授权说明](LICENSING.md)。另见[字体许可](FONT_LICENSES.md)与[图标来源](public/ICON-NOTICES.txt)。

Required Notice: Copyright (c) 2026 Xiaoc7r (https://github.com/Xiaoc7r/DiyJobResume)
