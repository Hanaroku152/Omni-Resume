# Omni-Resume 发布指南

## 本地验收

使用 Node.js 22 或 24 和仓库锁文件。浏览器测试使用独立简历目录。Windows 需要 Edge，Linux 需先执行 `npx playwright install --with-deps chromium`。

```sh
npm ci
npm test
npm run test:e2e
```

浏览器测试会先运行生产构建。构建包含 TypeScript 检查、静态文件白名单校验、校徽与品牌索引校验，并将隐私说明及许可文件复制到 dist。文件名和索引检查无法判断截图、代码或正文中是否包含个人信息，发布前仍须检查演示内容与素材授权。

## 本地发布包

Windows 下在仓库根目录使用 PowerShell 运行 `.\scripts\package-site.ps1`。脚本重新构建并生成带时间戳的 ZIP 和 SHA-256 文件，保存在 release 目录。其他系统运行 `npm run build` 后将 dist 目录内的文件打包，保持 index.html 在根目录。

解压到独立目录，在该目录内通过本地静态 HTTP 服务访问。装有 Python 3 时可以执行 `python -m http.server 4188 --bind 127.0.0.1`，然后打开 http://127.0.0.1:4188/ 。直接双击 HTML 可能无法加载模块。浏览器数据按地址和端口隔离，更换地址前请从原站点导出 JSON 备份。

核对浅色和深色模式、图标搜索、模板切换、导入与 PDF 预览。静态包不包含本机文件夹服务。部署到子目录时保留 assets、crests、marks、licenses 及根目录的说明文件。

## 仓库工作流

- Verify editor 在 main 的推送和合并请求上运行测试。main 推送通过后上传静态构建产物，自动过期时间为七天。
- Build, test and publish 仅接受手动触发，且限定 main 分支。发布前检查站点可见性、仓库的 Pages 可用性、GitHub Actions 来源以及 github-pages 环境审批。需要上线时，在 Actions 手动运行该工作流。构建与浏览器测试通过后，部署任务只接收 dist。
- 回退时可重新部署已验收的静态包，或在新提交中撤销问题改动并重新测试。保留原始提交历史。

## Local release

Run `npm ci`, `npm test` and `npm run test:e2e`. The browser suite builds the production site in dist. On Windows run `.\scripts\package-site.ps1` to build, archive and checksum it. Serve the extracted contents over loopback HTTP. A different port has separate browser storage.

Pushes run checks only. Pages deployment requires a manual run from main. Review privacy, branding permissions, repository settings and environment approvals before publishing. Only the static dist directory belongs in the deployment.
