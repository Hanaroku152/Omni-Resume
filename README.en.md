<div align="center">

<img src="public/favicon.svg" width="60" alt="">

# Omni-Resume

**Free editing and PDF export. Drafts stay on your device.**<br>
One DeepSeek API key covers both content and layout reviews.

[Quick start](#start) · [Sample report](docs/omni-eval/sample.html?raw=1) · [简体中文](README.md)

</div>

<a id="editor"></a>

## Omni-Resume ｜ Résumé editor

No sign-up required. Write on the left and preview A4 pages on the right. Use Markdown, customize a template, and export a PDF without a watermark.

![Section editor beside a live A4 résumé preview](docs/showcase/editor-cover.png)

<a id="eval"></a>

## Omni-Eval ｜ AI résumé review

Start a review in the editor or upload an existing PDF. Get inline feedback and application advice tailored to your career stage and target role. The interface is in Chinese.

![A sample report with an overview, score and achievement badges](docs/showcase/review-cover.png)

### Strengths and projected scores

Move the slider to explore edits you can make today, experience you can build over the next few months, and how each could affect your score.

![Exploring score projections and recommendations over time](docs/showcase/growth.webp)

<a id="review"></a>

### Inline feedback

See why a sentence works or how to improve it, right beside the original.

![Two annotations point to the same retrieval experiment](docs/showcase/notes.webp)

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

<a id="start"></a>

## Quick start

Install [Node.js](https://nodejs.org/) 22 or 24 and run the following commands.

```sh
git clone https://github.com/blackirlsama/Omni-Resume.git
cd Omni-Resume
npm ci
npm run dev
```

Open the local URL printed by Vite for the editor. Append `/eval/` for standalone review, or choose **文件 → 评测 PDF**.

Editing and PDF export require no API key. AI review uses one DeepSeek API key by default. You can also configure a separate vision model. Providers may charge for automatic connection checks and reviews.

## Privacy

Drafts stay in your browser. PDFs are processed locally. Once you confirm an AI review, résumé text and page images are sent to your chosen providers. **Downloaded HTML reports contain the unmasked original.** Check before sharing. [Privacy and local diagnostics](docs/privacy.md)

## Documentation

[Build and deployment](docs/release.md#local-release) · [Git collaboration](docs/collaboration.md) · [Evaluation guide](docs/omni-eval/MVP.md) · [Optional gateway](docs/omni-eval/gateway.md) · [Regression testing](eval-reports/README.md)

## Credits and terms

Maintained by [@blackirlsama](https://github.com/blackirlsama). Based on [DiyJobResume](https://github.com/Xiaoc7r/DiyJobResume) by Xiaoc7r. The editor retains the [PolyForm Noncommercial 1.0.0 license](LICENSE.md) and the [original licensing notice](LICENSING.md). See [font licenses](FONT_LICENSES.md) and [icon sources](public/ICON-NOTICES.txt) for third-party assets.

Required Notice: Copyright (c) 2026 Xiaoc7r (https://github.com/Xiaoc7r/DiyJobResume)

## Star History

[![Omni-Resume Star History](https://api.star-history.com/svg?repos=blackirlsama/Omni-Resume&type=Date)](https://www.star-history.com/#blackirlsama/Omni-Resume&Date)
