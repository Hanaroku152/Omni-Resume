<div align="center">

<img src="public/favicon.svg" width="60" alt="">

# Omni-Resume

**写好一份简历，也读懂自己的竞争力。**

[简历编辑器](#editor) · [AI 简历测评](#eval) · [快速开始](#start)

[下载示例报告](docs/omni-eval/sample.html?raw=1) · [English](README.en.md)

</div>

<a id="editor"></a>

## Omni-Resume ｜ 简历编辑器

从空白页开始，或挑一份模板。左边改经历，右边实时看 A4 分页。点击纸面上的一句话，就能回到对应的编辑位置。

支持分段编辑和 Markdown，也可以按需调整图标、字体与间距。导出前逐页检查排版，再保存为 PDF。**编辑和导出无需注册，也不用 API Key。**

![简历编辑器左侧显示分段内容，右侧实时预览 A4 简历](docs/showcase/editor-cover.png)

<a id="eval"></a>

## Omni-Eval ｜ AI 简历测评

写到一半，可以在编辑器里点「简历评测」。已经有 PDF，可以直接打开 `/eval/` 上传，保留原来的版式。

选择求职阶段和目标岗位，报告会给出综合评价、竞争力分析、原稿批注和投递建议。比如，**同一段视频平台经历，投后端该讲弹幕链路，投 Agent 又该讲什么？**

![示例报告展示花绿青的综合评价、评分和成就勋章](docs/showcase/review-cover.png)

[下载交互式示例报告](docs/omni-eval/sample.html?raw=1) · 保存后用浏览器打开，不用配置模型就能体验下方交互。演示使用虚构简历和示例分数。

## 认真读懂每一段经历

### 已经有 PDF？直接测评

拖入文件，选择主方向，还可以贴上目标岗位的 JD。扫描件也能识别，遇到双栏或模糊文字，建议先展开「校对识别内容」核对顺序。

![从独立测评首页上传 PDF，在原稿旁选择目标岗位](docs/showcase/pdf.webp)

### 今天能改什么，几个月后又能做什么？

点开雷达图上的维度，查看评分依据。拖动时间轴，分别看当天能改的表达和排版、接下来几周能补的验证，以及需要更长时间积累的经历。预测分数以完成对应行动为前提。

![拖动提升阶段滑条，对比当前、当天、数周和数月的建议与预估分数](docs/showcase/growth.webp)

<a id="review"></a>

### 同一句话，为什么既是亮点，又值得追问？

> 在 120 道课程题中，前 5 条检索结果命中参考段落的题数从 **82 道增至 101 道**。

这组前后对照值得保留。如果调参和评测用的是同一套题，就还不能说明新题也会有同样的提升。点击页边编号或批注卡片，可以对照原句看这两条意见。

![点击第 5 和第 6 条批注，同一段检索评测经历在原稿中高亮](docs/showcase/notes.webp)

## 更多小巧思

### 三种审阅风格

在幼师、经典、mean 之间，选一种你想听的语气。

<p align="center">
  <img src="docs/showcase/tone.webp" width="548" alt="切换审阅风格">
</p>

### 成就勋章

点开勋章，看看是哪段经历获得了认可。

<p align="center">
  <img src="docs/showcase/medals.webp" width="600" alt="查看名企与院校勋章的依据">
</p>

### 求职方向

展开不同岗位，比较同一份简历该先讲什么。

<p align="center">
  <img src="docs/showcase/roles.webp" width="548" alt="展开后端和 Agent 开发的投递建议">
</p>

### 成长记录

在编辑器里沿着曲线回看每次测评的日期和分数。

<p align="center">
  <img src="docs/showcase/history.webp" width="392" alt="悬停查看本机历次示例评分">
</p>

<a id="start"></a>

## 快速开始

安装 [Node.js](https://nodejs.org/) 22 或 24，在终端运行以下命令。

```sh
git clone https://github.com/blackirlsama/Omni-Resume.git
cd Omni-Resume
npm ci
npm run dev
```

打开终端显示的本地地址进入编辑器。独立测评页位于同一地址下的 `/eval/`，也可以从「文件 → 评测 PDF」打开。

## 常见问题

**测评需要哪两个 Key？**<br>
分别填写文字和视觉服务的 API Key。点击服务商名称可以更换兼容接口。输入或恢复 Key 后会自动试连，两项都通过才能开始。试连只发送测试文字或纯色图片，服务商可能收费。

**用其他工具制作的 PDF 能复评吗？**<br>
可以。在原工具里修改后重新导出，回到测评页点「上传新版复评」。建议保持求职阶段和目标岗位一致，方便比较。上传 PDF 不会创建编辑器草稿。

**换设备时怎么带走简历？**<br>
单份简历用「文件 → 下载可编辑备份」。要迁移全部简历和模板，先下载全量备份，再到新设备恢复。重复恢复会生成副本。

## 数据与隐私

草稿保存在当前浏览器。PDF 在本机识别，开始 AI 测评后会向所选模型服务发送文字和页面图像。**下载的 HTML 报告包含未遮盖的原稿**，分享前请检查。[查看隐私说明和本地日志位置](docs/privacy.md)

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

## Star History

[![Omni-Resume Star History](https://api.star-history.com/svg?repos=blackirlsama/Omni-Resume&type=Date)](https://www.star-history.com/#blackirlsama/Omni-Resume&Date)
