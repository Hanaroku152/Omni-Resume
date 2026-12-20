<div align="center">

<img src="public/favicon.svg" width="60" alt="">

# Omni-Resume

**免费写简历，免费导出无水印 PDF。**<br>
无需注册，草稿保存在当前浏览器。<br>
一个 DeepSeek Key 即可测评。

### [测评简历 ↗](https://hanaroku152.github.io/Omni-Resume/eval/) · [编辑简历 ↗](https://hanaroku152.github.io/Omni-Resume/)

[快速开始](#start) · [示例报告](#eval) · [数据与隐私](#privacy) · [English](README.en.md)

</div>

<a id="editor"></a>

## 简历编辑器

左边写经历，右边实时预览 A4 排版。按段落编辑，或直接写 Markdown。换模板、调间距，导出前再看一眼分页。

![编辑器左侧分段填写经历，右侧实时预览 A4 简历](docs/showcase/editor-cover.png)

<a id="eval"></a>

## Omni-Eval · AI 简历测评

同一份简历，投暑期实习和社招，重点会有什么不同？选好求职阶段和目标岗位，看看哪些经历值得展开，哪些地方还需要说清楚。

[打开测评页](https://hanaroku152.github.io/Omni-Resume/eval/)，点「查看示例报告」即可体验，无需 Key。

![示例报告首页，展示综合评价、评分和成就勋章](docs/showcase/review-cover.png)

## 认真读懂每一段经历

### PDF 直接测评

已经有简历？拖入 PDF 就能开始。扫描件也支持，识别在本机完成。

![上传示例 PDF，对照原稿选择岗位和求职阶段](docs/showcase/pdf.webp)

<a id="review"></a>

### 原稿逐句批注

点一下批注，就能找到对应的原句。哪些成果有依据，哪些是团队贡献，哪些细节面试时可能被追问，放回原文看更清楚。

![选择批注，查看原稿中对应的技术描述和修改建议](docs/showcase/notes.webp)

### 竞争力与成长预测

拖动时间轴，看看今天能改什么，接下来几周值得补什么。预估分数随行动变化，供你安排优先级。

![切换当天、数周和数月，查看简历修改、项目验证与实习建议](docs/showcase/growth.webp)

### 求职方向与投递计划

同一个项目，投后端可以讲并发和延迟，投 Agent 可以讲上下文管理和检索。支持七个技术方向、五个求职阶段，也可以贴上目标岗位的 JD。

![展开投递计划，对照同一段经历在 Agent 和后端岗位的不同侧重点](docs/showcase/roles.webp)

### 改完，再测一次

改了一段经历？重新测评时，仍然适用的审阅结果可以复用。打开新报告，看看这次改得怎么样。

![在编辑器修改一段经历，重新评测并查看结果](docs/showcase/recheck.webp)

<sub>复评动图使用示例简历和模拟模型响应，播放时长不代表实际测评耗时。</sub>

## 更多小巧思

### 三种审阅风格

想要一点鼓励，还是直接听建议？幼师、经典、mean，语气随你选，评分标准保持一致。

<p align="center">
  <img src="docs/showcase/tone.webp" width="548" alt="切换三种审阅风格">
</p>

### 成就勋章

点开勋章，看看是哪段经历为你赢得了它。

<p align="center">
  <img src="docs/showcase/medals.webp" width="600" alt="查看勋章对应的经历">
</p>

### 成长记录

在编辑器里回看历次测评，看看这份简历一路改了多少。

<p align="center">
  <img src="docs/showcase/history.webp" width="392" alt="按日期查看本机保存的测评分数">
</p>

<a id="usage"></a>
<a id="start"></a>

## 快速开始

- **写简历**　打开[编辑器](https://hanaroku152.github.io/Omni-Resume/)，直接修改示例或新建简历。点「导出 PDF」，在打印窗口选择「另存为 PDF」。全程无需 Key。
- **测简历**　在编辑器点「简历评测」，或[上传已有 PDF](https://hanaroku152.github.io/Omni-Resume/eval/)。选择阶段和方向，填入 DeepSeek Key 即可。也可单独配置视觉模型。自动试连和测评可能产生服务商费用。

<a id="privacy"></a>

## 数据与隐私

草稿保存在当前浏览器，清理站点数据前请先下载备份。确认测评后，简历文字和页面图像会发送给所选模型服务商。**下载的 HTML 报告包含未遮盖的原稿**，分享前请检查。[隐私与本地日志](docs/privacy.md)

## 开发与部署

安装 [Node.js](https://nodejs.org/) 22 或更高版本后运行以下命令。终端显示的地址是编辑器入口，追加 `/eval/` 可打开独立测评页。

```sh
git clone https://github.com/Hanaroku152/Omni-Resume.git
cd Omni-Resume
npm ci
npm run dev
```

[测试与部署](docs/release.md) · [Git 协作](docs/collaboration.md) · [测评指南](docs/omni-eval/MVP.md) · [模型代理](docs/omni-eval/gateway.md) · [评测回归](eval-reports/README.md) · [问题反馈](https://github.com/Hanaroku152/Omni-Resume/issues)

## 致谢与许可

感谢 [@Xiaoc7r](https://github.com/Xiaoc7r) 创建并分享 [DiyJobResume](https://github.com/Xiaoc7r/DiyJobResume)，Omni-Resume 在此基础上开发。

个人制作、导出和投递简历免费。项目采用 [PolyForm Noncommercial 1.0.0](LICENSE.md)，允许非商业使用、修改和传播。分发时须保留协议文本或链接及 Required Notice。

超出[许可范围](LICENSING.md)的商业使用须事先取得 Hanaroku152 的书面授权。合作咨询请联系 799243133@qq.com。

[字体许可](FONT_LICENSES.md) · [图标来源](public/ICON-NOTICES.txt)

Required Notice: Copyright (c) 2026 Xiaoc7r (https://github.com/Xiaoc7r/DiyJobResume)

## Star History

[![Omni-Resume Star History](https://api.star-history.com/svg?repos=Hanaroku152/Omni-Resume&type=Date)](https://www.star-history.com/#Hanaroku152/Omni-Resume&Date)
