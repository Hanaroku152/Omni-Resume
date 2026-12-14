<div align="center">

<img src="public/favicon.svg" width="60" alt="">

# Omni-Resume

**An AI résumé editor that puts feedback directly on the page**

No account required · Local drafts · Your choice of AI provider · Four editing modes

**[Watch the demo](#demo) · [Download a sample report](docs/omni-eval/sample.html?raw=1) · [Run locally](#start)** · [简体中文](README.md)

</div>

<a id="demo"></a>

Click a comment to return to the original sentence. Preview how a revision affects line breaks and page count before applying it. Run another review to compare the changes.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/showcase/comments.png">
  <img src="docs/omni-eval/review-flow.png" alt="A cache consistency comment opens the original sentence in the editor, followed by a layout preview and confirmation">
</picture>

Open the downloaded HTML in a browser to explore comments and charts offline. Only a live report can take you back to the editor.

## Two findings on one sentence

In a sample of 120 questions, the number of queries with a relevant passage in the top five results rose from **82 to 101**.

- **⑤ Check the claim.** The team tuned and evaluated retrieval on the same questions. Generalization needs a separate test set.
- **⑥ Keep the comparison.** The same questions and scoring rule make the improvement on this set meaningful.

![Numbered comments linked to the retrieval experiment in the original résumé](docs/showcase/comments.png)

## Omni-Eval reviews for a specific role

Choose a career stage, a target role and a review tone. The report highlights strengths with evidence from the résumé and flags claims that need support. Multimodal review also examines the rendered pages.

![A backend graduate application review highlights a reduction in data transfer from 8.6 MB to 1.9 MB](docs/showcase/overview.png)

## Compare roles and plan revisions

The same video platform project can demonstrate backend performance or agent tool orchestration. Paste a job description to see which requirements have examples of practical work and which only appear as keywords.

Select an axis to inspect the reasoning. Move the timeline to explore suggestions for a day, several weeks or several months. [Scoring notes](docs/omni-eval/MVP.md#scoring)

![Interactive radar chart with internship evidence and a preparation timeline](docs/showcase/radar.png)

## Four ways to edit one résumé

Click the page to locate a paragraph. Preview a one-page layout before applying it. Local version history and cross-tab conflict warnings help protect your work. [Dark mode](docs/dark.png)

![Structured fields, live A4 preview, comment toggle and PDF export](docs/showcase/editor.png)

| Simple editor | Markdown | Free mode | Template builder |
| --- | --- | --- | --- |
| Fill in and reorder sections | Edit the same content as text | Drag objects and arrange layers | Create reusable layouts |

<a id="start"></a>

## Quick start

Use [Node.js](https://nodejs.org/) 22 or 24. Open the local URL printed by Vite.

```sh
git clone https://github.com/blackirlsama/Omni-Resume.git
cd Omni-Resume
npm ci
npm run dev
```

The interface is in Chinese. Open the built-in sample and choose **简历评测 → 评测设置 → 仅本地检查** for a review without a key. Allow the report tab to open. Choose **导出 PDF** to preview and save a PDF.

## Privacy

Drafts stay in the current browser. Use **文件 → 下载可编辑备份** to save an editable JSON backup before switching devices. Check destinations and outgoing content before using AI providers. Exported HTML contains the unmasked résumé. [Privacy details](docs/privacy.md#privacy)

## Development

<details>
<summary><strong>Omni-Eval Loop · Offline replay and regression checks</strong></summary>

Run `npm run dev:loop` to record local reviews. Replay reuses saved model judgments to check how code changes affect scores, citations and duplicate comments. Testing new prompts requires fresh model calls. Recording is off by default and may include personal data.

[Loop and Codex Skill](eval-reports/README.md) · [Offline benchmark](benchmark/README.md)

</details>

[Build and deployment](docs/release.md#local-release) · [Git collaboration](docs/collaboration.md) · [Evaluation guide](docs/omni-eval/MVP.md) · [Optional gateway](docs/omni-eval/gateway.md)

## Credits and terms

Maintained by [@blackirlsama](https://github.com/blackirlsama). Based on [DiyJobResume](https://github.com/Xiaoc7r/DiyJobResume) by Xiaoc7r. The editor retains the [PolyForm Noncommercial 1.0.0 license](LICENSE.md) and the [original licensing notice](LICENSING.md). See [font licenses](FONT_LICENSES.md) and [icon sources](public/ICON-NOTICES.txt) for third-party assets.

Required Notice: Copyright (c) 2026 Xiaoc7r (https://github.com/Xiaoc7r/DiyJobResume)
