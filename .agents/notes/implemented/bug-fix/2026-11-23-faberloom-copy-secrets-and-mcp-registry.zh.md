# Agent Note：产品副本不携带邮箱密码并收录 MCP 注册表

Status: implemented

[English](2026-11-23-faberloom-copy-secrets-and-mcp-registry.md) | 中文

## 问题

同一个 payload 里有两个已核实的缺陷。`FABERLOOM_BACKUP_DOMAINS` 声明了 `faberloom_mcp: ['tokens']`，而这个域并不存在；注册表写入的是 `faberloom_mcp_registry.servers`，因此已保存的 MCP 服务器从未被收录，恢复时会静默丢失。另外 `faberloom_connections.connections` 把 `ConnectionRecord.secret` 存为明文字符串，而快照 payload 是被存储、复制与再复制的规范 JSON：邮箱密码随每份副本旅行，并会在恢复时回来。

## 决定

### 声明指向实际存在的域

备份列表声明 `faberloom_mcp_registry: ['servers']`。服务器行（传输、凭据引用、启用标志、时间戳）像其他产品行一样被收录与恢复，恢复后的服务器保持禁用，直到其 owner 启用它。

### 一个模块声明哪些字段绝不进入副本

`backup/src/redaction.ts` 拥有密文字段表（`faberloom_connections.connections: ['secret']`）。`createBackup` 对每条被收录记录执行 `redactRecord`，因此存储的 payload 携带 `secret: null`，而行内其余部分（邮箱、主机、端口、用户名）仍然记录曾经存在什么。规范 JSON 的键与顺序不变，只替换值。

### 恢复对更旧的副本重复脱敏

`planDailyRestore` 在规划其他任何事之前，对克隆后的 payload 执行 `redactPayload`。本次变更之前产生的副本，或由其他路径产生的副本，都无法重新引入密码。每个被脱敏的字段成为一条计划变更，理由为 `CONNECTION_SECRETS_REQUIRE_REENTRY`，`connectionsRestored` 统计恢复写入的连接行。计划把状态标记为降级，并在评审列表中携带该理由，因此 owner 知道必须重新输入凭据。

### 同一片变更收录日常状态的其余部分

payload 现在也携带 `faberloom_assignment.rules`、`faberloom_memory.corrections` 与 `candidates`，以及面板的 `keys`、`drafts`、`iteration_drafts` 与 `references`。效应 outbox 与其预留留在外面：恢复已排队的效应可能发出一次已经发生过的发送。

## 备选方案

**在 payload 内加密密码。** 本切片否决：它需要一把自身必须被存储、轮换并随副本恢复的密钥，而试运行没有这样的密钥托管。半加密的 payload 比省略更糟。

**存凭据引用而不是值。** 否决：凭据接缝位于捕获副本的那个部署里，若在别处恢复，它会指向一个不存在的引用，并在稍后的发送时刻而不是现在失败。

**保留值并依赖目的地的访问控制。** 否决：快照按设计会被复制与再复制，而报告的缺陷正是密码离开了产品自己的存储。

**提升备份格式版本并迁移旧 payload。** 否决：形状没有变化，重写只会多出一个没有读者收益的代际。旧副本在恢复边界被净化，而恢复才是真正重要的边界。

## 后果

恢复后的连接报告 `hasSecret: false`，在 owner 重新输入密码之前无法认证；面板显示该行的邮箱、主机与用户名，因此重新输入只涉及一个字段。同一状态的两次捕获产生相同的 manifest 摘要，因为脱敏是确定性的，且 manifest 的 payload 不携带捕获时刻。恢复结果写明理由与计数，运维不会在第一次发送时才发现缺失的密码。不需要迁移或版本提升。

## 测试

`corepack pnpm run typecheck` 两个编译面均通过。`vitest run packages/faberloom/backup` 在 4 个文件中通过 18 项测试，包括新增的 `backup-secrets.spec.ts`：payload 不含密码；行保留端口与标签；两次捕获共享同一摘要；恢复后的连接报告 `hasSecret: false`；带密码的旧 payload 被脱敏并带上评审理由与变更条目；已保存的 MCP 服务器被收录并以禁用状态恢复。`vitest run packages/faberloom/connections` 通过 57 项测试。组合 e2e 通过 3 个用例。`oxlint` 在触及的文件上无发现。
