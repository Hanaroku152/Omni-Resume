# Omni-Eval Loop

用 Codex 打开克隆后的仓库根目录。首次运行 npm ci，然后运行 npm run dev:loop，使用终端打印的 127.0.0.1 地址。选择本地检查可以完全离线测试。成功打开评测报告后，等终端出现 [Omni-Eval Loop] 和记录路径。普通 npm run dev、预览及发布版不会自动记录。

在 Codex 新会话中输入：

> $omni-eval-loop 复盘最新报告，先找出一处有原文依据的误判，写合成回归测试，修复并用相同输入重算。

若客户端未发现技能，可直接让它按 .agents/skills/omni-eval-loop/SKILL.md 操作。

## 记录

latest.json 指向最后写完的记录。runs/<ID>/ 使用 UTC 时间和 UUID 命名，每次写入独立目录。仅有 complete.json 的目录视为完整。失败时检查浏览器控制台，单次上限 8 MiB。关闭窗口或连接中断可能丢失未完成的保存。

| 文件 | 内容 |
| --- | --- |
| manifest.json | schema、模式、输入摘要、分数、阻断项 |
| input.json | 脱敏后的结构化事实、目标、JD、已接受的模型判定 |
| prompts.json、responses.json | 本次面板中调用的系统提示、文本输入和经遮盖的回复正文，按 index 对齐 |
| trace.json | 调用耗时、状态、模型、可用的令牌数、任务重试和复用情况 |
| scoring.json | 分组、明细、加分、原始分与最终分 |
| report.json | 检查项、批注、综合评价和修改建议 |
| report.html | 供本地打开的静态数据摘要，不含原始页面或截图 |

只在生成报告时写入。复用缓存不会制造新的调用。模型请求失败后若没有打开报告，也不会生成记录。

## 复盘

```sh
npm run --silent eval:loop -- latest
npm run --silent eval:loop -- list
npm run --silent eval:loop -- replay ID
npm run --silent eval:loop -- compare OLD_ID latest
npm run benchmark
```

ID 替换为 list 输出的完整 id。replay 使用当前代码和已保存的判定，changes 为空表示被比较的指标未变。脱敏可能改变原始打分，修改前先重放一次。compare 在输入摘要不同时返回 sameInput=false。更改提示词后请在界面重新生成并检查 trace 是否复用旧结果，模型可能计费。命令不会调用模型或覆盖历史。

运行 node scripts/test-eval-loop.mjs 可在隔离目录验证浏览器归档和回放，需要 Playwright 浏览器（Windows 用 Edge，其他平台用 Chromium）。

## 隐私

仅在自己信任的本地工作区开启。归档不采集请求头、接口配置、图片或推理过程。文本会遮盖常见邮箱、手机号、链接及部分密钥格式，仍可能含姓名、学校、公司和业务细节。不要将密钥写进简历。记录明文保存在本机，不自动清理，避免同步该目录。授权 Codex 阅读时内容会进入当前会话。分享问题请使用合成样例。清理时关闭开发服务器，移除 runs 和 latest.json，保留本说明。
