---
description: "原生产品工作台（ctx.faberloomBoard）：带版本化修订、需证据的提交、绑定精确版本的批准、重新校验与需授权效应的工单。"
kind: "package-reference"
---

# @deepseek-ai/dsh-faberloom-board

[English](README.md) | 中文

## 概述

此包承载工作台：带版本化修订的准备结果与例外，批准绑定到精确版本，变更后需重新校验，效应需要显式授权。它还按条目运行一次迭代尝试——锁、工作草稿，以及只给出建议的轮次计数器——并承载 E15 的外部效应机制：按租户的效果预留、带校验消费者的发件箱、回退窗口、对账，以及为崩溃的接受所遗留预留而设的恢复清扫。它注册 `ctx.faberloomBoard` 主机服务；模型工具位于 `dsh-tool-faberloom`。

## 目录

- [使用此包](#use-this-package)
- [模型体验](#model-experience)
- [已知限制与后续工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用此包

在组合中挂载此行即可暴露 `ctx.faberloomBoard`。该服务是调用插件 fiber 上的副作用，释放该 fiber 即移除。

### 读取与隔离

`get(actor, id)` 与 `list(actor, filter)` 都要求 `BoardActor`，不存在无过滤的列举。只有所有者能读取，且当条目带有 `companyId` 时，actor 必须携带相同的公司；没有公司的 actor 只能读取没有公司的条目。`companyId: null` 表示单租户部署，而不是通配符。位于某个空间的条目也可由该空间服务允许读取它的人读取——所有者、成员、管理员或 `view` 授权（W-23）——且始终在同一租户内；没有空间的条目仅限所有者，写入始终仅限所有者。MCP 令牌携带公司，view 传递部署解析出的 actor，因此浏览器、API 与外部智能体共用同一条读写规则。

### 远程工作台（`off`、`shadow`、`on`）

工作台可以对接中央 Mesa API（`gateway/board-api.mjs`）。路由是配置项，默认 `off`：所有读写留在本地存储，没有任何请求离开进程。部署把 `remote.mode` 设为 `shadow` 或 `on`，并提供 `remote.baseUrl` 与 `remote.token`；对应的环境变量是 `FABERLOOM_BOARD_REMOTE`、`FABERLOOM_BOARD_REMOTE_URL` 与 `FABERLOOM_BOARD_REMOTE_TOKEN`。显式的 `remote` 对象优先于环境变量；三种取值之外的模式以 `REMOTE_CONFIG_INVALID` 拒绝。

传输是能力而非配置值：组合通过 `useRemote(factory)` 挂载适配器，工厂收到 `{ baseUrl, token }`。`remote.ts` 提供 `/board` 的 HTTP 客户端（`BoardRemote`），适配器可以调用它；本包不附带适配器，因为 §6 的写命令尚未出现在该 API 上。

`shadow` 对 `list` 与 `get` 同时读取 SQLite 与远端，按条目比较 `id`、`state`、`rowVersion` 与 `artifactHash`，并返回 SQLite 的答案。每处差异都通过 `ctx.logger.warn` 记录，并以逐字段的本地值与远端值投递给每个 `onRemoteDivergence` 监听器；只在一侧存在的行通过 `id` 报告存在性差异。影子模式绝不写远端；远端请求失败只记警告，因此迁移不会拖垮面板；未挂载适配器则以 `REMOTE_UNAVAILABLE` 拒绝，部署不会误以为自己正在比较两个存储。

`on` 让 `list` 与 `get` 读取远端，并把 `setSeverity`、`saveEdits`、`approve`、`discard`、`assignWorkspace` 与 `iterate` 委托给远端。远端失败变成 `REMOTE_UNAVAILABLE`；`on` 绝不从本地存储作答。适配器以稳定的 `faberloom:` 代码（`STALE_ROW`、`NO_ACCESS` 等）表达的拒绝会原样传播，因此远端拒绝读起来与本地拒绝一致。`on` 不会把写入镜像到 SQLite：开关打开时，远端是唯一存储。

| 变量 | 取值 | 含义 |
|---|---|---|
| `FABERLOOM_BOARD_REMOTE` | `off`（默认）、`shadow`、`on` | 路由模式 |
| `FABERLOOM_BOARD_REMOTE_URL` | URL | 中央 API 的基础 URL，不含 `/board` |
| `FABERLOOM_BOARD_REMOTE_TOKEN` | 令牌 | 适配器发送的 Bearer 凭证；从不记录到日志 |
| `FABERLOOM_BOARD_REMOTE_TOKEN_FILE` | 路径 | 网关写入新令牌的文件；每次请求重新读取，因此超出令牌寿命的会话仍可用 |

### WorkLoom 命令

`submit(writer, request)` 要求 `runId`、`idempotencyKey` 与 `businessKey`；重复的幂等键返回现有条目。条目携带持久化的 `state`（`PENDIENTE_CRITERIO`、`APROBADO`、`DESCARTADO`、`DESCONOCIDO` 等）、派生的 `column`、带来源与置信度的 `severity`、`rowVersion`、`artifactHash`、`events[]` 与 `pendingCandidate`。

`create` 与 `submit` 以 `CROSS_TENANT_REFERENCE` 拒绝属于其他租户的被引用对象。`spaceId` 通过已挂载的 `faberloomSpaces` 服务解析，由它持有空间租户；`runId`、`executionId` 与 `accountRef` 是不透明引用，因此第一个存储它的条目会记录可复用它的租户（`references` 表）。无法校验的引用一律拒绝，不予存储。

`runId` 与 `businessKey` 在写入条目记录之前先认领到 `keys` 表；记录写入失败时释放认领，因此崩溃只会留下没有条目的键，而不会留下两个同键的活跃条目。业务键由服务端决定（§2.1）：`businessKeyOf({ companyId, spaceId, accountRef, sourceRef, artifactType })` 对五个字段求哈希，空值使用保留值，因此生产者命名 `sourceRef`，从不命名键。仍发送 `businessKey` 的生产者会把它当作来源引用，而不是身份。唯一性按租户计算：同一公司内另一个所有者的活跃条目持有该键时返回 `DUPLICATE`。

对话提示不是条目。条目是运行准备的结果，或带 PF/OC/SAP、账户与证据的具体缺数据任务；`artifactType` 区分 `proforma` 与 `tarea`。未声明类型的提交是一条 `tarea`：它不承载计价承诺，而无类型的记录没有确定性类别来放行其内容。`submit` 接受 `accountRef`、`valueAmount`、`valueCurrency`、`dueAt`、`severity` 与 `severityConfidence`，让工作台一次写入就能显示金额、期限与分类。

数据类别由服务端决定：`submit` 用 `classifyDataClass` 从产物类型与账户推导，调用方即使声明 `dataClass` 也无法降低自己条目的敏感度（D-05、D-07）。非 USD 金额需要生产者使用的汇率：`valueFxRate`、`valueFxSource` 与 `valueFxDate` 必填，`valueUsd` 是按该汇率四舍五入到两位的换算值（D-03），缺任何一项都以 `FX_RATE_REQUIRED`、`FX_SOURCE_REQUIRED` 或 `FX_DATE_REQUIRED` 拒绝条目，而不是编造汇率。运行未报告严重度时，先采用人类为该产物类型与账户教过的严重度，再走确定性规则，只有部署挂载 `faberloomBoardClassifier` 端口时才走分类器；端口超时则条目保持未分类且仍然进入（W-37）。临时分类的条目向分类器发送空摘要（D-05）。分类结果按租户、空间、账户、产物类型、字段、内容哈希、规则版本、策略版本、模型版本与置信度下限缓存（§5.1、W-51）。`setSeverity(..., 'HUMAN')` 会记录这堂课，因此同类型同账户的下一个条目从这次纠正开始；分类器失败、回答无效或置信度低于下限时，条目保留一条可见的 `doubts`，人类纠正会清除它。`sweepClassifications()` 分类待处理行，并把每堂课重新应用到已由规则或模型分类的开放条目；`reclassifyIntervalMs` 按节奏运行该扫描（零表示空闲），`reclassifyBatchSize` 限制单次扫描。`assignAgent` 指定条目负责的目录智能体。`ceoSignatureRequired` 默认为 true；不需要签名的部署将其设为 false。`ceoSignatureExemptActionTypes` 在保持门禁开启的同时豁免指定动作类型（A-35）：试点豁免 `mail.send`，`inventory.reserve` 与 `shipment.create` 仍然受保护。每次接受都在 `effect.accepted` 事件中写入 `signature: SIGNED | EXEMPT | UNENFORCED`，因此豁免可按条目审计，而不是静默跳过；接受操作只记录批准人而不再索取签名。

`list` 返回规范队列顺序：优先级等级降序，未分类或无空间的条目排在所有 `CRITICAL` 之前，其后依次是到期日、USD 金额、创建时刻与 id。严重程度与数据分类来自 `classify.ts`：先跑确定性规则，规则无法判定的产物保持未分类，而不是猜测。临时分类的条目不开放任何字段，因此在分类前既不建立索引，也不发送给供应商。

命令通过一次 `KvTable.update` 变换修改，因此状态变更与审计事件在同一条记录中提交：

- `setSeverity(writer, id, severity, source, confidence, expectedRowVersion?)`
- `reviewPending(writer, { limit? })`
- `saveEdits(writer, id, { expectedRowVersion, baseVersion, changes })`
- `approve(writer, id, { expectedRowVersion, expectedArtifactVersion, expectedArtifactHash, confirmations? })`
- `approveWithEdits(writer, id, approval + edits)`
- `discard(writer, id, { expectedRowVersion, reason, note? })`
- `resolveCandidate(writer, id, candidateId, candidateHash, 'adopt' | 'keep')`
- `assignWorkspace(writer, id, workspaceId, { expectedRowVersion? })`
- `setReminder(writer, id, at | null, expectedVersion)`
- `assignWorkspaceBatch(writer, rows)`
- `reviewTogether(writer, ids)`、`decideReviewRow(writer, id, input)`
- `createFromEntry(writer, input)`
- `archiveItem(writer, id, reason?)`、`restoreItem(writer, id)`、`listArchived(actor, filter?)`
- `suspendForIncident(writer, id, incidentKey, reason)`、`releaseIncident(writer, id)`
- `events(actor, id)`

`approve` 要求已确认严重性，并拒绝待处理候选、过期条目或与当前不一致的版本/哈希。它写入绑定到所批准版本与哈希的 `approvalEvidence`；已存储行的证据缺失或不再匹配时，读取结果为 `PENDIENTE_CRITERIO`，并带有 `staleReason: APPROVAL_UNVERIFIED`，因此复制、恢复或手工编辑的批准需要新的人工决定。字段出现之前批准的行没有证据，升级后需要重新校验一次。试点中批准绝不发送外部效果。`saveEdits` 与 `discard` 拒绝处于 `ITERANDO` 或已关闭的条目，`discard` 还拒绝 `DESCONOCIDO`；面板隐藏这些控件，而由服务对 MCP 与智能体调用者强制实施。旧的 `review`、`submitRevision`、`reopen`、`requestData`、`fail` 与 `complete` 仍作为现有面板的别名保留；`review` 批准时必须提供产物哈希，因此调用者批准的正是它看到的内容，`fail(writer, id, 'DESCONOCIDO')` 记录未确认的效应。

`assignWorkspace(writer, id, workspaceId)` 为目标空间重新计算条目的业务键（键绑定空间，§2.1），要求目标空间位于 actor 的租户内（`NO_ACCESS`）且服务于条目的账户（`ACCOUNT_MISMATCH`），并返回 `BoardAssignment`：活跃条目，以及冲突转移给它的草稿。与另一个同键活跃条目冲突时，可替代的对等条目被关闭；对 `ITERANDO`、`EJECUCION_PENDIENTE` 或 `DESCONOCIDO` 的对等条目则把产物作为候选转移过去，并打开该条目（W-87、W-88）。被关闭条目的草稿 —— 它链接的迭代草稿与它的行内编辑草稿 —— 转移到活跃条目，并标记写入时所依据的版本与指向其来源条目的 `transferredFrom`，因此面板可以把它们作为“在更早版本上完成的工作”提供出来（W-98）。`transferredDrafts(actor, id)` 列出它们；来源键无法归属到该条目的行、或目标键已被占用的行，保持原位而不是猜测。`recoverTransferredDraft` 把其中列出的一个草稿变为活跃尝试的草稿，因此接收条目可以继续该工作，而不只是比较它（W-98）。

`submitProposal(writer, proposal)` 接收七个业务字段 —— `archivo`、`versionBase`、`cambio`、`motivo`、`evidencia`、`claveCliente` 与 `title` —— 并以 `PROPOSAL_AUTHORITY_FIELD` 或 `PROPOSAL_FIELD_UNKNOWN` 拒绝其它所有键，包括 `ownerId`、`companyId`、`spaceId`、`state` 与任何批准字段。命名空间由租户、owner、空间与客户端键组成，并以可读形式出现在 `sourceRef`；空间槽位属于身份的一部分，但本增量中保持 `null`，因为七个字段不携带空间，后续批次会从已验证引用派生它。条目 id 由该命名空间派生，因此两个进程收到同一提案时写入同一行，`idem`/`bkey` 声明是持久的。完全相同的重试返回 `{ recibida: true, id }`；同一键上的不同内容，或已持有该业务键的活跃条目，返回 `PROPOSAL_CONFLICT` 且不触碰第一行。条目以 `PENDIENTE_CRITERIO` 进入，不携带效应，其产物类型在 `classify.ts` 中有自己的 LOW 严重性与 N2 允许字段规则。

### 原始范围之外（W3.6）

W3.6 打开的七块画布中有四块背后有服务端，每一块都保留自己的权限：提醒是一个人自己的时刻，空间确认是逐行的决定，共同复核一次只决定一个条目，入口只创建一次。

`setReminder(writer, id, at | null, expectedVersion)` 把提醒存进 `reminderAt`，与 `dueAt` 分开，并且不改动其它任何东西：不改期限、严重度、状态、空间、批准或效应。它要求调用方读到的行版本（`STALE_ROW`），以 `REMINDER_BLOCKED` 拒绝已挂起或已归档的条目，以 `REMINDER_INVALID` 拒绝不是时刻的值，`null` 则移除提醒。一条 `set_reminder` 事件记录先前的值、新的值与操作者。只有当存储的时刻指向服务端提交的版本时，条目才把 `reminderConfirmed` 报为 true，因此客户端在答复之前画出的值读作未确认。

`assignWorkspaceBatch(writer, rows)` 为一个空间分配多个条目，并为每个请求行返回一个 `WorkspaceBatchRow` —— `applied`、`conflict`、`blocked`、`stale` 或 `denied` —— 每个都带有类型化原因（`SPACE_SIGNAL_CONFLICT`、`ITEM_SUSPENDED`、`ITEM_CLOSED`、`ROW_STALE`、`ROW_REFUSED`、`ROW_NOT_VISIBLE`）。每行比较自己的 `expectedVersion`，因此被另一个手势移动的行是 `stale` 而不会被覆盖；客户端信号与目标空间矛盾的行是 `conflict`，两个信号都被写出且不应用，其余行继续；actor 无权写入的行是 `denied`，只出现在 `rows` 中，因为 `WorkspaceBatchResult` 只统计 applied、conflicted、blocked 与 stale，没有 denied 计数。应用一行通过 `assignWorkspace` 写入它的 `spaceId`，不创建规则、来源或未来分配。

`reviewTogether(writer, ids)` 返回 `ReviewTogetherRow`，每行有自己的状态 —— `blocked`、`warning`、`pending-verification` 或 `ready` —— 以及警告行必须确认的疑点、它自己的允许/跳过决定，和批准必须写明的行版本、产物版本与哈希。`decideReviewRow(writer, id, { decision, confirmWarning?, reason? })` 只决定一行：批准复用 `approve` 并带上那些版本，被阻塞的行以 `REVIEW_ROW_BLOCKED` 拒绝，警告在 `confirmWarning` 为 true 之前以 `REVIEW_WARNING_UNCONFIRMED` 拒绝，跳过写入 `review_results` 且不触碰条目。模型不携带任何整体决定：`approveBulk` 仍是 `bulkApprovalEnabled` 背后的独立 §6.4 路径，不能从共同复核到达。

`createFromEntry(writer, input)` 从邮件线索、通知或手写标题创建一个订单或一个空间。手势身份来自来源实际携带的内容 —— 显式 `gestureId`，其次是来源引用，再次是标题 —— 并在条目或空间存在之前写入 `entry_gestures`，因此重复提交返回第一个结果且 `created: false`，而已存储但写入未完成的手势以 `ENTRY_IN_PROGRESS` 拒绝。没有引用的来源记录 `origin.ref: null`，`sourceRef` 保持为空，而不是编造一个。从邮件创建的空间只带标题与 `inheritContext: false`，没有成员、没有来源、没有智能体权限、没有文件，因为读取一封邮件并不决定这些。

### 校验（E12）

校验是一个端口：board 声明某种产物类型需要哪些控件并负责调用，实现位于包外（ADR-003）。

`registerCheck(artifactType, checkId, fn, { class, source })` 返回自己的释放器，因此适配器从 `ctx.effect` 挂载它，与 handlers 包挂载处理器的方式一致。`DECLARED_CHECKS` 持有控件 id 与 D-8 签署的类别；注册一个 board 未声明的 id 会以 `CHECK_UNKNOWN` 被拒，类别不一致会以 `CHECK_CLASS_MISMATCH` 被拒，因此拼写错误在加载时就失败，而不是悄悄永不执行。登记表默认为空：未声明任何控件的产物类型照旧可批准；一旦声明，只要有已声明的控件没有适配器，批准就以 `CHECK_UNAVAILABLE` 被拒。

`fn` 收到 `{ item, artifact, source }` —— 投影后的条目、待审的修订（`type`、`version`、`content`），以及注册时携带的来源端口 —— 返回 `{ status: 'ok' | 'warning' | 'fail', source, sourceVersion, checkedAt, fields }`，另可带稳定的 `reason`。抛出的校验（来源超时、适配器损坏、注册没有端口）一律报为 `SOURCE_UNAVAILABLE` 的 `fail`：来源不可用是一枚失败的控件，绝不是被跳过的控件。

`registerProformaChecks(board, source)` 注册 D-8 的六枚 proforma 控件并返回其释放器。适配器实现 `BoardCheckSource`；board 从不自行推导商务数值。无法回答的来源抛错，回答“没有记录”的来源返回 `value: null`。

| 控件 | 类别 | 读取内容 |
|---|---|---|
| `proforma.price` | bloqueante | 每条计费行的加价（计费单价减 `unit_price_mwt`）以分精度等于订单的 `unit_price_client - unit_price_mwt`；当订单给出两侧时，计费总额还等于 `total_client`（D-01）；缺少行、价格侧或引用即失败 |
| `proforma.sku` | bloqueante | 目录认识每一条计费 SKU |
| `proforma.quantity` | bloqueante | 计费数量等于 `orderRef` 所指采购订单，其行按 SKU 与尺码求和；只有一侧携带的 SKU 即失败 |
| `proforma.total` | bloqueante | 行合计等于计费总额（只读产物） |
| `proforma.stock` | confirmacion | 可用库存覆盖每条计费数量（D-02）；缺少库存数据需要确认 |
| `proforma.separation` | confirmacion | 草稿的 `separation` 模式与账户规则一致 |

`runChecks(actor, id)` 在当前修订上执行已声明的控件且不持久化任何结果，供面板的校验区读取。`approve` 与 `approveWithEdits` 在状态转换之前立即再跑同一条路径，不做缓存（W-49、W-50）；`approveWithEdits` 评估编辑后的内容，因为那才是被批准的版本。阻塞控件失败时以 `BLOCKING_CHECK` 拒绝批准；调用者未在 `confirmations` 中列出的、失败的需要确认控件以 `CHECK_CONFIRMATION_REQUIRED` 拒绝；批准事件记录每枚控件及其来源、版本、读取时刻，以及人工给出的确认。

### 字段来源（W-36）

每个修订携带自己的可编辑 `content`（proforma 为 `orderRef`、`lines`、`total`、`separation`），条目投影出 `fieldOrigins`：每个可编辑字段一条记录 —— 顶层键，加上对象值与数组元素的键，例如 `lines[0].unitPrice` —— 带运行声明的 `source`、`ref` 与读取时刻，或带 `{ source: null }` 表示该字段没有来源。`submit` 与 `submitRevision` 接受 `content` 与 `fieldOrigins`；`saveEdits` 与 `approveWithEdits` 重写内容，并丢弃被改动键之下的所有字段的来源，因为新值已不再来自原来的来源。

### 迭代（E14）

`iterate(writer, id, { baseVersion, actorSession })` 在调用者看到的版本上开启一次尝试。它要求 `PENDIENTE_CRITERIO` 与一个空间（`NO_SPACE`），生成新的 `iterationId`，递增 `iterationLockGeneration`，记录 `iterationBaseVersion`，按已解析的策略写入锁的到期时刻，并且不改变产物版本（W-31、W-11）。同一用户的两个标签页是两次不同的尝试：锁的主体是尝试而不是用户，`actorSession` 记录开启它的标签页。

`iterateWithEdits(writer, id, { expectedRowVersion, baseVersion, changes, actorSession })` 在同一次 `update` 中把编辑保存为下一个版本并在其上开启尝试，因此行、基础版本或状态冲突时不会创建版本、不会发生状态转换，调用者的编辑留在条目之外（W-69）。

锁保存在条目上：`iterationId`、`iterationLockGeneration`、`iterationBaseVersion`、`iterationLockUntil`、`iterationLockBy` 与 `iterationDraftKey`。`renewIteration(writer, id, { iterationId, generation, actorSession })` 延长到期时刻，并拒绝过期尝试。`iterationStatus(actor, id)` 报告阶段、锁、轮次与条目提供的草稿：已链接的那份，或条目不再链接的失效尝试所留下的保留草稿，并给出其尝试 id、基础版本、`archived`、`superseded` 与 `retained` 标记，以及说明属于哪一种的 `draftLinked`。已记录的到期时刻已过的 `ITERANDO` 记录报告 `expired`，并按 `PENDIENTE_CRITERIO` 读取，因此到期等价于“保存并退出”，且读取不会写入条目（W-44）。没有记录到期时刻的记录视为有效，因此本版本之前写入的行仍然拒绝编辑。

每次迭代写入都在 `actorSession` 中携带调用者的标签页会话，尝试的 `iterationLockBy` 是写入判定的一部分：读到有效 id 与代次的第二个标签页会在任何存储、写入或审计之前以 `LOCK_HELD` 被拒（§9.7.1）。`LOCK_LOST` 与 `ITERATION_STALE` 保持原有顺序与含义，因此过期的尝试 id 仍报告为过期，而不是报告为锁被他人持有。没有记录持有者的记录不匹配任何会话；它只能通过在其上开启新尝试才可写（W-44）。

`saveIterationDraft(writer, id, { iterationId, generation, actorSession, baseVersion, summary?, evidence?, content? })` 把尝试的工作以 `<itemId>:<iterationId>` 存入 `iteration_drafts` 表，与同一尝试先前的草稿合并，并从条目链接它。尝试已不再有效——已暂停、已到期、已取消或被另一个标签页替换——时，写入会作为该失效尝试的草稿保存，而条目完全不被写入（W-57）。来自另一个标签页会话的写入以 `LOCK_HELD` 被拒且不存储任何内容。

每次迭代写入都同时校验状态、`iterationId`、代次、标签页会话与基础版本，并以 `LOCK_LOST`、`ITERATION_STALE` 或 `LOCK_HELD` 无副作用地拒绝（W-43、W-57）。产物已越过其基础版本的尝试已过期，绝不会覆盖更新的内容。

`routeInstruction(actor, id, text)` 是 §9.7 的确定性字段路由器：`@campo = valor`、`campo: valor` 或 `cambiar campo a valor`，作用于条目声明的字段——其摘要、最后一次修订的内容键，以及记录的来源字段——并识别西班牙语界面别名。它不写入任何内容；对不属于它的句子返回 `null`，调用者据此把句子交给智能体，而不是猜测。`attachIterationChat(writer, id, sessionId)` 把活动尝试记录在面板打开的聊天会话名下，`applyIterationInstruction(sessionId, text)` 则把该聊天里的句子路由进尝试的草稿：它通过 `saveIterationDraft` 写入 `summary` 与内容字段，复用附件的持有者会话，并返回改动的字段以及尝试是否仍然有效。宿主自己回答该指令，因此被识别的指令永远不会到达提供方。

`approveBulk(writer, { items })` 实现 §6.4：每个条目都在服务端重新校验（状态、行、产物哈希与控制项，使用评审者为该条目给出的确认），回答列出批准的条目与被拒条目及各自的代码。资格为同一租户、空间、负责人、动作类型与产物类型；严重度 LOW；无金额；无效果动作。D-11 让批量留在试点之外，因此 `bulkApprovalEnabled` 默认为 false：看板返回 `BULK_DISABLED`，MCP 表面不会公布该工具。启用它的部署获得完整行为（W-14、W-15）。

`classifyUnclassified(actor, { limit? })` 是为规则存在之前写入的行准备的回填：先询问已挂载的分类器（类不允许字段时发送空摘要），失败时回落到确定性规则，因此没有供应商的部署也能分类。它返回已分类、失败与剩余的数量；重复调用可排空队列。新提交仍保持规则优先。

`shadowReport(actor, { from?, to? })` 汇总 `faberloomBoardShadow` 端口相对人类确认严重度的评估：一致、不一致、低于置信度下限的弃权、无效回答、超时，以及被影子评为更低的 CRITICAL。评估存入 `severity_shadow`，从不改变条目，也不对 N2+ 条目运行（W-63、D-14）。

`rekeyAll(actor, { dryRun? })` 重新计算租户各行的规范键。只有命名真实来源的行——`sourceRef` 或其生产者键——会被迁移；没有来源的行报告为 skipped，而不是被其证据折叠。冲突按 §2.3 解决。`restoreRekeyCollisions` 把被冲突关闭的条目恢复为 `PENDIENTE_CRITERIO`，`rollbackRekey` 释放并非真实身份的规范键；两者都带审计，仅用于修复迁移。`rekeyPlan(actor)` 先运行且不写入：只从 `documentRef` 或单一且不同的证据标记提出来源引用，其余行报告为需要人处理（A-48）。

`slaOf(item, now?)` 按严重度应用已签署的决策窗口——CRITICAL 四小时、HIGH 一天、MEDIUM 三天、LOW 一周——并报告 `OK`、`DUE_SOON`（窗口最后五分之一）或 `OVERDUE`。没有严重度的条目没有截止时间（A-44）。

读取允许所有者、条目所在 Space 的成员，以及控制台角色 `admin`、`superadmin` 和 `ceo`——安装中的任何操作者。这些跨租户角色也写入任何条目；其他角色仍然需要所有权（A-58）。

`pauseIteration(writer, id, { iterationId, generation, actorSession, reason })` 覆盖保存并退出、带到 SpaceLoom、未解决返回与 `lock-vencido`：释放锁、使尝试 id 失效、把条目返回 `PENDIENTE_CRITERIO`、保留与其基础版本绑定的草稿，并保持任何待处理候选不变（W-67、W-97）。`cancelIteration` 删除草稿且不改变版本，除非通过它在有候选时接受的 adopt 选择（W-41）；调用者省略该选择时以 `CANDIDATE_PENDING` 拒绝。二者都要求持有者的会话，因此来自另一个标签页的暂停或取消会被拒绝；任一出口之后，任何会话都可以开启新尝试。

`resumeIteration(writer, id, { baseVersion, actorSession })` 在条目提供的草稿上开启新尝试，并把该会话记录为持有者：它链接的草稿，或条目从未链接的、由失效尝试留下的草稿，因此迟到的回答仍然可达，而不是被搁置（W-57）。草稿是针对更旧版本写入的时，它把草稿标记为已过期，返回 `status: 'outdated'` 与差异字段，且不覆盖任何内容（W-68）。被新尝试替换的草稿（`superseded`）与超出保留窗口的草稿不会被提供。开启尝试只写入状态与锁；草稿通过 `applyIteration` 才会到达产物。

`recoverTransferredDraft(writer, id, { draftKey, actorSession })` 把 `transferredDrafts` 列出的一个草稿变为活跃尝试的草稿（§2.3、W-98）。它拒绝未转移到本条目的键（`NO_DRAFT`）以及超出保留窗口的键（`DRAFT_EXPIRED`）。草稿的基础版本仍是当前版本时，它把该行移到新尝试的键下、清除 `transferredFrom` 使提示不再提供它、记录带有来源条目的 `iteration.recovered`，并开启尝试；基础版本不再是当前版本时，它把草稿标记为已过期、返回差异字段，且不写入条目。恢复从不应用工作：版本只能通过带作用域的 `applyIteration` 前进。

`applyIteration(writer, id, { iterationId, generation, actorSession, baseVersion, scope, summary?, evidence?, candidate? })` 依据草稿与调用者的覆盖写入下一个版本与哈希，把 `scope` 记录在审计事件中供学习侧使用，释放锁、删除草稿，并把条目返回 `PENDIENTE_CRITERIO`。待处理候选仍是条目的候选（W-40），必须在同一次调用中指定：`adopt` 使其成为生效版本，而且这是唯一的版本递增；`keep` 将其丢弃。只有当前尝试可以应用，且只能来自其持有者的会话（W-57）。

`iterationRoundCount` 保存在条目上。达到 `iterationRoundLimit` 后 `iterationStatus().suggestRewrite` 变为 true；没有任何操作被阻塞，因为 D-10 只是建议重写或丢弃。`iterationContext(actor, id)` 是聊天通过 MCP 工具读取的固定上下文：条目、账户、空间、尝试 id、代数、持有会话、基础版本、轮数、摘要、草稿与证据。临时分类或 N3/N4 条目返回空摘要、空草稿与空证据，聊天无法读取类别禁止的内容（W-48、W-99）。

| 配置字段 | 默认值 | 含义 |
|---|---|---|
| `iterationRenewalSeconds` | 30 | 客户端两次续期间隔的秒数（D-09） |
| `iterationLockSeconds` | 900 | 尝试在无活动情况下存活的秒数（D-09） |
| `iterationDraftRetentionDays` | 30 | 工作草稿保持可恢复的天数（D-09） |
| `iterationRoundLimit` | 5 | 出现建议前已应用的轮次（D-10） |

`iterationPolicy()` 返回解析后的值，因此面板按部署的数值调度，而不自带一份。

### 执行（E15）

`approveWithExecution(writer, id, input)` 批准精确的产物版本并为它接受一次执行：批准、效果预留与发件箱消息在同一条命令中获取，因此不存在已授权却没有发出意图的条目（§10.1）。它要求 `approve` 的全部前置条件，外加 `executionId`、`actionType`、`destination` 与显式 `authorization`；`idempotencyKey` 默认为 `effect:<effectKey>`。`actionType` 必须是部署接受的动作类型（`effectActionTypes`）；挂载了 `faberloomAccess` 服务时，接受会在获取任何内容之前向它索取 W-16 要求的 CEO 签名，并原样传播其拒绝。它返回条目、预留与消息。

`effect_key` 是签署的身份：`sha256(tenant_id + ":" + action_type + ":" + destination + ":" + business_key + ":" + artifact_hash)`。租户即条目的 `companyId`，从不省略，因此没有公司的部署使用保留字面量 `sin-empresa`。邮件目的地是一个地址列表——去空白、转小写、按逗号、分号或空白拆分、去重、排序——因此同样的收件人以另一种顺序或另一种分隔符产生相同的键；其他目的地按外部系统 id 原样保留。任何分量都不得包含 `:`，即公式用来连接分量的分隔符，因此两个元组绝不会共用一个键字符串（`EFFECT_COMPONENT_INVALID`）。导出 `effectKeyOf` 与 `normaliseDestination`，调用者据此算出 board 存储的同一个键。

预留存放在 `effect_reservations`，每租户每个 `effect_key` 一行（ADR-001：与 `keys`、`references` 相同的键认领表），状态为 `RESERVADA`、`DESPACHADA`、`CONCILIADA` 与 `LIBERADA`。同一键的竞争执行在预留在 `RESERVADA` 或 `DESPACHADA` 期间以 `EFFECT_TAKEN` 被拒，`admin_close` 之后亦然。所有者的重试保留同一行、同一 `executionId` 与同一幂等键；已释放或已对账的行释放该键。预留从不跨租户：行键携带租户，其他租户的消费者找不到任何消息。

动作类型有回退窗口时条目落在 `DELEGADO_EN_VENTANA`，没有时落在 `EJECUCION_PENDIENTE`；`reversalDeadline` 是效果可以离开的时刻。窗口内的 `revert(writer, id, { expectedRowVersion?, reason? })` 把条目返回 `PENDIENTE_CRITERIO`、释放预留并取消消息，因此不会发生效果（W-17、W-19）。到期或之后回退以 `WINDOW_EXPIRED` 被拒，没有记录到期时刻的委派条目以 `EFFECT_NO_DEADLINE` 被拒，而 `expireWindow(writer, id)` 是到 `EJECUCION_PENDIENTE` 的那一次转换：回退与到期在条目上串行化，因此恰好一个生效（W-18）。

`effect_outbox` 为每个效果保存一条消息，携带键与执行 id，状态为 `PENDIENTE`、`DESPACHADO`、`CONFIRMADO`、`FALLIDO` 或 `CANCELADO`；`CANCELADO` 的消息不可派发。`dispatchEffect(actor, effectKey)` 是消费者：在一个租户区内要求消息可派发、预留仍为 `RESERVADA` 且属于同一执行、条目仍授权该效果、控件仍然通过；否则不发出任何效果、释放预留并把消息标记为 `CANCELADO`（W-95、W-102）。它在 `reversalDeadline` 之前拒绝发出，并在到期时刻已过时自行提交窗口到期（W-19）。适配器是一个端口：`registerEffectAdapter(actionType, adapter)` 从 `ctx.effect` 挂载它，board 发送 `{ effectKey, executionId, itemId, actionType, destination, idempotencyKey, attempt }`；没有适配器的动作类型以 `EFFECT_NO_ADAPTER` 被拒，而消息保持 `PENDIENTE`。抛错、被中止的信号或配置的派发超时都记为 `DESCONOCIDO`：没有确认，条目绝不会是 `EJECUTADO`（W-22）。同一端口还带有可选的 `probe(dispatch, { signal })`，它询问目的地已发出的效果结果如何，而不会再次发出；其中的抛错、中止或派发超时同样记为 `DESCONOCIDO`。`pendingEffects(actor)` 列出该租户仍可发出的消息。

`reconcile(writer, id, { outcome, ref?, detail? })` 了结一个已派发的效果：`CONFIRMADO` 把条目关闭为 `EJECUTADO`，`FALLIDO` 带该结果移到 `ERROR_RECUPERABLE`，`DESCONOCIDO` 记录这次尝试并保留未知状态（W-21、W-76）。`probeEffect(writer, id, { expectedRowVersion? })` 询问目的地（§9.8），并通过同一条命令了结该回答，返回其后的效果投影：声明了 `probe` 的适配器回答 `CONFIRMADO`、`FALLIDO` 或 `DESCONOCIDO`；没有 `probe` 的适配器让该命令不写入任何内容，因此仍由操作者陈述结果，而投影报告 `adapter.probe: false`。`retry(writer, id)` 保留原始执行 id、预留与幂等键，并把条目返回 `EJECUCION_PENDIENTE`；结果为未知时以 `OUTCOME_UNKNOWN` 被拒，除非适配器声明目的地幂等（W-21、W-84）。结果未知期间 `submitRevision` 与 `discard` 仍被拒绝，新产物成为候选，因此效果保留其追踪链（W-76）。

`adminClose(writer, id, { reason, expectedRowVersion? })` 是对结果未知条目的行政关闭（D-9）：租户的所有者或管理员（`actor.role === 'admin'`）、必填理由，以及保持 `DESPACHADA` 并带 `closedAt`、`closedBy` 与 `closeReason` 的预留，因此对账仍然开放（W-65）。待处理候选变成一个新条目，以 `supersedesItemId` 链接并携带候选哈希（W-86）。之后对已关闭条目的对账写入 `effect.late_confirmation`、更新 `executionOutcome`、通过 `alerts(actor)` 可见地抛出 `LATE_CONFIRMATION` 告警，并且绝不重开条目（W-85）。`effectStatus(actor, id)` 为面板投影该效果：预留、消息、告警、`reversalDeadline`、`executionOutcome`、对账是否仍然开放、动作类型，以及服务该类型的适配器声明——是否已注册、是否声明目的地幂等、是否能向目的地查询。

替换处于 `DELEGADO_EN_VENTANA` 的条目（`submit`、`assignWorkspace`）会取消其已排期的执行：消息变为 `CANCELADO`、预留变为 `LIBERADA`，且不发出任何效果（W-56）。

`recoverOrphanedReservations(actor)` 是恢复清扫。接受操作在提交条目之前先写入预留与其消息，因此两者之间的崩溃会留下没有任何条目记录的 `RESERVADA` 行；`revert`、`reconcile` 与 `pruneEffects` 都需要条目才能触及它，于是该键会一直被占用，同一效果的每一次其他执行都会以 `EFFECT_TAKEN` 被拒。清扫会释放早于 `effectReservationLeaseMs`、且没有任何条目记录其键的行，取消其消息，在 `effect_events` 中保存 `effect.orphaned` 审计事件，并抛出 `ORPHAN_RELEASED` 告警；它返回释放的键以及写入的行。键被条目记录的行无论处于何种状态都不会被清扫，因为失败的执行仍需要其预留来重试（W-84）；年轻于租约的行也会被放过，因为它的接受可能仍在提交。

`complete` 与 `recordEffect` 早于预留，只为从未有过效果的条目保留：`complete` 拒绝其 `effectKey` 没有 `CONCILIADA` 预留的条目（`EFFECT_NOT_CONCILIATED`），`recordEffect` 拒绝携带效果键的条目（`EFFECT_VIA_OUTBOX`），因为该效果属于发件箱及其对账（W-84）。

| 配置字段 | 默认值 | 含义 |
|---|---|---|
| `effectReversalWindowMs` | `{ 'mail.send': 900000 }` | 每个动作类型的回退窗口毫秒数；未列出的类型没有窗口（D-12）。部署把 `FABERLOOM_REVERSAL_WINDOW_MS` 映射到邮件条目上 |
| `effectActionTypes` | `['mail.send', 'inventory.reserve', 'shipment.create']` | 接受或适配器可命名的动作类型；部署扩展该列表而不是另造一种拼写，未列出的类型以 `EFFECT_ACTION_UNKNOWN` 被拒 |
| `effectRetentionDays` | 90 | 已了结的预留与消息在 `pruneEffects` 可删除前保存的天数 |
| `effectDispatchTimeoutMs` | 30000 | 一次派发尝试在结果变为 `DESCONOCIDO` 前可用的毫秒数 |
| `effectReservationLeaseMs` | 300000 | `RESERVADA` 行在被 `recoverOrphanedReservations` 释放前可无条目可达的毫秒数；必须长于一次接受的三次写入 |
| `effectDispatchIntervalMs` | 0 | 两次 outbox 清扫之间的毫秒数。正值启动进程内消费者，其定时器归服务 fiber 所有；零表示只由显式 `dispatchEffect` 派发 |
| `effectDispatchBackoffMs` | 60000 | 被拒消息在消费者重试前等待的毫秒数。没有适配器服务该动作类型时，拒绝还会抛出一条 `DISPATCH_REFUSED` 告警 |
| `classifierTimeoutMs` | 3000 | 分类器端口在被视为超时前可用的毫秒数（W-37） |

`effectPolicy()` 返回解析后的值，包括接受的动作类型，因此客户端读取 board 的列表而不必自己保留一份。`pruneEffects(actor)` 删除超出保留窗口的已了结行——也包括没有条目记录其键的效应的审计事件——从不触碰活跃预留或未了结消息。`sweepEffects()` 是消费者的一轮：对退避允许的每条待发消息做一次尝试，在其所属租户下派发；动作类型没有适配器时抛出一条 `DISPATCH_REFUSED` 告警，并给该行写入 `backoffUntil` 保持待发，使配置错误不会空转。正的 `effectDispatchIntervalMs` 让这一轮由 fiber 持有的定时器运行；`pruneEffects` 仍为手动。

此表面的稳定错误：`EFFECT_IDENTITY_INCOMPLETE`（缺动作类型、执行 id、目的地、业务键或产物哈希）、`EFFECT_COMPONENT_INVALID`（某个分量包含公式分隔符）、`EFFECT_ACTION_UNKNOWN`（部署不接受的动作类型）、`EFFECT_TAKEN`（另一个活跃执行持有该键）、`EFFECT_NOT_CONCILIATED`（对预留未了结的条目调用 `complete`）、`EFFECT_VIA_OUTBOX`（对带有有效果键的条目调用 `recordEffect`）、`NOT_DELEGATED`、`EFFECT_NO_DEADLINE`、`WINDOW_OPEN`、`WINDOW_EXPIRED`、`EFFECT_DISPATCHED`、`NO_EFFECT`、`NOT_RETRYABLE`、`OUTCOME_UNKNOWN`、`OUTCOME_KNOWN`、`REASON_REQUIRED`、`EFFECT_NO_ADAPTER`、`OUTBOX_NOT_PENDING` 与 `NOT_FOUND`。

-----

<a id="model-experience"></a>
## 模型体验

### 服务注册

#### 模型看到的内容

没有。`ctx.faberloomBoard` 是主机服务：不注册工具、不注入提示文本，也不写入会话事件。

#### Token 影响

每次请求直接消耗为零。

#### KV 缓存影响

与实时请求无关：该注册从不触碰请求前缀。

## 已知限制与后续工作

<a id="known-limitations-and-deferred-work"></a>

- **不附带远程适配器** — `remote.ts` 是 `/board` 的 HTTP 客户端；工作台消费 `BoardRemoteAdapter` 端口，由部署实现并通过 `useRemote` 挂载。在挂载之前，`shadow` 与 `on` 以 `REMOTE_UNAVAILABLE` 拒绝；`off` 永不调用它。
- **`on` 继承 API 的租户规则** — 中央 API 把包括 `admin`、`superadmin` 与 `ceo` 在内的所有角色限制在令牌所属租户内，而进程内工作台允许这些角色跨公司（A-58）；远程路径上的跨租户读取需要网关尚未提供的显式 API。
- **影子读取多一次远端往返** — 每次 `list` 与 `get` 都等待远端答案，超时与重试由适配器负责；远端请求失败只记警告，本地答案仍然返回。
- **`on` 不回写本地存储** — 切换前写入的行保留最后的本地值，切回 `off` 时看到的正是它们当时的样子；迁移应回填，而不是期待双写。
- **影子只比较读取** — `shadow` 的写入留在本地，因此两个存储会持续偏离；报告只指出差异，不会自动对账。
- **仅所有者写入、读取按空间授权** — 变更需要工单所有者；读取遵循空间 ACL（所有者、成员、管理员或 `view` 授权），基于成员的写入需要看板不做的访问决定。
- **单写入者唯一性** — `idempotency_key` 与 `business_key` 的认领在单个进程内串行化。若部署有多个产品写入者，需要真正的唯一约束或租约；项目的 ADR-001 记录了该决定与重新评估的触发条件。
- **每个 home 一个看板写入者** — 派生提案 id 与持久 `idem`/`bkey` 声明让重试解析到同一行，写后回读把不同载荷变成 `PROPOSAL_CONFLICT`。同一介质上的两个活跃写入者仍可能在看到对方写入前都作答；部署为每个 home 只挂载一个看板。
- **精简的引用登记** — 本包不持有运行、执行或账户登记，因此不透明引用的租户由第一个存储它的条目确定。从第二次使用起，其他租户会被拒绝；首次使用被信任，而所有者服务缺失的引用一律拒绝。
- **不透明文档** — 文档以引用表示；二进制文档随 blob 存储加入。
- **不随包提供校验适配器** — 本包只提供端口、已声明的控件与 proforma 实现。要批准 proforma 的部署需在自己包内挂载 `registerProformaChecks`，用 MCP 调用填充 `BoardCheckSource`；在此之前每次 proforma 批准都会以 `CHECK_UNAVAILABLE` 被拒，这是有意为之。
- **尚未声明 `informativo` 控件** — D-8 只为 proforma 签署了阻塞与需确认两类控件，因此 `informativo` 类别没有已注册的示例，其分支没有被任何控件覆盖。
- **校验结果不持久化** — 条目不保存校验快照。面板实时重读 `runChecks`，批准事件保留允许该决定的结果；按条目保存校验记录随持久化工作加入。
- **发件箱消费者不在此调度** — `dispatchEffect` 与 `pendingEffects` 只是表面；部署用自己的定时器或工作进程驱动它们，board 不启动任何循环。
- **不随包提供效果适配器** — 本包只提供端口。要发出邮件、库存或运输效果的部署需为每个动作类型挂载一个适配器；在此之前，该类型的派发以 `EFFECT_NO_ADAPTER` 被拒且消息保持 `PENDIENTE`，这是有意为之。
- **预留认领是单写入者** — 认领、条目提交与消息写入在每租户一个进程内区段中运行，与键认领相同；第二个产品写入者需要在 `(tenant, effect_key) WHERE status IN (RESERVADA, DESPACHADA)` 上真正的唯一约束，也就是 ADR-001 的重新评估触发条件。
- **发件箱与目的地之间没有原子性** — 消息在调用适配器之前变为 `DESPACHADO`，因此在认领与结果之间崩溃会留下已派发却未确认的预留；由 `reconcile` 了结它，任何状态都不会声称目的地未确认的效果。
- **签名属于访问包** — 挂载 `faberloomAccess` 时，`approveWithExecution` 向它索取 W-16 要求的签名并原样传播其拒绝；没有该服务的组合不执行签名校验，因为 board 无法判断哪些动作类型受保护。
- **旧的效应路径保留一项豁免** — `complete` 可关闭预留已 `CONCILIADA` 的已批准条目，`recordEffect` 可为从未携带效果键的条目记录效果。两者都拒绝仍有活跃预留的条目，且都不会获取预留；`approveWithExecution` 是唯一获取预留的路径。
- **保留期与恢复清扫不会被自动调度** — `pruneEffects` 与 `recoverOrphanedReservations` 在调用者运行时才运行；没有任务调用它们，因此已了结行与孤立预留会等待运维处理。
- **恢复清扫会扫描租户** — 找出没有条目记录的键需要读取该租户的每个条目，因为存储没有 `effectKey` 的二级索引；清扫是运维节奏，而不是每次派发的检查。
- **每次尝试只读取一次控件** — 消费者在条目的写链之外运行已声明的控件，若条目在此期间移动则以 `STALE_REVALIDATION` 拒绝派发，并让消息保持 `PENDIENTE` 供下一次尝试；它绝不会基于过期结论发出效果。
- **迭代锁的持有者按尝试确定，而非按进程** — 写入判定把调用者的标签页会话与 `iterationLockBy` 比较，而 `KvTable.update` 在单个进程内串行化一个条目。不同进程中作用于同一条目的两个写入者仍需要真正的租约；持有者检查拒绝的是第二个标签页，而不是第二个主机。
- **已应用的范畴只被记录，不被学习** — `applyIteration` 把 `scope` 写入其审计事件后即止。修正记录、学习候选与晋升位于本包之外（T4.5–T4.7）。
- **草稿不会被清扫** — 保留期在读取或恢复草稿时执行；没有任务删除过期行，因此 `iteration_drafts` 会增长，直到后续清扫器接手。
- **过期的尝试是派生出来的，不会被重写** — 直到下一条写条目的命令之前，记录仍保留 `ITERANDO` 与其草稿键，因此直接读取原始行的读者看到的仍是服务已经报告为已暂停的锁。
- **候选仍可在尝试之外被解决** — `resolveCandidate` 不检查迭代锁，因此在尝试期间采纳会移动版本，随后该尝试以 `ITERATION_STALE` 拒绝，而不是覆盖它。
- **服务之外没有迭代表面** — 迭代的 MCP 工具与 Remote 方法不属于本包，因此面板只能通过主机服务调用这些命令。
- **从入口创建还没有面板调用方** — 提醒、空间批量与共同复核通过 `faberloom-view` 的 Remote 到达面板；`createFromEntry` 仍只能通过 `ctx.faberloomBoard` 到达，因为面板的手动条目与邮件条目经由主机已有的行与空间路径创建。
- **入口手势与复核跳过从不清理** — `entry_gestures` 与 `review_results` 随使用增长，没有清扫器删除它们；一次跳过是每个 actor 每个条目一行，而手势行会在租户的整个生命周期内保留。
- **提醒不是期限** — `setReminder` 存自己的时刻，绝不移动 `dueAt`；想改条目期限的调用方使用它已有的期限，而 board 不提供重写 `dueAt` 的命令。

未发布 invariant companion，因为该服务不暴露其单元测试尚未断言的独立观测。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者背景 — 点击展开</summary>

无。

</details>
