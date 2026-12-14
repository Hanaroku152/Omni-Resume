<div align="center">

<img src="public/favicon.svg" width="60" alt="">

# Omni-Resume

**An AI résumé editor that puts review comments directly on the page**

[简体中文](README.md) · [Quick start](#quick-start) · [Privacy](docs/privacy.md#privacy)

</div>

Write, review and export your résumé in the browser. Jump from a comment in the report to its source in the editor, then check the layout before applying a revision.

## A report tailored to the role

Omni-Eval uses the applicant’s career stage and target role to identify strengths and show the work behind them. Choose a review tone and download the interactive report as a standalone HTML file.

![Overview of a sample backend graduate application with supporting evidence](docs/showcase/overview.png)

## Explore the reasoning behind each score

Select a dimension on the radar chart to explore the relevant experience. The timeline shows what could change in a day, a few weeks or several months. Compare roles side by side or check individual requirements from a job description.

![Interactive radar chart with internship evidence and a preparation timeline](docs/showcase/radar.png)

## Two findings can share one passage

The numbered comments connect directly to highlighted text. Comments 5 and 6 show why that matters. The improvement from 82 to 101 hits is worth keeping, but tuning and testing on the same questions limits what the result says about new queries.

![Eleven comments linked to the original résumé, including two on the same retrieval result](docs/showcase/comments.png)

## Preview a revision on the actual page

Open a comment in the editor to highlight its source. Preview changes to line count, paragraph height and page count before accepting a draft. Review again to compare revisions.

![Structured editor and live A4 preview with a comment toggle and PDF export](docs/showcase/editor.png)

Switch between structured fields and Markdown, arrange objects on a canvas or design reusable templates. Preview a one-page layout without cutting text, keep separate drafts for different roles and recover earlier local versions.

## Quick start

Use [Node.js](https://nodejs.org/) 22 or 24. From a checkout, run the last two commands.

```sh
git clone https://github.com/blackirlsama/Omni-Resume.git
cd Omni-Resume
npm ci
npm run dev
```

Open the local URL printed by Vite. The interface is in Chinese. Choose **打开脱敏示例** from the document menu, then **简历评测 → 评测设置 → 仅本地检查** for a review without a key. Allow the report tab to open. Choose **导出 PDF** to print or save a PDF.

Drafts stay in the current browser. Use **文件 → 下载可编辑备份** to save an editable JSON backup before switching devices. AI review sends content to your configured providers after confirmation. Check the recipients and previews first. Downloaded reports include the unmasked résumé and cannot link back to the editor.

[Dark mode](docs/dark.png) · [Evaluation guide](docs/omni-eval/MVP.md) · [Offline benchmark](benchmark/README.md)

## Development

```sh
npm test
npm run benchmark
npm run build
npm run test:e2e
```

Browser tests use an isolated résumé folder and run with Edge on Windows or Playwright Chromium on Linux. Use `npm run preview` to serve the production build locally. Keep the development and preview servers bound to loopback because they can access a configured résumé folder.

[Build and deployment](docs/release.md#local-release) · [Git collaboration](docs/collaboration.md) · [Optional gateway](docs/omni-eval/gateway.md) · [Local review history](eval-reports/README.md)

## Credits and terms

Maintained by [@blackirlsama](https://github.com/blackirlsama). Based on [DiyJobResume](https://github.com/Xiaoc7r/DiyJobResume) by Xiaoc7r. The editor retains the [PolyForm Noncommercial 1.0.0 license](LICENSE.md) and the [original licensing notice](LICENSING.md). See [font licenses](FONT_LICENSES.md) and [icon sources](public/ICON-NOTICES.txt) for third-party assets.

Required Notice: Copyright (c) 2026 Xiaoc7r (https://github.com/Xiaoc7r/DiyJobResume)
