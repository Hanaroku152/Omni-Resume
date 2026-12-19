<div align="center">

<img src="public/favicon.svg" width="60" alt="">

# Omni-Resume

**Free editing and PDF export. Drafts stay on your device, no sign-up.**<br>
Write on the left, preview A4 pages on the right — one DeepSeek API key gets you a professional-grade review.

### [Use it online →](https://hanaroku152.github.io/Omni-Resume/)

[Sample report](docs/omni-eval/sample.html?raw=1) · [Quick start](#start) · [Editor](#editor) · [Review](#eval) · [简体中文](README.md)

</div>

<a id="editor"></a>

## Editor

Start writing right away, no account needed. Edit section by section on the left and preview A4 pages live on the right. Use Markdown, customize a template, fine-tune the layout, and export a PDF without a watermark.

![Section editor beside a live A4 résumé preview](docs/showcase/editor-cover.png)

<a id="eval"></a>

## Omni-Eval · AI review

Start a review in the editor or upload an existing PDF. Get inline feedback and application advice tailored to your career stage and target role. The interface is in Chinese.

![A sample report with an overview, score and achievement badges](docs/showcase/review-cover.png)

### Strengths and projected scores

Move the slider to explore edits you can make today, experience you can build over the next few months, and how each could affect your score.

![Exploring score projections and recommendations over time](docs/showcase/growth.webp)

<a id="review"></a>

### Inline feedback

See why a sentence works or how to improve it, right beside the original.

![Selecting annotations highlights the corresponding text in the redacted résumé](docs/showcase/notes.webp)

### Role comparison

Compare requirements across seven technical roles to see what to highlight in the same experience.

<p align="center">
  <img src="docs/showcase/roles.webp" width="548" alt="Role-specific guidance">
</p>

### Review an existing PDF

Read comments alongside the original layout, even on scanned pages.

![Uploading a PDF and selecting roles alongside the original page](docs/showcase/pdf.webp)

## Small details

### Review styles

Choose a gentle, balanced, or blunt review.

<p align="center">
  <img src="docs/showcase/tone.webp" width="548" alt="Three feedback styles">
</p>

### Achievement badges

Open a badge to see which experience earned it.

<p align="center">
  <img src="docs/showcase/medals.webp" width="600" alt="Exploring badges">
</p>

### Score history

Look back at your scores over time in the editor.

<p align="center">
  <img src="docs/showcase/history.webp" width="392" alt="Local score history">
</p>

<a id="usage"></a>

## How to use

The interface is Chinese only, so UI labels below are written as they appear.

**1. It opens on a résumé you can edit.** The app loads the "花绿青" sample document; edit it directly, or pick **新建我的简历** in the left panel to start from blank.

**2. Write on the left, check on the right.** The editor has three modes (simple fields, Markdown, free layout) and a live A4 preview on the right. Styling lives in the right panel: templates, spacing and type scale, theme and text colours, an icon library, photo and school crest uploads, plus custom CSS if you want full control.

**3. Check before you export.** **导出 PDF** first opens a "PDF 导出预览" dialog: page through it, toggle fit-to-width or full page, and read the checklist on the right (sample data, page breaks and clipping). **查看位置** jumps straight to the line that needs work. Then **继续打印 / 保存 PDF** and, in the browser print dialog, choose "Save as PDF", scale 100%, disable headers and footers, and enable background graphics.

**4. Run a review.** **简历评测** asks for your career stage, review style (gentle, balanced or blunt), target roles (multi-select, ★ marks the primary one) and an optional job description; add a DeepSeek API key and start. The report opens in a new tab with an overall score, inline annotations, role comparison, score projections and badges, and it can be downloaded as HTML.

**5. Already have a PDF?** Skip re-typing: open `/eval/`, choose **上传简历** and review the PDF as-is. **查看示例报告** shows what a report looks like.

The toolbar also has score history and the badge wall. The **文件** menu exports section Markdown, editable and full backups, and opens or saves local collaboration files with version history.

<a id="start"></a>

## Quick start

Use it online at https://hanaroku152.github.io/Omni-Resume/ — no installation needed.

To run locally, install [Node.js](https://nodejs.org/) 22 or newer and run:

```sh
git clone https://github.com/Hanaroku152/Omni-Resume.git
cd Omni-Resume
npm ci
npm run dev
```

Open the local URL printed by Vite for the editor. Append `/eval/` for standalone review, or choose **文件 → 评测 PDF**.

Common commands:

```sh
npm test        # unit tests
npm run build   # production build
npm run preview # preview the production build
```

Editing and PDF export require no API key. AI review uses one DeepSeek API key by default. You can also configure a separate vision model. Providers may charge for automatic connection checks and reviews.

## Privacy

Drafts stay in your browser. PDFs are processed locally. Once you confirm an AI review, résumé text and page images are sent to your chosen providers. **Downloaded HTML reports contain the unmasked original.** Check before sharing. [Privacy and local diagnostics](docs/privacy.md)

## Documentation

[Build and deployment](docs/release.md#local-release) · [Git collaboration](docs/collaboration.md) · [Evaluation guide](docs/omni-eval/MVP.md) · [Optional gateway](docs/omni-eval/gateway.md) · [Regression testing](eval-reports/README.md) · [Issues](https://github.com/Hanaroku152/Omni-Resume/issues)

## Terms of use

Thanks to [@Xiaoc7r](https://github.com/Xiaoc7r) for creating and sharing [DiyJobResume](https://github.com/Xiaoc7r/DiyJobResume). [@blackirlsama](https://github.com/blackirlsama) maintains Omni-Resume on top of it.

This project uses the [PolyForm Noncommercial 1.0.0 license](LICENSE.md): noncommercial use, study, modification and redistribution are free, and redistributions must keep the license text or link and the Required Notice. Making, exporting, sharing and submitting your own résumé is free and needs no commercial permission.

Apart from uses already permitted by the license and additional permissions, commercial use requires prior written permission from Hanaroku152. Paid services, selling the software or templates, ad monetization, embedding in commercial products and delivery to commercial clients all need permission first.

For commercial licensing, business cooperation or other enquiries, email 799243133@qq.com. Sending a request, not receiving a reply, or being in discussion does not mean permission has been granted.

See the [licensing notice](LICENSING.md). Third-party dependencies and fonts keep their own licenses; see [font licenses](FONT_LICENSES.md) and [icon sources](public/ICON-NOTICES.txt).

Required Notice: Copyright (c) 2026 Xiaoc7r (https://github.com/Xiaoc7r/DiyJobResume)

## Star History

[![Omni-Resume Star History](https://api.star-history.com/svg?repos=Hanaroku152/Omni-Resume&type=Date)](https://www.star-history.com/#Hanaroku152/Omni-Resume&Date)
