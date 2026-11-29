/** Builds the shell commands that agent hook settings use to call this CLI. */
export function hookPromptCommand(): string {
  const entrypoint = process.argv[1];
  return entrypoint === undefined
    ? 'complex-prompt hook prompt'
    : `${quoteShell(entrypoint)} hook prompt`;
}

export function hookStopCommand(): string {
  const entrypoint = process.argv[1];
  return entrypoint === undefined
    ? 'complex-prompt hook stop'
    : `${quoteShell(entrypoint)} hook stop`;
}

export function hookPlannotatorStopCommand(): string {
  const entrypoint = process.argv[1];
  return entrypoint === undefined
    ? 'complex-prompt hook plannotator-stop'
    : `${quoteShell(entrypoint)} hook plannotator-stop`;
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
