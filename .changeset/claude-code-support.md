---
'@codex-complex-prompt/cli-bridge': minor
---

Add Claude Code support behind per-platform provider adapters. `hook install --claude` registers the UserPromptSubmit and Stop hooks in Claude Code settings and installs the `/complex-prompt` skill. For Claude Code, the Stop hook falls back to the transcript when `last_assistant_message` is missing and removes system context that a model copied into its response; Codex responses are returned unchanged.
