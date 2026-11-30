# complex-prompt

A browser-based document editor for **Codex CLI and Claude Code**. Draft and review complex tasks, research requests, and writing prompts, incorporate agent feedback, then submit the version you reviewed. This package is not supported in the Codex app.

## Install

```bash
npm exec --yes --package=@complex-prompt/cli-bridge -- complex-prompt hook install
```

Restart Codex CLI. If it asks you to review the newly registered hook, open `/hooks` and approve it. The installer keeps your existing hooks and registers this one alongside them.

For Claude Code, run `npm exec --yes --package=@complex-prompt/cli-bridge -- complex-prompt hook install --claude`, restart Claude Code, and use `/complex-prompt <request>`. Remove the integration with `npm exec --yes --package=@complex-prompt/cli-bridge -- complex-prompt hook remove --claude`.

## Use

Invoke the skill from Codex CLI to open the editor.

```text
$complex-prompt Organize this complex request
```

Plain text becomes the editor draft. A `.md` or `.txt` file path loads that file. Edit the draft in the browser, select **Send Feedback** to incorporate agent feedback, then select **Submit** to run the reviewed request.

## Manage the installation

```bash
# Preview the changes before applying them.
npm exec --yes --package=@complex-prompt/cli-bridge -- complex-prompt hook install --dry-run

# Remove the items installed by this package. Other hooks and settings are preserved.
npm exec --yes --package=@complex-prompt/cli-bridge -- complex-prompt hook remove
```

See the [project README](https://github.com/nayounsang/complex-prompt#readme) for usage details and the [development guide](https://github.com/nayounsang/complex-prompt/blob/main/docs/development.md) for contributor instructions.
