---
'@codex-complex-prompt/cli-bridge': minor
---

Add Claude Code support behind per-platform provider adapters. `hook install --claude` registers the UserPromptSubmit and Stop hooks in Claude Code settings and installs the `/complex-prompt` skill. For Claude Code, the Stop hook falls back to the transcript when `last_assistant_message` is missing and removes system context that a model copied into its response; Codex responses are returned unchanged. The feedback subagent model list and spawn instruction also come from the provider: Claude Code offers the Opus, Sonnet, and Haiku aliases and asks for the Agent tool's `model` and `effort` arguments. Browser editor text that named Codex now says "agent", and Claude Code shows its own hook status messages.
