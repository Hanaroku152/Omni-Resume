# Omni-Resume · 数据与隐私

## PDF 原稿评测

浏览器在本机解析 PDF，扫描件识别所需的中英文资源从本站加载。文件和识别内容不写入编辑器草稿。确认发送后，才向配置的模型服务发送预览所示的内容。照片、侧栏和扫描件中的隐私信息可能未被遮盖，请仔细核对。下载的 HTML 报告包含原始页面图像，请妥善保管。

## 本地测评日志

编辑器与独立 PDF 评测在后台记录诊断信息，不显示日志入口。通过本机 localhost 或 127.0.0.1 运行项目自带的开发或预览服务时，日志保存在项目根目录的 `logs/omni-eval.json`。可直接查看或删除这个文件。该目录已被 Git 忽略。

在线版和本机文件写入不可用时，日志保存到浏览器的站点专属文件系统（OPFS），路径为 `logs/omni-eval.json`。在支持的浏览器中可通过开发者工具的「应用」→「存储」→「存储分区」→「文件系统」查看。若浏览器不支持此方式，则回退到本站 localStorage 的 `omni-eval:diagnostics:v1`。没有可用存储时跳过记录。每次写入只保留近 7 天的最近 20 次，停止使用后不会定时删除。

日志保存测评时间、入口、任务状态、耗时、请求次数、故障分类和视觉审阅缺失页码。日志不保存简历、文件名、截图、API Key、接口地址、提示词或模型原始回复，不自动上传。日志文件包含使用时间，分享前请自行检查。开发者主动开启的 Omni-Eval Loop 与此功能分开。

视觉审阅失败或仅覆盖部分页面时，可在结果弹窗选择「重试视觉审阅」。此操作只向视觉模型发送缺失页面的图片和相关排版信息，可能产生模型调用费用。已经下载的报告不会自动更新。

## 默认编辑

简历正文、已插入的图片、草稿记录和界面偏好保存在当前浏览器的本地存储中。不同浏览器、域名或端口使用各自的存储空间。无痕窗口关闭、网站数据清理或存储空间不足都可能导致改动丢失。重要版本请从「文件」下载 JSON 备份。

首次升级会将旧版简历复制到当前浏览器的 IndexedDB。原来的本地数据仍保留，之后的修改和删除仅作用于新库。请关闭旧版标签页，避免继续编辑旧副本。迁移副本与新库都在同一个浏览器内，清除网站数据会同时删除两者。

「文件 → 下载全量备份」生成未加密的 JSON，包含当前简历库、照片、历史版本、助手对话与摘要、评分、勋章、编辑器内保存的完整测评报告（含原稿截图、求职方向和岗位描述）、评测处理记录、自定义模板、模板草稿及本地偏好。独立 PDF 评测记录不随编辑器备份迁移。备份不包含模型连接配置、保存的 API 密钥、磁盘文件关联或旧版迁移留存数据。对话和正文中自行输入的敏感信息也会随文件保存。请妥善保管，只恢复可信文件。

恢复会新建简历和模板副本，历史版本及相关记录归入对应副本。已有的主题、视图、最近使用的图标和模板草稿优先保留。恢复不会修改原磁盘文件。

图标检索在本机进行。网站按需请求本站托管的字体、索引和图像。站点运营者可能看到资源请求记录。打开外部链接会访问对应网站。

## 文件夹与备份

开发或本地预览服务可读取配置的简历目录。请保持服务仅监听本机回环地址。静态发布包不包含该服务，也不包含本地简历目录。敏感文件请放在项目之外，尤其不要放进 public 或 docs。

导出的 PDF、JSON、协作文件和截图可能含有个人信息。JSON 还可能保留图片、隐藏图层和可恢复的数据。分享前请检查实际文件，删除个人文档时也应检查下载目录和磁盘备份。

## 可选 AI

常规排版无需配置 API。启用 AI 并提交请求时，正文、标题、排版参数、提示词和相关对话上下文可能发送至你选择的接口。提供方按其自身规则处理数据。测试连接也会访问接口。

评测和助手的 API 密钥默认只放在当前页面的内存中，刷新后需要重新输入。选择记住 Key 后，浏览器在此站点的 IndexedDB 中保存加密的评测配置和不可导出的解密密钥。同源脚本和使用同一浏览器配置的人仍能使用这些凭据。仅在私人设备启用。取消勾选会删除保存的配置，已打开的页面刷新后才会清除内存中的 Key。评测窗口会在输入或恢复 Key 后自动试连，仅发送测试文字或纯色图片，不包含简历，服务商可能计费。助手首次读取旧配置时会尝试移除本地存储中的旧密钥。浏览器内存中的凭据仍可被同源脚本访问。仅在可信的页面使用个人密钥，不向客户端分发共享服务商密钥。

## 简历评测

本地预检不调用模型。普通 AI 审阅发送求职目标和经历文字。深度评测可能向文本服务发送岗位描述、方向、要求和经历，向视觉服务发送页面截图、可见文字、字号及坐标。各组审阅完成后，文本服务还会收到一次综合解读请求，包含处理过的经历、岗位目标和各项检查状态，不附带截图。两项服务可使用不同的接收地址。默认遮盖页首、常见联系方式和图片，仅用于发往视觉服务的副本。校名、项目名、业务数据和部分个人信息仍可能保留。请检查实际待发送内容。请求重试可能产生额外费用。

报告 HTML 包含未遮盖的完整原稿，JSON 也包含正文和证据。会话内复评可保留上次的部分引文。公开分享前检查所有内容。离线打开的文件无法回写编辑器。

## Privacy

The editor stores drafts, images, history and settings in this browser. A different origin or port has separate storage. Keep JSON backups. An exported file can contain hidden layers and personal information.

The development and preview servers can access the configured local folder. Keep them on localhost. The static release excludes those services and documents. Site hosts may log requests for fonts and icons.

Optional AI requests can send résumé text, headings, formatting, prompts and conversation context to the configured provider. By default, credentials stay in page memory. If you choose to remember review keys, encrypted settings and a non-exportable key are stored in IndexedDB. Same-origin scripts and other users of this browser profile can still use them. Click the provider row to forget them and reload any other open tabs. Deep review can transmit job descriptions, text and page images to separately configured services. Redaction is best effort. Downloaded reports include original, unmasked content. Avoid shared computers, remove credentials when finished and back up drafts before clearing site data.
