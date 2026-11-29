#!/usr/bin/env node

import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startCliBridge } from './bridge-startup.js';
import { runHookCommand } from './hook-command.js';
import { runProviderSetupCommand } from './provider-setup-command.js';

/* c8 ignore start -- CLI bootstrap is covered by the opt-in smoke test. */
/* c8 ignore next */
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (await runHookCommand(args)) return;
  if (await runProviderSetupCommand(args)) return;
  if (args.includes('--help') || args.includes('-h')) {
    process.stdout.write(
      'Usage: complex-prompt [hook prompt|hook stop|hook install|hook remove] [--claude] [--dry-run]\n\n' +
        'Open a browser command editor for $complex-prompt and manage its Codex hook and skill.\n' +
        'Pass --claude to manage the Claude Code hooks and /complex-prompt skill instead.\n',
    );
    return;
  }
  if (args.length > 0) {
    process.stderr.write(`Unknown command: ${args.join(' ')}\n`);
    process.exitCode = 1;
    return;
  }
  if (args.length === 0) {
    process.stderr.write(
      'This CLI is opened by the installed Codex UserPromptSubmit hook. ' +
        'Run `complex-prompt hook install` first, then invoke $complex-prompt in Codex.\n',
    );
    process.exitCode = 1;
    return;
  }
  const webUrl = process.env['COMPLEX_PROMPT_WEB_URL'];
  const bridge = await startCliBridge({
    ...(webUrl === undefined ? {} : { webUrl }),
    ...(process.env['COMPLEX_PROMPT_NO_BROWSER'] === '1'
      ? { openBrowser: () => Promise.reject(new Error('Browser opening disabled.')) }
      : {}),
  });
  if (bridge.browserOpened) {
    process.stdout.write('Browser opening was successful.\n');
  } else {
    process.stdout.write(
      `Browser could not be opened. Open this URL manually:\n${bridge.browserUrl}\n`,
    );
  }

  /* c8 ignore next -- signal shutdown is exercised by the opt-in smoke environment. */
  const shutdown = (): void => {
    void bridge.stop().finally(() => process.exit(0));
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

if (isCliEntrypoint()) {
  void main();
}

function isCliEntrypoint(): boolean {
  const entrypoint = process.argv[1];
  if (entrypoint === undefined) return false;
  try {
    return fileURLToPath(import.meta.url) === realpathSync(entrypoint);
  } catch {
    return false;
  }
}
/* c8 ignore stop */

export { startCliBridge, type CliBridgeOptions, type RunningCliBridge } from './bridge-startup.js';
export {
  CodexSessionInputAdapter,
  MockCodexSessionInputAdapter,
} from './features/input/adapters/codex-session-input.js';
export {
  installCodexUserPromptHook,
  removeCodexUserPromptHook,
  type CodexHookConfigOptions,
  type CodexHookConfigResult,
} from './features/setup/hooks/codex-hook-config.js';
export {
  CLAUDE_COMPLEX_SKILL_CONTENT,
  installClaudeIntegration,
  removeClaudeIntegration,
  type ClaudeConfigOptions,
  type ClaudeConfigResult,
} from './features/providers/claude/claude-config.js';
export type {
  HookProviderAdapter,
  HookProviderId,
  ProviderSetupResult,
} from './features/providers/hook-provider.js';
export { HOOK_PROVIDERS, selectHookProvider } from './features/providers/provider-registry.js';
export { runStopHook } from './features/feedback/hooks/stop-hook.js';
export {
  CODEX_COMPLEX_PROMPT_CONTENT,
  CODEX_COMPLEX_PROMPT_FILE_MARKER,
  CODEX_COMPLEX_SKILL_CONTENT,
  CODEX_COMPLEX_SKILL_FILE_MARKER,
  defaultCodexPromptPath,
  defaultCodexSkillPath,
  installCodexSkill,
  installCodexPrompt,
  removeCodexSkill,
  removeCodexPrompt,
  type CodexPromptConfigOptions,
  type CodexPromptConfigResult,
  type CodexSkillConfigOptions,
  type CodexSkillConfigResult,
} from './features/setup/prompts/codex-prompt-config.js';
export { COMPLEX_PROMPT_NAME } from './features/setup/prompts/prompt-name.js';
export {
  parseUserPromptHookInput,
  runUserPromptHook,
  type UserPromptHookOutput,
  type RunUserPromptHookOptions,
} from './features/input/hooks/user-prompt-hook.js';
