---
'@complex-prompt/cli-bridge': patch
---

Run installed hooks with the absolute path of the Node.js executable that ran `hook install` instead of relying on the `#!/usr/bin/env node` shebang. Hooks now work when a desktop app, such as the Code tab of the Claude desktop app, starts them without the interactive shell `PATH`.
