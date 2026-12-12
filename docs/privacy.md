# Omni-Resume · 数据与隐私

## 默认编辑

简历正文、已插入的图片、草稿记录和界面偏好保存在当前浏览器的本地存储中。不同浏览器、域名或端口使用各自的存储空间。无痕窗口关闭、网站数据清理或存储空间不足都可能导致改动丢失。重要版本请从「文件」下载 JSON 备份。

图标检索在本机进行。网站按需请求本站托管的字体、索引和图像。站点运营者可能看到资源请求记录。打开外部链接会访问对应网站。

## 文件夹与备份

开发或本地预览服务可读取配置的简历目录。请保持服务仅监听本机回环地址。静态发布包不包含该服务，也不包含本地简历目录。敏感文件请放在项目之外，尤其不要放进 public 或 docs。

导出的 PDF、JSON、协作文件和截图可能含有个人信息。JSON 还可能保留图片、隐藏图层和可恢复的数据。分享前请检查实际文件，删除个人文档时也应检查下载目录和磁盘备份。

## 可选 AI

常规排版无需配置 API。启用 AI 并提交请求时，正文、标题、排版参数、提示词和相关对话上下文可能发送至你选择的接口。提供方按其自身规则处理数据。测试连接也会访问接口。

保存的 API 密钥保存在浏览器本地存储中，同源脚本可读取。请勿在公用设备上保存密钥。停用前清除已保存的接口凭据。清理整站数据前先备份需要保留的简历。

## Privacy

The editor stores drafts, images, history and settings in this browser. A different origin or port has separate storage. Keep JSON backups. An exported file can contain hidden layers and personal information.

The development and preview servers can access the configured local folder. Keep them on localhost. The static release excludes those services and documents. Site hosts may log requests for fonts and icons.

Optional AI requests can send résumé text, headings, formatting, prompts and conversation context to the configured provider. Saved keys are accessible to same-origin scripts. Avoid shared computers, remove credentials when finished and back up drafts before clearing site data.
