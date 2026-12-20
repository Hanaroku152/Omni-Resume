# 花绿青
电话：123 4567 8910 | 邮箱：[hello@example.com](mailto:hello@example.com) | 求职意向：后端 / Agent 开发

## 教育背景
### :tju:天津大学（985工程） <span data-resume-role="separator">|</span> 软件工程 <span data-resume-role="separator">|</span> <span data-resume-role="secondary">本科</span> | 2024.0X-2028.0X

## 实习经历
### :wechat:腾讯 <span data-resume-role="separator">|</span> 滚木事业部 <span data-resume-role="separator">|</span> <span data-resume-role="secondary">AI 应用开发实习生</span> | 2026.0X-2027.0X
- **任务编排：** 针对 Agent 直接生成指令容易出错的问题，设计结构化输出协议，让模型描述意图，由程序负责校验和执行。将准备工作与模型推理解耦，缩短任务耗时。
- **自动化评测：** 负责搭建 Agent 自动化评测流程，把人工评审标准拆成可执行的规则。结合规则校验和模型评审，对比不同方案的表现，为线上选型提供依据。
### :kuaishou:快手 <span data-resume-role="separator">|</span> 滚木事业部 <span data-resume-role="separator">|</span> <span data-resume-role="secondary">AI 应用开发实习生</span> | 2026.0X-2026.0X
- **链路追踪：** 针对 Agent 异步执行时调用关系丢失的问题，设计追踪协议，让上下文随任务传递。将采集与处理解耦，缩短线上问题的定位时间。
- **模型部署：** 参与模型轻量化工作，清洗训练数据并微调小模型。逐项核对新旧模型的输出一致率，部署后降低了模型调用成本。
### :bytedance:字节跳动 <span data-resume-role="separator">|</span> 滚木事业部 <span data-resume-role="separator">|</span> <span data-resume-role="secondary">后端开发实习生</span> | 2026.0X-2026.0X
- **在线服务：** 负责将基于规则的处理逻辑升级为模型推理。根据算法团队的方案训练模型，接入在线特征和批量推理。上线后通过多组对照实验验证效果。
- **流程自动化：** 主导开发服务端 Agent，把多步操作串成可恢复的工作流。任务中断后可从断点恢复，工具已在多个业务团队使用。

## 开源贡献
### :github:开发者工具 <span data-resume-role="separator">|</span> 开源贡献
- **社区贡献：** 修复开发工具的导出问题，补充异常路径的测试，并改进命令行工具的错误提示。

## 项目经历
### :bilibili:EchoFrame <span data-resume-role="separator">|</span> 高并发视频平台 <span data-resume-role="separator">|</span> 个人开源（100+ Stars） | [github.com/Hanaroku152/EchoFrame](https://github.com/Hanaroku152/EchoFrame)
- **实时弹幕：** 针对热门房间的弹幕扇出瓶颈，将推送与存储解耦。用 Netty WebSocket 批量广播，RocketMQ 削峰后写入 MySQL，采用 Canal 将数据同步到 Redis，缓解读热点。单机压测下，同一房间 10,000 个连接、每秒发送 1,000 条弹幕时，P95 延迟为 69 ms。
- **创作者助手：** 面向视频评论和弹幕分析，按用途动态组装上下文，固定提示词前缀以复用 Prompt Cache，达到长度阈值后异步生成结构化摘要。通过 Skill 编排多工具调用，结合 Embedding 分桶召回和 Rerank 筛选代表性反馈，生成可追溯到原文的视频分析报告。

## 专业技能
- **编程语言：** 熟练掌握 **Java**、**Python**、**Go**，理解集合框架、泛型、反射、异常机制及常用数据结构；
- **并发与 JVM：** 熟练掌握 **JUC**、**JMM**，理解线程池、AQS、CAS、ThreadLocal、类加载及垃圾回收机制；
- **数据库与缓存：** 熟练掌握 **MySQL**、**Redis**，理解索引、事务、MVCC、锁、SQL 优化、缓存一致性及分布式锁；
- **消息中间件：** 熟练掌握 **RocketMQ**、**Kafka**，理解可靠投递、消费幂等、顺序消费、重试机制及消息积压治理；
- **开发框架：** 熟练掌握 **Spring Boot**、**Spring Cloud**、**Netty**，理解 IOC、AOP、事务及常用设计模式；
- **计算机基础：** 熟悉计算机网络与操作系统，理解 TCP/IP、HTTP、进程线程、死锁、I/O 多路复用及内存管理；
- **Agent：** 熟练掌握 **ReAct**、**RAG**、**MCP**、**Function Calling** ，理解 Harness、Memory、状态管理及可观测性；
- **AI Coding：** 熟练使用 **Claude Code**、**Codex**、**Cursor**，具备 Prompt 设计、代码重构、自动化测试及调试能力。
