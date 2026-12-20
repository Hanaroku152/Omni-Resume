<div align="center">

<img src="public/favicon.svg" width="60" alt="">

# Omni-Resume

**Free editing and PDF export.**<br>
No account. Drafts stay local.<br>
AI reviews with one DeepSeek key.

### [Review résumé ↗](https://hanaroku152.github.io/Omni-Resume/eval/) · [Edit résumé ↗](https://hanaroku152.github.io/Omni-Resume/)

[Quick start](#start) · [Sample report](#eval) · [Privacy](#privacy) · [简体中文](README.md)

</div>

<a id="editor"></a>

## Résumé editor

Write on the left and preview A4 pages on the right. Edit by section or write Markdown. Switch templates, adjust spacing and check page breaks before exporting a watermark-free PDF. The interface is in Chinese.

![Section editor alongside the live A4 preview](docs/showcase/editor-cover.png)

<a id="eval"></a>

## Omni-Eval · AI résumé review

What should you highlight for a summer internship? What changes when you apply as an experienced hire? Choose your career stage and target role to see which details to expand and where a reader might need more context.

[Open Omni-Eval](https://hanaroku152.github.io/Omni-Resume/eval/) and choose **查看示例报告** to explore a sample report without an API key.

![Sample report with an overview, score and achievement badges](docs/showcase/review-cover.png)

## A closer look at your experience

### Review an existing PDF

Drop in your résumé to get started. Your browser reads the PDF locally, including scanned pages.

![Uploading a sample PDF and choosing a role and career stage](docs/showcase/pdf.webp)

<a id="review"></a>

### Feedback beside the original

Select a comment to find the exact passage. See which claims have supporting evidence, where to clarify your part in a team effort and what an interviewer might ask next.

![Selecting comments to see the corresponding passages and suggested edits](docs/showcase/notes.webp)

### Strengths and growth projections

Move the timeline to compare edits you can make today with experience you could build over the next few weeks. Use the projected scores to decide where to focus.

![Exploring suggested actions and projected scores over time](docs/showcase/growth.webp)

### Compare roles and plan applications

The same project can illustrate concurrency and latency for a backend role, or context management and retrieval for an AI agent role. Choose from seven technical tracks and five career stages. You can also add a job description.

![Expanding a comparison of the same project for backend and AI agent roles](docs/showcase/roles.webp)

### Edit and review again

Revised one entry? Omni-Eval can reuse earlier feedback that still applies. Open the new report to see what changed.

![Editing an entry in the résumé and running a follow-up review](docs/showcase/recheck.webp)

<sub>This demo uses a sample résumé and simulated model responses. Playback time does not reflect actual review speed.</sub>

## Small details

### Three review styles

Choose a gentle, balanced or blunt review. The scoring criteria stay the same across all three styles.

<p align="center">
  <img src="docs/showcase/tone.webp" width="548" alt="Switching between the three review styles">
</p>

### Achievement badges

Select a badge to see which experience earned it.

<p align="center">
  <img src="docs/showcase/medals.webp" width="600" alt="Viewing the evidence behind an achievement badge">
</p>

### Score history

Look back at earlier reviews in the editor to see how your résumé has evolved.

<p align="center">
  <img src="docs/showcase/history.webp" width="392" alt="Browsing locally saved scores by date">
</p>

<a id="usage"></a>
<a id="start"></a>

## Quick start

- **Write a résumé.** [Open the editor](https://hanaroku152.github.io/Omni-Resume/), edit the sample or start a new résumé. Choose **导出 PDF**, then **Save as PDF** in the print dialog. No API key required.
- **Get feedback.** Choose **简历评测** in the editor or [upload a PDF](https://hanaroku152.github.io/Omni-Resume/eval/). Select a stage and role, then enter your DeepSeek key. A separate vision model is optional. Providers may charge for automatic connection checks and reviews.

<a id="privacy"></a>

## Data and privacy

Drafts stay in this browser. Download a backup before clearing site data. After you confirm a review, résumé text and page images go to your chosen model providers. **Downloaded HTML reports include the unmasked original.** Check before sharing. [Privacy and local diagnostics](docs/privacy.md)

## Development and deployment

Install [Node.js](https://nodejs.org/) 22 or later and run the commands below. Open the local URL printed by Vite for the editor, or append `/eval/` for standalone review.

```sh
git clone https://github.com/Hanaroku152/Omni-Resume.git
cd Omni-Resume
npm ci
npm run dev
```

[Build and deployment](docs/release.md#local-release) · [Git collaboration](docs/collaboration.md) · [Evaluation guide](docs/omni-eval/MVP.md) · [Optional gateway](docs/omni-eval/gateway.md) · [Regression testing](eval-reports/README.md) · [Issues](https://github.com/Hanaroku152/Omni-Resume/issues)

## Credits and license

Thanks to [@Xiaoc7r](https://github.com/Xiaoc7r) for creating [DiyJobResume](https://github.com/Xiaoc7r/DiyJobResume), the foundation of Omni-Resume.

You can create, export and submit your own résumé for free. [PolyForm Noncommercial 1.0.0](LICENSE.md) permits noncommercial use, modification and redistribution. Retain the license text or link and the Required Notice when redistributing.

For commercial uses outside the [additional permissions](LICENSING.md), obtain prior written authorization from Hanaroku152. Contact 799243133@qq.com.

[Font licenses](FONT_LICENSES.md) · [Icon credits](public/ICON-NOTICES.txt)

Required Notice: Copyright (c) 2026 Xiaoc7r (https://github.com/Xiaoc7r/DiyJobResume)

## Star History

[![Omni-Resume Star History](https://api.star-history.com/svg?repos=Hanaroku152/Omni-Resume&type=Date)](https://www.star-history.com/#Hanaroku152/Omni-Resume&Date)
