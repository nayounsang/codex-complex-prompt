# @complex-prompt/cli-bridge

## 1.0.1

### Patch Changes

- 0966112: Recognize Codex Desktop skill mentions when opening the prompt editor.
- 8694c5f: Run installed hooks with the absolute path of the Node.js executable that ran `hook install` instead of relying on the `#!/usr/bin/env node` shebang. Hooks now work when a desktop app, such as the Code tab of the Claude desktop app, starts them without the interactive shell `PATH`.

## 1.0.0

### Major Changes

- c0afb66: Rename the published CLI package to `@complex-prompt/cli-bridge` and rebrand the product.

### Minor Changes

- b02e58a: Add Claude Code support behind per-platform provider adapters. `hook install --claude` registers the UserPromptSubmit and Stop hooks in Claude Code settings and installs the `/complex-prompt` skill. For Claude Code, the Stop hook falls back to the transcript when `last_assistant_message` is missing and removes system context that a model copied into its response; Codex responses are returned unchanged. The feedback subagent model list and spawn instruction also come from the provider: Claude Code offers the Opus, Sonnet, and Haiku aliases and asks for the Agent tool's `model` and `effort` arguments. Browser editor text that named Codex now says "agent", and Claude Code shows its own hook status messages.

### Patch Changes

- 8475fdb: Let consuming apps compose the Mermaid editor UI through the editor SDK.
- 0e86029: Render Markdown images and supported videos through the shared media plugin.

## 0.5.0

### Minor Changes

- 53bded8: Add diagram and code views for Mermaid blocks in the editor and feedback mode.

### Patch Changes

- 68e0f64: Extract Mermaid editor behavior into the local Milkdown plugin package.

## 0.4.4

### Patch Changes

- 76aea92: Package the Nest runtime dependencies required by the CLI bridge server.
- 3b8417b: Keep the selected text highlighted while writing selection feedback.
- 76aea92: Restructure the bundled Nest bridge into feature modules, controllers, services, Zod DTOs, and domain entities.

## 0.4.3

### Patch Changes

- d927b0f: Infer the intended scope of selected feedback from the request and surrounding document context while preserving unrelated content.
- 6139114: Simplify the command-sent close notice to a fixed three-second message.
- b70ce41: Update the bundled Mermaid editor SDK to 0.2.0.
- 3892acf: Size Markdown table columns to their content and keep column resizing usable in the editor.

## 0.4.2

### Patch Changes

- ba38fa7: Load Sub Agent model choices asynchronously after the command editor opens.
- ba38fa7: Populate feedback model choices from the Codex app-server catalog and validate supported model-effort pairs.
- 38a4427: Add a toolbar action to download the current editor contents as a Markdown file.

## 0.4.1

### Patch Changes

- ace3e4d: Update the bundled Mermaid editor SDK to 0.1.2.

## 0.4.0

### Minor Changes

- 0ad9c26: Add an optional setting to delegate feedback edits to a fresh Codex subagent for each submission.

## 0.3.7

### Patch Changes

- 173582c: Validate CLI hook, configuration, state, template, and attachment inputs at their boundaries. Preserve the editor's Markdown behavior while modeling its UI replacements and menu actions, bundle reusable editor icons as SVG assets, and separate the editor, attachment, template, feedback, and server responsibilities into focused modules.
- 173582c: Use the unist visitor for Markdown AST traversal in the bundled editor.
- 2aa6ee3: Add image and video insertion through an empty media placeholder in the published browser UI.
- 173582c: Allow Excalidraw scenes with a null app state to remain editable.

## 0.3.6

### Patch Changes

- 4f0774b: Detect WebM attachments when a larger element precedes the EBML DocType.
- 374eaf2: Keep the attached image delete action at the image's upper-left corner.
- 4f0774b: Attach local MP4, MOV, and WebM files and render standalone Markdown video references in the editor and feedback view.

## 0.3.5

### Patch Changes

- 2f05aef: Improve feedback mode action clarity and keep the feedback list usable while scrolling.
- f2f3d7e: Constrain selected AI feedback to its quoted Markdown range so similar content elsewhere stays unchanged.

## 0.3.4

### Patch Changes

- bf756ef: Wait for pasted or dropped image attachments to finish saving before submitting the prompt.
- 1d1faba: Keep Mermaid diagram editor saves connected to the current code block when preview mounts are refreshed.
- 9a0c69d: Translate built-in templates and user-facing editor messages into English.

## 0.3.3

### Patch Changes

- 4d1325c: Fix Mermaid preview actions and the diagram type selector in the editor dialog.

## 0.3.2

### Patch Changes

- d0044b3: Save pasted and dropped prompt images with their original format as project attachments and reference them from Markdown.

## 0.3.1

### Patch Changes

- 93f59cc: Include edited Markdown in AI feedback and reopen the browser editor for iterative review.
- d586ec5: Keep Plannotator from opening during Complex Prompt feedback loops and hand submitted Plan Mode requests back for plan review.
- f4255a2: Allow users to select read-only drawing attachments for targeted AI feedback.
- daaceb5: Keep browser bridge sessions alive for up to 3 days so they do not expire before the Codex hook timeout.
- 6a04e70: Add Excalidraw drawing attachments to prompt Markdown and preserve them during AI feedback sessions.

## 0.3.0

### Minor Changes

- 423c13d: Add AI Feedback Mode with global and selection annotations, feedback submission, and updated Markdown session reopening.

## 0.2.0

### Minor Changes

- ed700b6: Package the browser bridge as an installable CLI and add a Codex UserPromptSubmit command editor.
