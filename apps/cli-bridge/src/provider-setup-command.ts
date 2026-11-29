import { selectHookProvider } from './features/providers/provider-registry.js';

const INSTALL_ACTIONS = new Set(['install', 'setup']);
const REMOVE_ACTIONS = new Set(['remove', 'uninstall']);

/** Handles `hook install|remove [--claude] [--dry-run]` through the selected provider adapter. */
export async function runProviderSetupCommand(rawArgs: readonly string[]): Promise<boolean> {
  if (rawArgs[0] !== 'hook' || rawArgs[1] === undefined) return false;
  const action = INSTALL_ACTIONS.has(rawArgs[1])
    ? 'install'
    : REMOVE_ACTIONS.has(rawArgs[1])
      ? 'remove'
      : undefined;
  if (action === undefined) return false;
  const { provider, rest } = selectHookProvider(rawArgs);
  if (!(rest.length === 2 || (rest.length === 3 && rest[2] === '--dry-run'))) return false;
  const dryRun = rest[2] === '--dry-run';

  const result =
    action === 'install' ? await provider.install({ dryRun }) : await provider.remove({ dryRun });
  for (const entry of result.entries) {
    process.stdout.write(
      `${setupVerb(action, dryRun, entry.changed)} ${entry.description} in ${entry.path}.\n`,
    );
  }
  if (dryRun) process.stdout.write(`${JSON.stringify(result.preview, null, 2)}\n`);
  return true;
}

export function setupVerb(action: 'install' | 'remove', dryRun: boolean, changed: boolean): string {
  if (action === 'install') {
    if (!changed) return 'Already installed';
    return dryRun ? 'Would install' : 'Installed';
  }
  if (!changed) return 'No matching';
  return dryRun ? 'Would remove' : 'Removed';
}
