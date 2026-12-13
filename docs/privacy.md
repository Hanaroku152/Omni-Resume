# Omni-Resume · 数据与隐私

## 默认编辑

简历正文、已插入的图片、草稿记录和界面偏好保存在当前浏览器的本地存储中。不同浏览器、域名或端口使用各自的存储空间。无痕窗口关闭、网站数据清理或存储空间不足都可能导致改动丢失。重要版本请从「文件」下载 JSON 备份。

图标检索在本机进行。网站按需请求本站托管的字体、索引和图像。站点运营者可能看到资源请求记录。打开外部链接会访问对应网站。

## 文件夹与备份

开发或本地预览服务可读取配置的简历目录。请保持服务仅监听本机回环地址。静态发布包不包含该服务，也不包含本地简历目录。敏感文件请放在项目之外，尤其不要放进 public 或 docs。

导出的 PDF、JSON、协作文件和截图可能含有个人信息。JSON 还可能保留图片、隐藏图层和可恢复的数据。分享前请检查实际文件，删除个人文档时也应检查下载目录和磁盘备份。

## 可选 AI

常规排版无需配置 API。启用 AI 并提交请求时，正文、标题、排版参数、提示词和相关对话上下文可能发送至你选择的接口。提供方按其自身规则处理数据。测试连接也会访问接口。

评测和助手的 API 密钥默认只放在当前页面的内存中，刷新后需要重新输入。助手首次读取旧配置时会尝试移除本地存储中的旧密钥。浏览器内存中的凭据仍可被同源脚本访问。仅在可信的页面使用个人密钥，不向客户端分发共享服务商密钥。

## 简历评测

本地预检不调用模型。普通 AI 审阅发送求职目标和经历文字。深度评测可能向文本服务发送岗位描述、方向、要求和经历，向视觉服务发送页面截图、可见文字、字号及坐标。各组审阅完成后，文本服务还会收到一次综合解读请求，包含处理过的经历、岗位目标和各项检查状态，不附带截图。两项服务可使用不同的接收地址。默认遮盖页首、常见联系方式和图片，仅用于发往视觉服务的副本。校名、项目名、业务数据和部分个人信息仍可能保留。请检查实际待发送内容。请求重试可能产生额外费用。

报告 HTML 包含未遮盖的完整原稿，JSON 也包含正文和证据。会话内复评可保留上次的部分引文。公开分享前检查所有内容。离线打开的文件无法回写编辑器。

## Privacy

The editor stores drafts, images, history and settings in this browser. A different origin or port has separate storage. Keep JSON backups. An exported file can contain hidden layers and personal information.

The development and preview servers can access the configured local folder. Keep them on localhost. The static release excludes those services and documents. Site hosts may log requests for fonts and icons.

Optional AI requests can send résumé text, headings, formatting, prompts and conversation context to the configured provider. Provider credentials are kept in page memory and remain accessible to same-origin scripts. Deep review can transmit job descriptions, text and page images to separately configured services. Redaction is best effort. Downloaded reports include original, unmasked content. Avoid shared computers, remove credentials when finished and back up drafts before clearing site data.
