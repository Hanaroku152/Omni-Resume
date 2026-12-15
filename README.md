<div align="center">

<img src="public/favicon.svg" width="60" alt="">

# Omni-Resume

**能在原稿上逐句批注的 AI 简历编辑器**

无需注册 · 本地优先 · 自选 AI 模型 · 四种编辑方式

**[下载示例报告](docs/omni-eval/sample.html?raw=1)　｜　[本地运行](#start)**　｜　[English](README.en.md)

</div>

## 简历编辑器｜四种编辑方式，实时预览 A4 排版

左侧写内容，右侧看分页。点击纸面即可定位到对应段落。第二页只有少量内容时，可直接定位跨页段落。支持本地历史版本、跨标签页冲突提醒和[深色模式](docs/dark.png)。

![简历编辑器同步显示分段编辑区与 A4 预览，支持批注、格式刷和 PDF 导出](docs/showcase/editor.png)

| 简单编辑 | Markdown | 自由模式 | 模板制造 |
| --- | --- | --- | --- |
| 逐段填写，拖动经历排序 | 用纯文本编辑同一份正文 | 在画板上拖放元素、调整图层 | 自定义布局，复用到其他简历 |

## Omni-Eval｜按目标岗位审阅

选择求职阶段和方向，报告会从经历中提炼优势，指出缺少依据的结论。审阅风格可选「幼师」「经典」「mean」。图文模式还会结合实际页面检查排版。

![后端校招综合评价引用同一相册冷启动时传输量从 8.6 MB 降至 1.9 MB 的对照](docs/showcase/overview.png)

## 竞争力分析｜换个岗位，重点写什么？

同一个视频平台项目，投后端可以讲万连接下的弹幕推送，投 Agent 可以讲工具编排和评论溯源。粘贴 JD，还能逐项核对必备条件与加分项，区分**提到过**和**有实践依据**。

点击六维雷达图查看评分依据，拖动时间轴对比当天、数周、数月的改进建议和预估。[了解评分方式](docs/omni-eval/MVP.md#scoring)

![雷达图分开展示履历竞争力与简历呈现，选中实习与工作后展开对应经历](docs/showcase/radar.png)

<a id="review"></a>

## 原稿批注｜同一句话，既有亮点也有疑点

> 在 120 道课程题中，前 5 条检索结果命中参考段落的题数从 **82 道增至 101 道**。

- **⑤ 建议修改**　调参和评测用了同一套题。要说明改进对新题也有效，还需要独立题集。
- **⑥ 值得保留**　前后题集和命中标准一致，这组对照能说明在这套题上的提升。

点击页边编号或右侧意见，原文和批注会同步定位。还可以按核对、修改、优化、亮点逐类处理。

![第 5、6 条批注从不同角度审阅同一段检索评测经历](docs/showcase/comments.png)

在实时报告中点击「在编辑器中修改」，就能回到原句，试排建议稿并确认修改。下载的 HTML 支持离线查看批注和雷达图。

<a id="start"></a>

## 快速开始

安装 [Node.js](https://nodejs.org/) 22 或 24，运行以下命令，打开终端显示的本地地址。

```sh
git clone https://github.com/blackirlsama/Omni-Resume.git
cd Omni-Resume
npm ci
npm run dev
```

**已有 PDF？** 在「文件」中选择「评测 PDF」，也可以直接打开本站的 `/eval/` 页面。无需创建草稿，批注直接标在原始页面上。修改后选择「上传新版复评」，即可在同一会话中对比结果。

**简历评测**　填写文字和视觉服务的 API Key。私人设备可选择记住 Key。点击服务商名称可更换兼容 OpenAI Chat Completions 的接口。输入或恢复 Key 后会自动试连，两个输入框都显示对勾后即可评测。试连只发送测试文字或纯色图片，服务商可能计费。

**保存与投递**　用「导出 PDF」预览并另存为 PDF。单份简历可用「文件 → 下载可编辑备份」保存 JSON。换设备前选择「文件 → 下载全量备份」，在新设备使用「文件 → 恢复全量备份」。确认后会新增简历和模板副本，重复恢复会生成更多副本。

## 数据与隐私

草稿保存在当前浏览器。编辑、排版和 PDF 导出无需 API Key。默认图文审阅需要模型服务，发送前可核对文字、截图和接收地址。**自行导出的 HTML 包含未遮盖的原稿**，分享前请检查。[隐私说明](docs/privacy.md)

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
