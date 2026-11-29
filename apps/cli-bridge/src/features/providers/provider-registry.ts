import { claudeProvider } from './claude/claude-provider.js';
import { codexProvider } from './codex/codex-provider.js';
import type { HookProviderAdapter } from './hook-provider.js';

export const HOOK_PROVIDERS: readonly HookProviderAdapter[] = [codexProvider, claudeProvider];

/**
 * Splits a provider flag (for example `--claude`) out of CLI arguments.
 * Without a flag, Codex is selected for backward compatibility.
 */
export function selectHookProvider(args: readonly string[]): {
  readonly provider: HookProviderAdapter;
  readonly rest: readonly string[];
} {
  const flagged = HOOK_PROVIDERS.filter(
    (provider) => provider.cliFlag !== undefined && args.includes(provider.cliFlag),
  );
  if (flagged.length > 1) throw new Error('Choose only one provider flag.');
  const provider = flagged[0] ?? codexProvider;
  const rest =
    provider.cliFlag === undefined ? args : args.filter((arg) => arg !== provider.cliFlag);
  if (rest.length !== args.length - (provider.cliFlag === undefined ? 0 : 1)) {
    throw new Error(`Pass ${provider.cliFlag} only once.`);
  }
  return { provider, rest };
}
