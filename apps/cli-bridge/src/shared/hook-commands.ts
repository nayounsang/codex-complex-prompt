/**
 * Builds the shell commands that agent hook settings use to call this CLI.
 *
 * The commands pin the Node.js executable that ran `hook install` instead of relying on the
 * entrypoint's `#!/usr/bin/env node` shebang. Desktop apps (Claude Desktop, Codex Desktop) start
 * hooks without the user's interactive shell PATH, where `node` may be missing or an older version.
 */
export function hookPromptCommand(): string {
  return hookShellCommand('prompt');
}

export function hookStopCommand(): string {
  return hookShellCommand('stop');
}

export function hookPlannotatorStopCommand(): string {
  return hookShellCommand('plannotator-stop');
}

export function hookWindowsCommand(subcommand: string): string {
  const entrypoint = process.argv[1];
  return entrypoint === undefined
    ? `complex-prompt hook ${subcommand}`
    : `${quoteWindows(process.execPath)} ${quoteWindows(entrypoint)} hook ${subcommand}`;
}

function hookShellCommand(subcommand: string): string {
  const entrypoint = process.argv[1];
  return entrypoint === undefined
    ? `complex-prompt hook ${subcommand}`
    : `${quoteShell(process.execPath)} ${quoteShell(entrypoint)} hook ${subcommand}`;
}

function quoteShell(value: string): string {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

function quoteWindows(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}
