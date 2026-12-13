<div align="center">

<img src="public/favicon.svg" width="72" alt="Omni-Resume">

# Omni-Resume

A local-first résumé editor with live pagination, Markdown and PDF export.

[简体中文](README.md) · [Privacy](docs/privacy.md#privacy) · [Release guide](docs/release.md#local-release)

</div>

![Omni-Resume editor with the default sample](docs/workspace.png)

The interface is in Chinese. Select **新建我的简历** to create a separate draft, or experiment with the sample. Click the paper to locate a paragraph in the editor. Select text to open the formatting toolbar. Hold a heading to move a section.

- **简单编辑** edits the résumé as structured fields. **Markdown** edits the same text.
- **自由模式** adds drawings and layers. **模板制造** creates a reusable layout.
- **图标库** searches local school and brand icons. New image icons travel with a JSON backup.
- **优化至一页** previews tighter spacing without shrinking the font. Review the changes before accepting.
- **导出 PDF** opens a print preview. Choose Save as PDF in the browser, turn off headers and footers and enable background graphics.

## Run locally

Use Node.js 22 or 24. From a checkout of the private repository, run the following commands.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Browser storage is scoped to the site and port. Download a JSON backup before changing domains, clearing storage or moving to another device. The local development and preview services can read the configured résumé folder. Keep them bound to the loopback interface.

## Verification

```sh
npm test
npm run build
npm run test:e2e
```

Browser tests use Edge on Windows and Playwright Chromium on Linux. They run against an isolated folder of test documents. See the [release guide](docs/release.md) for the local archive and manual deployment workflow.

## Credits and terms

Maintained by [@blackirlsama](https://github.com/blackirlsama). Based on [DiyJobResume](https://github.com/Xiaoc7r/DiyJobResume) by Xiaoc7r. The editor retains the [PolyForm Noncommercial 1.0.0 license](LICENSE.md) and the [original licensing notice](LICENSING.md). See [font licenses](FONT_LICENSES.md) and [icon sources](public/ICON-NOTICES.txt) for third-party assets.

Required Notice: Copyright (c) 2026 Xiaoc7r (https://github.com/Xiaoc7r/DiyJobResume)

## Omni-Eval

Open the top-right review action in simple or Markdown mode. Local checks require no credentials. Full review defaults to one image-capable model and one key. Open review settings to choose local checks or configure separate providers. Only confirm after inspecting the destinations and outgoing evidence. The offline report contains the full original résumé. See the [evaluation guide](docs/omni-eval/MVP.md), [optional gateway](docs/omni-eval/gateway.md) and [offline benchmark](benchmark/README.md).
