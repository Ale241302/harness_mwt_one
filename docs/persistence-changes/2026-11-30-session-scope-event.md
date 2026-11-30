---
description: "Records a persistence type transition and its compatibility acknowledgement."
kind: persistence-change
---

# 2026-11-30-session-scope-event

English | [中文](2026-11-30-session-scope-event.zh.md)

## Summary

Adds the log-only faberloom/session-scope session event, which records the Space and responsible agent a session resolved to, so the readable scope is read from durable provenance before the working directory.

## Table of Contents

- [Declaration](#declaration)
- [Compatibility](#compatibility)
- [Verification](#verification)
- [Dev Note](#dev-note)

<a id="declaration"></a>
## Declaration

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
## Compatibility

Existing logs remain valid. The event is additive, written once by the FaberLoom session composition, and never carries credentials, memory text, file paths, or Space content. A build without the declaration refuses a log that carries it, so desktop and web ship together; opening a session that already recorded its scope requires a build that knows the event.

<a id="verification"></a>
## Verification

The record is acknowledged by verify-persistence-changes, and the real append-and-reopen path is covered by packages/faberloom/session-agent/tests/space-scope.spec.ts.

<a id="dev-note"></a>
## Dev Note

None.
