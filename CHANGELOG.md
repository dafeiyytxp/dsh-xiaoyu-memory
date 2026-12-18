# Changelog

## 1.0.0

- First release: account-bound persistent memory store (identity, self portrait, long-term facts, conversation episodes, cursors, settings).
- Automatic learning from conversation text with conservative first-person fact extraction; skip automated relay, subagent/internal sessions, context-compaction checkpoints, background-work notifications, bare numeric one-time codes and ignored control messages; redact common secrets.
- Continuity digest injected into every new session through `systemPrompt.section`.
- Tools: `xiaoyu_memory_status`, `xiaoyu_remember`, `xiaoyu_recall`, `xiaoyu_forget`, `xiaoyu_memory_settings`.
- `/xiaoyu` command with status / remember / recall / list / forget / pause / resume / inject / auto / self / export / wipe.
- Plugins page control panel (via `plugins.bundle.config`) with switches, manual memory, forget, export and clear.
- JSON snapshot export. Local-only storage outside the plugin package and profile.
