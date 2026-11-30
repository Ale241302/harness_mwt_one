---
description: "记录持久化类型更改及其兼容性确认。"
kind: persistence-change
---

# 2026-11-30-session-scope-event

[English](2026-11-30-session-scope-event.md) | 中文

## 概述

新增仅写入日志的 faberloom/session-scope 会话事件，记录会话解析到的空间和负责 agent，使可读范围先读取持久化来源，再读取工作目录。

## 目录

- [声明](#declaration)
- [兼容性](#compatibility)
- [验证](#verification)
- [开发备注](#dev-note)

<a id="declaration"></a>
## 声明

```yaml persistence-change
schemaVersion: 1
id: 2026-11-30-session-scope-event
baseline: false
changes:
  - root: "event:faberloom/session-scope"
    previous: null
    after: "db7b403f6337811f980d07a902d5890b0d320d3cb0ef57c65c30b57ec99fa202"
    decision: same-version
```

<a id="compatibility"></a>
## 兼容性

现有日志仍然有效。该事件是追加式的，由 FaberLoom 会话组合写入一次，不携带凭据、记忆文本、文件路径或空间内容。未声明该事件的构建会拒绝包含它的日志，因此桌面端和 Web 端一起发布；打开已记录范围的会话需要认识该事件的构建。

<a id="verification"></a>
## 验证

verify-persistence-changes 确认该记录，真实的追加与重开路径由 packages/faberloom/session-agent/tests/space-scope.spec.ts 覆盖。

<a id="dev-note"></a>
## 开发备注

无。
