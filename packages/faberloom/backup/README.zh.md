---
description: "本 DeepSeek Harness 构建中的原生产品模块（ctx.faberloomBackup）：知识导出、恢复、完整性与迁移。"
kind: "package-reference"
---

# @deepseek-ai/dsh-faberloom-backup

[English](README.md) | 中文

## 概述

此包承载知识导出、恢复、完整性与迁移。它注册 `ctx.faberloomBackup` 主机服务，把已打开的 FaberLoom 存储域快照为一个持久、经完整性校验的备份，并可将其恢复。声明的集合包含已保存的 MCP 注册表服务器、分配规则、教学更正与候选、面板提议、入站游标与工作遥测行，而邮箱密码在写入载荷之前被脱敏为 `null`。一次备份是一份规范且确定性的 JSON 载荷，加上按域与按表的记录数与 sha256 摘要组成的清单；载荷摘要是完整性锚点，若载荷不再匹配，恢复会被拒绝。

## 目录

- [使用此包](#use-this-package)
- [模型体验](#model-experience)
- [已知限制与后续工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用此包

在组合中挂载此行即可暴露 `ctx.faberloomBackup`。该服务是调用插件 fiber 上的副作用，释放该 fiber 即移除。

-----

<a id="model-experience"></a>
## 模型体验

### 服务注册

#### 模型看到的内容

没有。`ctx.faberloomBackup` 是主机服务：不注册工具、不注入提示文本，也不写入会话事件。

#### Token 影响

每次请求直接消耗为零。

#### KV 缓存影响

与实时请求无关：该注册从不触碰请求前缀。

### 恢复每日状态

`restoreBackup(ownerId, id)` 总是在写入之前应用每日恢复计划。例程恢复为 `paused`，进行中的执行恢复为 `needs_review` 并清除其等待，活跃教学恢复为 `candidate`，未被撤销的分配规则以恢复时刻作为 `revokedAt` 被挂起；授权仅为盘点而恢复，但计划会将其标记为待评审。连接恢复时不带邮箱密码，因为捕获时已脱敏 `secret`，计划会对更旧的副本重复脱敏：计划报告 `CONNECTION_SECRETS_REQUIRE_REENTRY`，由 owner 重新输入。结果携带含字段变更、独立计数与 `COPIES_NOT_REPLICATED` 的计划：恢复绝不创建或再复制另一份副本。`dryRun` 报告同一计划而不写入，便于运维先行检查。

## 已知限制与后续工作

<a id="known-limitations-and-deferred-work"></a>

- **按域而非按信号。** 快照读取进程中已打开的各声明域的全部记录。静态加密与异地保留由平台备份（gpg 与 rclone）负责，而不是本服务；存放在 harness 卷上的快照，其持久性仅等同于该卷。
- **副本不含凭据。** 邮箱密码在捕获时脱敏，并在恢复时再次脱敏，因此恢复后的连接在 owner 重新输入密码之前报告 `hasSecret: false`。
- **尚无界面或定时入口。** `ctx.faberloomBackup` 是主机服务：`createBackup`、`listBackups`、`verifyBackup` 与 `restoreBackup` 由主机消费者调用。接上 Conexiones 界面与周期运行属于后续切片。
- **恢复为 upsert。** 恢复通过 `put` 写回记录；它不会对已对外部系统产生的效果做核对，也不会为目标域做版本管理。

未发布 invariant companion，因为该服务不暴露其单元测试尚未断言的独立观测。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者背景 — 点击展开</summary>

无。

</details>
