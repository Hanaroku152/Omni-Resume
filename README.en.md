<div align="center">

<img src="public/favicon.svg" width="60" alt="">

# Omni-Resume

**Write your résumé. See what makes it stand out.**

[Editor](#editor) · [AI review](#eval) · [Quick start](#start)

[Sample report](docs/omni-eval/sample.html?raw=1) · [简体中文](README.md)

</div>

<a id="editor"></a>

## Omni-Resume ｜ Résumé editor

Start with a blank page or a template. Edit on the left and watch the A4 preview update on the right. Click a sentence on the page to jump to its source.

Edit by section or in Markdown, adjust icons, type and spacing, then check each page before saving a PDF. **Editing and PDF export require neither an account nor an API key.**

![Section editor beside a live A4 résumé preview](docs/showcase/editor-cover.png)

<a id="eval"></a>

## Omni-Eval ｜ AI résumé review

Choose **简历评测** in the editor, or open `/eval/` to review an existing PDF in its original layout.

Pick a career stage and target roles. The report covers strengths, scoring evidence, annotations and a plan for applications. A video platform project might lead with real-time messaging for a backend role. Which part would you highlight for an AI agent role?

![A sample report with an overview, score and achievement badges](docs/showcase/review-cover.png)

[Download the interactive sample](docs/omni-eval/sample.html?raw=1) and open it in a browser to explore without API keys. The demos use fictional résumé data and sample scores. The interface is in Chinese.

## A closer look at your experience

### Bring your own PDF

Drop in a PDF, choose a primary role and optionally paste a job description. Scans are supported. For blurry or multi-column pages, check the reading order under **校对识别内容** first.

![Uploading a PDF and selecting roles alongside the original page](docs/showcase/pdf.webp)

### What can you change today?

Select a radar axis to see the evidence behind a score. Move the timeline from today to the next few weeks and months to compare quick formatting changes with longer-term work. Projections assume you complete the suggested actions.

![Exploring score projections and recommendations over time](docs/showcase/growth.webp)

<a id="review"></a>

### One sentence, two useful observations

> Across 120 course questions, the number with a reference passage in the top five results rose from **82 to 101**.

Keep that comparison. If the same questions were used for tuning and evaluation, the result still leaves open how well the change works on new questions. Select either comment to see the passage in context.

![Two annotations point to the same retrieval experiment](docs/showcase/notes.webp)

## Small details

### Review styles

Choose an encouraging, balanced or direct tone.

<p align="center">
  <img src="docs/showcase/tone.webp" width="548" alt="Three feedback styles">
</p>

### Achievement badges

Open a badge to see the experience behind it.

<p align="center">
  <img src="docs/showcase/medals.webp" width="600" alt="Exploring badges">
</p>

### Role comparison

Compare what to highlight for backend and agent roles.

<p align="center">
  <img src="docs/showcase/roles.webp" width="548" alt="Role-specific guidance">
</p>

### Score history

Hover over the curve in the editor to revisit dates and scores.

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

## FAQ

**Which API keys do I need?**<br>
AI review requires both text and vision keys. Click a provider name to change its compatible endpoint. Entering or restoring keys triggers a connection check with test text or a solid-color image. Both checks must pass. Providers may charge for these requests.

**Can I review a revision made in another editor?**<br>
Export the revised PDF and select **上传新版复评** in the same session. Keep the target role and career stage consistent for comparison. Uploading a PDF does not create an editor draft.

**How do I move my drafts to another device?**<br>
Use **文件 → 下载可编辑备份** for one document, or **下载全量备份** and **恢复全量备份** for all résumés and templates. Restoring again creates additional copies.

## Privacy

Drafts stay in the current browser. PDF recognition runs locally. Starting an AI review sends text and page images to your selected providers. **Downloaded HTML reports contain the unmasked original.** Check before sharing. [Privacy and local diagnostics](docs/privacy.md)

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

## Star History

[![Omni-Resume Star History](https://api.star-history.com/svg?repos=blackirlsama/Omni-Resume&type=Date)](https://www.star-history.com/#blackirlsama/Omni-Resume&Date)
