<div align="center">

<img src="public/favicon.svg" width="60" alt="">

# Omni-Resume

**能在原稿上逐句批注的 AI 简历编辑器**

[评测报告](#overview) · [竞争力分析](#roles) · [原稿批注](#review) · [实时编辑](#layout) · [快速开始](#快速开始) · [English](README.en.md)

</div>

写简历、对照岗位做评测、带着批注改稿、导出 PDF，都在浏览器里完成。**每条有原文依据的建议，都能从报告直接定位到编辑器里的那句话。**

<a id="overview"></a>

## 一份为目标岗位生成的评测报告

Omni-Eval 根据求职阶段、目标岗位和简历内容生成综合评价。首页提炼候选人的核心优势，并引用具体经历和成果解释判断。支持自选审阅风格，整份交互报告可下载为独立 HTML，离线查看。

![Omni-Eval 评测报告首页，展示后端校招候选人的综合评分、能力画像和原文依据](docs/showcase/overview.png)

<a id="roles"></a>

## 六维雷达图，点开就能看到评分依据

**履历竞争力与简历呈现分开评估。** 点选雷达图，右侧同步展开对应经历和分析。拖动时间轴，切换当天、数周、数月的改进建议与预估。还可以同时比较多个求职方向，粘贴 JD 逐项核对岗位要求。

![竞争力分析界面，六维雷达图联动实习经历解读与分阶段提升预估](docs/showcase/radar.png)

<a id="review"></a>

## 原稿批注，精确到一句话

原文高亮、页边编号与右侧批注双向联动。图中第 ⑤、⑥ 条批注对同一句话给出了两个判断。**命中数从 82 道提升到 101 道，这组对照值得保留。** 但调参和评测用了同一套题，能否推广到新题还需要验证。

![原稿与 11 条审阅意见并排显示，批注通过编号和连线关联到具体语句](docs/showcase/comments.png)

<a id="layout"></a>

## 从评测报告回到编辑器，修改前就能看到排版变化

点击「在编辑器中修改」，自动定位原文并展开对应批注。建议稿按当前版式试排，**行数、段落高度、全文页数**在确认前就能对照。改完可以一键复评，查看前后变化。

![简历编辑器，左侧编辑正文，右侧实时预览 A4 分页，顶部可切换批注、优化至一页或导出 PDF](docs/showcase/editor.png)

| 编辑与排版 | 能做什么 |
| --- | --- |
| **四种编辑方式** | 简单编辑与 Markdown 共用正文，自由模式支持拖拽排版，模板制造可设计复用版式。 |
| **一页优化** | 自动定位跨页内容，预览间距调整，保留正文，确认后再应用。 |
| **多版本管理** | 为不同岗位保存多份简历，随时切换、回看本地历史，换模板保留内容。 |
| **本地优先** | 无需注册，编辑、本地检查和 PDF 导出无需密钥。AI 审阅可自选文字与视觉模型。 |

[深色模式](docs/dark.png) · [评测与复评](docs/omni-eval/MVP.md) · [离线评测基准](benchmark/README.md)

## 快速开始

安装 [Node.js](https://nodejs.org/) 22 或 24。已有源码时，在项目目录执行最后两条命令。

```sh
git clone https://github.com/blackirlsama/Omni-Resume.git
cd Omni-Resume
npm ci
npm run dev
```

打开终端显示的本地地址。

1. **体验示例**　从顶栏简历菜单选择「打开脱敏示例」，在简单编辑或 Markdown 模式点击「简历评测」。
2. **生成报告**　选择求职阶段和方向，可选填 JD。默认是「完整审阅 · 图文」。想免密钥体验，在「评测设置」里选择「仅本地检查」，并允许本站打开新标签页。不同模式的评语和批注数量会有差异。
3. **制作投递版**　从顶栏选择「从模板新建」。填写后点击「导出 PDF」，核对分页，在打印窗口选择「另存为 PDF」，关闭页眉和页脚。

### 数据与隐私

草稿保存在当前浏览器。换设备或清理网站数据前，用「文件 → 下载可编辑备份」保存 JSON，通过「导入备份 / Markdown」恢复正文、图片和排版。

本地检查不调用模型。启用 AI 审阅后，可以分别配置文字和视觉服务，发送前请核对接收地址和内容预览。下载的独立 HTML 报告可离线查看，**包含未遮盖的原稿**，无法联动编辑器。[查看隐私说明](docs/privacy.md)

## 开发与部署

| 命令 | 用途 |
| --- | --- |
| `npm test` | 运行单元测试 |
| `npm run benchmark` | 运行离线评测样例 |
| `npm run build` | 类型检查、生产构建和发布文件校验，输出到 `dist/` |
| `npm run preview` | 在本机预览构建结果 |
| `npm run test:e2e` | 在隔离的简历目录中构建并运行浏览器测试 |

[构建与部署](docs/release.md) · [用 Git 协作编辑](docs/collaboration.md) · [可选模型代理](docs/omni-eval/gateway.md) · [评测复盘](eval-reports/README.md)

开发者可用 `npm run dev:loop` 开启本地评测记录，配合 Codex 的 `$omni-eval-loop` 对比报告。记录可能含个人信息，默认关闭。

## 致谢与许可

感谢 [@Xiaoc7r](https://github.com/Xiaoc7r) 创建并分享 [DiyJobResume](https://github.com/Xiaoc7r/DiyJobResume)。[@blackirlsama](https://github.com/blackirlsama) 在此基础上维护 Omni-Resume，重新设计了编辑界面，加入本地版本历史、跨标签页冲突保护和评测报告。

项目采用 [PolyForm Noncommercial 1.0.0](LICENSE.md)。个人制作、导出和投递自己的求职简历免费。分发时请保留协议文本或链接及下方声明。商业用途请阅读[使用与商业授权说明](LICENSING.md)。另见[字体许可](FONT_LICENSES.md)与[图标来源](public/ICON-NOTICES.txt)。

Required Notice: Copyright (c) 2026 Xiaoc7r (https://github.com/Xiaoc7r/DiyJobResume)
