import { CODEX_COMPLEX_PROMPT_NAME } from '../../setup/prompts/codex-prompt-config.js';
import {
  hookPromptCommand,
  hookStopCommand,
  hookWindowsCommand,
} from '../../../shared/hook-commands.js';
import type { HookProviderAdapter, ProviderSetupResult } from '../hook-provider.js';
import {
  installClaudeIntegration,
  removeClaudeIntegration,
  type ClaudeConfigResult,
} from './claude-config.js';
import { sanitizeClaudeAssistantMessage } from './claude-message-sanitizer.js';
import { readLastAssistantMessage } from './claude-transcript.js';
import { CLAUDE_FEEDBACK_MODEL_CATALOG } from './claude-model-catalog.js';

export const CLAUDE_PROVIDER_FLAG = '--claude';

/* c8 ignore start -- install/remove delegate to claude-config, which has its own tests. */
function hookCommands(): { readonly command: string; readonly stopCommand: string } {
  const flag = ` ${CLAUDE_PROVIDER_FLAG}`;
  return process.platform === 'win32'
    ? {
        command: hookWindowsCommand(`prompt${flag}`),
        stopCommand: hookWindowsCommand(`stop${flag}`),
      }
    : { command: `${hookPromptCommand()}${flag}`, stopCommand: `${hookStopCommand()}${flag}` };
}

function toSetupResult(result: ClaudeConfigResult): ProviderSetupResult {
  return {
    entries: [
      {
        description: 'Claude Code UserPromptSubmit and Stop hooks',
        path: result.settingsPath,
        changed: result.hooksChanged,
      },
      {
        description: `/${CODEX_COMPLEX_PROMPT_NAME} skill`,
        path: result.skillPath,
        changed: result.skillChanged,
      },
    ],
    preview: { settings: result.settings, skill: result.skill },
  };
}
/* c8 ignore stop */

export const claudeProvider: HookProviderAdapter = {
  id: 'claude',
  displayName: 'Claude Code',
  cliFlag: CLAUDE_PROVIDER_FLAG,
  /* c8 ignore start */
  install: async ({ dryRun }) =>
    toSetupResult(await installClaudeIntegration({ dryRun, ...hookCommands() })),
  remove: async ({ dryRun }) =>
    toSetupResult(await removeClaudeIntegration({ dryRun, ...hookCommands() })),
  /* c8 ignore stop */
  /**
   * Claude Code may omit `last_assistant_message`, and some models echo injected system context
   * into the response, so the transcript is the fallback and the result is sanitized.
   */
  async readLastAssistantMessage(input) {
    const message =
      input.last_assistant_message ?? (await readLastAssistantMessage(input['transcript_path']));
    return message === undefined || message === null
      ? undefined
      : sanitizeClaudeAssistantMessage(message);
  },
  feedbackSubagent: {
    loadModelCatalog: () => Promise.resolve(CLAUDE_FEEDBACK_MODEL_CATALOG),
    buildSpawnInstruction: (feedbackModel) =>
      'Use the Agent tool with subagent_type "general-purpose" for this feedback submission.' +
      (feedbackModel === undefined
        ? ''
        : ` Pass model "${feedbackModel.model}" and effort "${feedbackModel.reasoningEffort}" to the Agent tool.`),
  },
};
