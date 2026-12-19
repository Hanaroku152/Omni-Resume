# Omni-Resume 发布指南

## v0.6.0 候选版

- 编辑器与独立 PDF 测评共用经历识别、原文批注和投递建议。改动简历后可复用仍然有效的审阅结果，未完成的复评保留上次完整报告。
- 编辑器的全量备份包含已保存的测评报告和原稿截图。请妥善保管备份。独立 PDF 测评历史仍保存在原浏览器。
- 公开示例保留脱敏前的参考评分。使用精简后的公开稿重新测评，分数可能不同。运行 `scripts/refresh-sample.ts` 会重新试算并覆盖示例，发布前应核对评分说明、截图及动图。

正式发布前核对[封版清单](./omni-eval/release-scope.md)。候选版本号不代表已完成验收。

## 本地验收

使用 Node.js 22 或 24 和仓库锁文件。浏览器测试使用独立简历目录。Windows 需要 Edge，Linux 需先执行 `npx playwright install --with-deps chromium`。

```sh
npm ci
npm test
npm run eval:check
npm run build
npm run test:e2e
```

浏览器测试会先运行生产构建。构建包含 TypeScript 检查、静态文件白名单校验、校徽与品牌索引校验，并将隐私说明及许可文件复制到 dist。文件名和索引检查无法判断截图、代码或正文中是否包含个人信息，发布前仍须检查演示内容与素材授权。

## 本地发布包

Windows 下在仓库根目录使用 PowerShell 运行 `.\scripts\package-site.ps1`。脚本重新构建并生成带时间戳的 ZIP 和 SHA-256 文件，保存在 release 目录。其他系统运行 `npm run build` 后将 dist 目录内的文件打包，保持 index.html 在根目录。

解压到独立目录，在该目录内通过本地静态 HTTP 服务访问。装有 Python 3 时可以执行 `python -m http.server 4188 --bind 127.0.0.1`，然后打开 http://127.0.0.1:4188/ 。直接双击 HTML 可能无法加载模块。浏览器数据按地址和端口隔离，更换地址前请从原站点导出 JSON 备份。

核对浅色和深色模式、图标搜索、模板切换、导入与 PDF 预览。静态包不包含本机文件夹服务。部署到子目录时保留 assets、crests、marks、licenses 及根目录的说明文件。

## 仓库工作流

- Verify editor 在推送到 main 或提交面向 main 的 PR 时运行。仅修改中英文 README 或 `docs/showcase/` 的提交只检查文档链接。main 的完整检查通过后，静态构建产物保留七天。
- 推送到 main 会自动触发 Build, test and publish，也可在 Actions 中从 main 手动运行。合并前核对站点可见性、Pages 配置和 github-pages 环境审批。构建与测试通过后，部署任务只接收 dist。
- 回退时可重新部署已验收的静态包，或在新提交中撤销问题改动并重新测试。保留原始提交历史。

## Local release

Run `npm ci`, `npm test`, `npm run eval:check`, `npm run build` and `npm run test:e2e`. The browser suite builds the production site in dist. On Windows run `.\scripts\package-site.ps1` to build, archive and checksum it. Serve the extracted contents over loopback HTTP. A different port has separate browser storage.

Pushing to main starts the Pages workflow automatically. You can also run it manually from main. Review privacy, branding permissions, repository settings and environment approvals before merging. Only the static dist directory belongs in the deployment.
