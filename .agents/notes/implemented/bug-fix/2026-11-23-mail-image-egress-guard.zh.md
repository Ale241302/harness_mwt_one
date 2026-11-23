# Agent Note：内联邮件图片解析并固定它实际请求的地址

Status: implemented

[English](2026-11-23-mail-image-egress-guard.md) | 中文

## 问题

`emailImage` 把发件人提供的图片地址交给带 `redirect: 'follow'` 的 `fetch`。唯一的检查是 `isPrivateImageHost`，它只看主机名字符串：能抓住 `127.0.0.1`、`localhost` 和常见的私有字面量，但一个解析到 `127.0.0.1` 的公共域名可以通过，而重定向只有在 `fetch` 已经跟随并连接之后才被检查。邮件链接下载早已用解析、检查、固定的请求解决了这个问题，于是产品对同一个问题带着两个不同答案。

## 决定

### 一个模块拥有地址表与固定请求

`packages/faberloom/connections/src/egress-address.ts` 持有唯一的地址范围表：loopback、私有、链路本地、运营商级 NAT、组播、保留与未指定，并提供 `isBlockedAddress`、`publicAddress`、`pinnedRequest` 与 `readLimited`。`dsh-tool-faberloom` 的 `download.ts` 导入它并重新导出原先的辅助函数，因此其消费者与测试保持单一路径，图片请求使用同一份代码而不是列表的第二个副本。

### 检查每个答案，字面量无需解析

`publicAddress` 只解析一次主机，并在任一答案被阻断时拒绝，而不只看第一个，因此混合答案集无法藏起私有条目。字面量直接检查；WHATWG URL 会保留 IPv6 字面量的方括号，因此在 `isIP` 之前去掉方括号。IPv4 映射的 IPv6 字面量采用其内嵌地址的结论。

### 套接字发往已检查的地址

`pinnedRequest` 用返回已检查地址的 `lookup` 打开请求，同时 URL 保留原始 `Host` 与 TLS 服务器名。这关上了检查与连接之间的重绑定窗口。Node 的 happy-eyeballs 解析器会一次索取所有地址，因此 lookup 对 `all` 形式也回答单条目列表，同时保留单地址形式。

### 每次重定向重复整套工作，共享一个截止时刻

`fetchEmailImage` 自己最多跟随五次重定向。每一跳都重新解析为绝对 `http` 或 `https` URL，重新解析、重新检查，并发送到各自已检查的地址。8 秒预算覆盖整条链，每一跳的中止信号是剩余时间。声明超过 4 MB 的 `content-length` 在读取前被拒绝，流在第一个越界的块处被切断，类型必须是 `image/*`，空正文被拒绝。

## 备选方案

**保留主机名检查并加一次 DNS 解析。** 否决：不固定的解析会留下重绑定窗口，而那正是下载工具早已关闭的情形。

**通过 undici dispatcher 为全局 `fetch` 做固定。** 否决：它为一个调用增加依赖和第二个 HTTP 栈，而 Node 的请求 API 已支持固定的 `lookup`。

**每个消费者各留一份范围表。** 否决：两个检查已经出现偏离（一个解析、一个不解析），新增范围还得加两次。

**图片主机允许清单。** 否决：邮件指向任意客户与承运商域名，清单会很快失效。

## 后果

发布任何私有答案的公共主机都会被拒绝，这是保守的方向。`emailImage` 不再使用全局 `fetch`，所以原先 mock `fetch` 的测试必须改用解析器与发送器接缝；一个本地服务器通过使用无法解析的主机名来证明固定生效。下载工具保留其消息与上限。指向 `file:` 或私有地址的重定向会终止链条。图片预算与下载预算保持分开，因为邮件图片与保存文件的合理大小不同。

## 测试

`corepack pnpm run typecheck` 两个编译面均通过。`vitest run packages/faberloom/view/tests/email-image.spec.ts packages/faberloom/tool-faberloom/tests/mail-download.spec.ts` 在 2 个文件中通过 25 项测试，其中 8 项在 `email-image.spec.ts`：公共主机返回字节且请求发往已检查地址；解析到 loopback 的公共主机在连接前被拒绝；私有字面量在未解析时被拒绝；跳转到私有地址被拒绝；公共跳转被跟随；无尽重定向链在第六跳被拒绝；缺少目标、非图片、空正文、声明超限与错误状态都被拒绝；固定请求能到达主机名无法解析的本地服务器。`vitest run packages/faberloom/connections` 通过 57 项测试。`oxlint` 在触及的文件上无发现。
