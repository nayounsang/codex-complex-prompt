/**
 * Builds the shell commands that agent hook settings use to call this CLI.
 *
 * The commands pin the Node.js executable that ran `hook install` instead of relying on the
 * entrypoint's `#!/usr/bin/env node` shebang. Desktop apps (Claude Desktop, Codex Desktop) start
 * hooks without the user's interactive shell PATH, where `node` may be missing or an older version.
 */
export function hookPromptCommand(): string {
  const entrypoint = process.argv[1];
  return entrypoint === undefined
    ? 'complex-prompt hook prompt'
    : `${quoteShell(process.execPath)} ${quoteShell(entrypoint)} hook prompt`;
}

export function hookStopCommand(): string {
  const entrypoint = process.argv[1];
  return entrypoint === undefined
    ? 'complex-prompt hook stop'
    : `${quoteShell(process.execPath)} ${quoteShell(entrypoint)} hook stop`;
}

export function hookPlannotatorStopCommand(): string {
  const entrypoint = process.argv[1];
  return entrypoint === undefined
    ? 'complex-prompt hook plannotator-stop'
    : `${quoteShell(process.execPath)} ${quoteShell(entrypoint)} hook plannotator-stop`;
}

export function hookWindowsCommand(subcommand: string): string {
  const entrypoint = process.argv[1];
  return entrypoint === undefined
    ? `complex-prompt hook ${subcommand}`
    : `${quoteWindows(process.execPath)} ${quoteWindows(entrypoint)} hook ${subcommand}`;
}

function quoteShell(value: string): string {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

function quoteWindows(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}
