<div align="center">

<img src="public/favicon.svg" width="60" alt="">

# Omni-Resume

**免费编辑和导出 PDF，草稿只存在本地，不用注册。**<br>
左边写经历，右边实时预览 A4 排版；填一个 DeepSeek Key，就能拿到逐句批注的专业级测评。

### [在线使用 →](https://hanaroku152.github.io/Omni-Resume/)

[示例报告](docs/omni-eval/sample.html?raw=1) · [快速开始](#start) · [编辑器](#editor) · [测评](#eval) · [English](README.en.md)

</div>

<a id="editor"></a>

## 简历编辑器

打开就能写，没有注册步骤。左边按段落编辑，右边实时预览 A4 排版。支持 Markdown、模板样式和手动微调，导出的 PDF 不带水印。

![简历编辑器左侧显示分段内容，右侧实时预览 A4 简历](docs/showcase/editor-cover.png)

<a id="eval"></a>

## Omni-Eval ｜ AI 简历测评

在编辑器里发起测评，或直接上传已有的 PDF。根据求职阶段和目标岗位，查看逐句批注和投递建议。

![示例报告展示花绿青的综合评价、评分和成就勋章](docs/showcase/review-cover.png)

### 竞争力与成长预测

拖动时间轴，看看今天能改什么、未来几个月能积累哪些经历，以及完成这些行动后分数可能如何变化。

![拖动提升阶段滑条，对比当前、当天、数周和数月的建议与预估分数](docs/showcase/growth.webp)

<a id="review"></a>

### 原稿逐句批注

好的地方告诉你为什么好，需要修改的地方告诉你怎么改。

![点击第 5 和第 6 条批注，同一段检索评测经历在原稿中高亮](docs/showcase/notes.webp)

### 多岗位对比

对比七个技术方向的岗位要求，看看同一段经历在不同岗位上该突出什么。

<p align="center">
  <img src="docs/showcase/roles.webp" width="548" alt="展开后端和 Agent 开发的投递建议">
</p>

### PDF 直接测评

保留原稿排版，直接对照批注修改。扫描件也支持。

![从独立测评首页上传 PDF，在原稿旁选择目标岗位](docs/showcase/pdf.webp)

## 更多小巧思

### 三种审阅风格

幼师、经典、mean，选一种你想听的语气。

<p align="center">
  <img src="docs/showcase/tone.webp" width="548" alt="切换审阅风格">
</p>

### 成就勋章

让那些值得骄傲的经历被看见。

<p align="center">
  <img src="docs/showcase/medals.webp" width="600" alt="查看名企与院校勋章的依据">
</p>

### 成长记录

记下每一次测评，回头看看自己走了多远。

<p align="center">
  <img src="docs/showcase/history.webp" width="392" alt="悬停查看本机历次示例评分">
</p>

<a id="usage"></a>

## 怎么用

**1. 打开就是一份能改的简历。** 默认载入「花绿青 · 示例简历」，直接改就行；想从空白开始，点左侧「新建我的简历」。

**2. 左边写，右边看。** 编辑区有「简单编辑」「Markdown」「自由模式」三种写法，右侧是按 A4 排好的实时预览。样式都在右侧面板：`模板`、`间距与字号`、`主题颜色`、`图标库`、上传证件照和校徽；想完全接管排版可以用 `自定义 CSS`。

**3. 导出前先自查。** 点顶部 `导出 PDF`，先打开「PDF 导出预览」：左右翻页核对，切「适应宽度 / 查看整页」，右侧列出待核对项（示例信息、分页裁切之类），点「查看位置」直接跳到要改的那一行。确认后点「继续打印 / 保存 PDF」，在浏览器打印窗口里选「另存为 PDF」、缩放 100%、关闭页眉和页脚、勾选背景图形。

**4. 做一次测评。** 点顶部 `简历评测`，依次选求职阶段（日常实习 / 暑期实习 / 应届校招 / 社招 / 转岗）、审阅风格（幼师 / 经典 / mean）、求职方向（可多选，带 ★ 的是主方向），目标岗位 JD 选填，填一个 DeepSeek Key 后开始。报告在新窗口打开，综合评分、逐句批注、多岗位对比、成长预测和勋章都在里面，也可以下载 HTML 报告存档。

**5. 已经有简历 PDF？** 不必重新排版，打开 `/eval/` 点「上传简历」直接测评；想先看报告长什么样，点「查看示例报告」。

顶部还有 `评分趋势` 和 `我的勋章`。`文件` 菜单里可以导出板块稿 Markdown、下载可编辑备份或全量备份，也能打开/保存本地协作文件、回看历史版本。

<a id="start"></a>

## 快速开始

在线使用：https://hanaroku152.github.io/Omni-Resume/ ，无需安装。

本地运行请先安装 [Node.js](https://nodejs.org/) 22 或更高版本，在终端运行以下命令。

```sh
git clone https://github.com/Hanaroku152/Omni-Resume.git
cd Omni-Resume
npm ci
npm run dev
```

打开终端显示的本地地址即可进入编辑器。独立测评页位于同一地址下的 `/eval/`，也可以从「文件 → 评测 PDF」打开。

常用命令：

```sh
npm test        # 单元测试
npm run build   # 生产构建
npm run preview # 预览构建产物
```

编辑和导出无需 API Key。使用 AI 测评时，默认只需填写一个 DeepSeek API Key，也可单独配置视觉模型。服务商可能对自动试连和测评收费。

## 数据与隐私

草稿保存在当前浏览器，PDF 在本机识别。确认测评后，简历文字和页面图像会发送给所选模型服务商。**下载的 HTML 报告包含未遮盖的原稿**，分享前请检查。[隐私与本地日志](docs/privacy.md)

## 相关文档

[测试与部署](docs/release.md) · [Git 协作](docs/collaboration.md) · [评测指南](docs/omni-eval/MVP.md) · [模型代理](docs/omni-eval/gateway.md) · [评测回归](eval-reports/README.md) · [问题反馈](https://github.com/Hanaroku152/Omni-Resume/issues)

## 使用协议

感谢 [@Xiaoc7r](https://github.com/Xiaoc7r) 创建并分享 [DiyJobResume](https://github.com/Xiaoc7r/DiyJobResume)。[@blackirlsama](https://github.com/blackirlsama) 在此基础上维护 Omni-Resume。

本项目采用 [PolyForm Noncommercial 1.0.0](LICENSE.md)：非商业用途可免费使用、学习、修改和传播，分发原版或修改版时须保留协议文本或链接及 Required Notice。个人制作、导出、分享和投递自己的求职简历免费，无需商业授权。

除协议及额外许可已明确允许的用途外，商业使用须事先取得作者 Hanaroku152 的单独书面授权。收费服务、软件或模板销售、广告变现、商业产品集成及商业客户交付等，请先联系授权。

商业授权申请、商务合作及其他合作洽谈，可以联系邮箱：799243133@qq.com。提出申请、发邮件告知、作者未回复或正在洽谈，均不代表已获授权。

详见[使用与商业授权说明](LICENSING.md)。第三方依赖和字体继续遵循各自许可证，另见[字体许可](FONT_LICENSES.md)与[图标来源](public/ICON-NOTICES.txt)。

Required Notice: Copyright (c) 2026 Xiaoc7r (https://github.com/Xiaoc7r/DiyJobResume)

## Star History

[![Omni-Resume Star History](https://api.star-history.com/svg?repos=Hanaroku152/Omni-Resume&type=Date)](https://www.star-history.com/#Hanaroku152/Omni-Resume&Date)
