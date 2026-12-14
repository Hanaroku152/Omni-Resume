# 花绿青
电话：123 4567 8910 | 邮箱：[hello@example.com](mailto:hello@example.com)

## 教育背景
### :tju:天津大学（985工程） <span data-resume-role="separator">|</span> 软件工程 <span data-resume-role="separator">|</span> <span data-resume-role="secondary">本科</span> | 2023.09 - 2027.06
- **主修课程：** 数据结构与算法、操作系统、计算机网络、数据库系统

## 实习经历
### :bytedance:字节跳动 <span data-resume-role="separator">|</span> DickDoc <span data-resume-role="separator">|</span> <span data-resume-role="secondary">后端开发实习生</span> | 2026.06 - 2026.09
- **素材库跨端同步：** 负责 DickDoc 素材库的增量同步接口。修复了用户在手机上批量删除图片后，电脑端重新联网仍能看到部分已删图片的问题。
  - **分页漏读：** 批量删除时，多条记录共用一个时间戳。原接口只查询晚于上一页末条记录的变更，导致跨页时漏读。改用工作区内递增的变更序号分页，游标过期时通知客户端重新拉取快照。
  - **编辑冲突：** 针对离线编辑后重新提交的场景，用请求 ID 识别重复请求，按素材版本号校验写入，防止旧草稿覆盖新版本。与客户端联调，补充断网重连、跨端删除和并发改名等 **24 组回归用例**。
- **素材预览：** 排查相册首屏加载慢的问题，发现缩略图还没生成时，列表会直接下载原图。改为上传后优先生成缩略图，未就绪时返回占位图，提供批量查询接口。同一相册冷启动加载首屏 24 张图，**传输量由 8.6 MB 降至 1.9 MB**。
- **批量导出：** 为避免一个素材转码超时导致整批重跑，按批次和素材 ID 记录转码结果，开发失败项查询和重试接口。模拟单个素材超时，验证重新打包时能复用其余已转码文件。

## 项目经历
### :book:拾页 <span data-resume-role="separator">|</span> 课程资料问答助手 <span data-resume-role="separator">|</span> <span data-resume-role="secondary">后端开发</span> | 2025.10 - 2026.01
- **原文定位：** 为方便复习时查找公式上一页的符号定义，用 PyMuPDF 提取讲义中的文本块和坐标，按章节切分并保留跨页公式的上下文。点击回答中的引用可跳转到原页并高亮对应段落。
- **检索与评测：** 从课程习题中选取 120 道题，逐题标注答案所在段落。分析未命中的问题后，针对算法名和课程缩写加入 BM25 关键词检索，用 RRF 合并关键词和向量检索结果。同一题集上，**前 5 条结果命中参考段落的题数从 82 道增至 101 道**。
- **讲义版本管理：** 为避免课件插页后历史回答跳错页，将引用绑定到讲义版本和段落 ID，保留旧版原文。更新时按页比对内容摘要，只为有改动的页面重新生成向量。
### :bilibili:EchoFrame <span data-resume-role="separator">|</span> 高并发视频平台 <span data-resume-role="separator">|</span> <span data-resume-role="secondary">个人开源（100+ Stars）</span> | [github.com/blackirlsama/EchoFrame](https://github.com/blackirlsama/EchoFrame)
- **实时弹幕：** 将弹幕推送与存储解耦，用 Netty WebSocket 批量广播，RocketMQ 缓冲写入请求，按播放时间写入 Redis ZSet 支持回放。**单机同房间 10,000 个连接、每秒发送 1,000 条弹幕时，P95 延迟为 69 ms**。
- **视频上传：** 基于 MinIO 实现分片上传和断点续传，网络中断后仅重传缺失或失败的分片。用文件指纹识别重复视频，命中时直接复用已有文件。
- **缓存一致性：** 业务请求只写 MySQL，通过 Canal 订阅 Binlog，异步更新 Redis，减少业务层双写，保证缓存与数据库最终一致。
- **创作者 Agent：** 按用途组织评论和弹幕上下文，固定提示词前缀以复用 Prompt Cache，超出长度阈值时异步生成摘要。通过 Skill 编排工具调用，结合向量召回和重排筛选代表性反馈，生成**可追溯至原始评论和弹幕的分析报告**。

## 技能及优势
- **后端开发：** 熟悉 HTTP、WebSocket，能设计增量同步、断点续传和批量任务接口，处理重复请求与并发写入冲突。
- **数据存储：** 熟悉 MySQL 和 Redis，使用过有序集合实现弹幕回放，了解基于 Binlog 的缓存同步机制。
- **消息队列与对象存储：** 使用过 RocketMQ 进行异步写入和削峰，熟悉 MinIO 分片上传、失败重试与文件去重。
- **检索与 AI 应用：** 能用 Python 处理 PDF 文档，有混合检索、结果重排、引用溯源及 Agent 工具调用实践。
- **测试与排障：** 能通过网络请求记录定位加载瓶颈，针对断网重连、并发更新和任务超时设计回归用例。
