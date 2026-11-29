import {
  installCodexUserPromptHook,
  removeCodexUserPromptHook,
} from '../../setup/hooks/codex-hook-config.js';
import {
  installCodexPrompt,
  installCodexSkill,
  removeCodexPrompt,
  removeCodexSkill,
} from '../../setup/prompts/codex-prompt-config.js';
import { COMPLEX_PROMPT_NAME } from '../../setup/prompts/prompt-name.js';
import {
  hookPlannotatorStopCommand,
  hookPromptCommand,
  hookStopCommand,
  hookWindowsCommand,
} from '../../../shared/hook-commands.js';
import type { HookProviderAdapter } from '../hook-provider.js';
import { loadCodexFeedbackModelCatalog } from './codex-model-catalog.js';

export const codexProvider: HookProviderAdapter = {
  id: 'codex',
  displayName: 'Codex',
  cliFlag: undefined,
  /* c8 ignore start -- install/remove delegate to config modules that have their own tests. */
  async install({ dryRun }) {
    const skill = await installCodexSkill({ dryRun });
    const prompt = await installCodexPrompt({ dryRun });
    const hooks = await installCodexUserPromptHook({
      dryRun,
      command: hookPromptCommand(),
      stopCommand: hookStopCommand(),
      plannotatorStopCommand: hookPlannotatorStopCommand(),
      ...(process.platform === 'win32'
        ? {
            commandWindows: hookWindowsCommand('prompt'),
            stopCommandWindows: hookWindowsCommand('stop'),
            plannotatorStopCommandWindows: hookWindowsCommand('plannotator-stop'),
          }
        : {}),
    });
    return {
      entries: [
        {
          description: 'Codex UserPromptSubmit and Stop hooks',
          path: hooks.configPath,
          changed: hooks.changed,
        },
        {
          description: `$${COMPLEX_PROMPT_NAME} skill`,
          path: skill.skillPath,
          changed: skill.changed,
        },
        { description: 'compatibility prompt', path: prompt.promptPath, changed: prompt.changed },
      ],
      preview: { config: hooks.config, skill: skill.content, prompt: prompt.content },
    };
  },
  async remove({ dryRun }) {
    const hooks = await removeCodexUserPromptHook({
      dryRun,
      command: hookPromptCommand(),
      stopCommand: hookStopCommand(),
    });
    const skill = await removeCodexSkill({ dryRun });
    const prompt = await removeCodexPrompt({ dryRun });
    return {
      entries: [
        {
          description: 'Codex UserPromptSubmit and Stop hooks',
          path: hooks.configPath,
          changed: hooks.changed,
        },
        {
          description: `$${COMPLEX_PROMPT_NAME} skill`,
          path: skill.skillPath,
          changed: skill.changed,
        },
        { description: 'compatibility prompt', path: prompt.promptPath, changed: prompt.changed },
      ],
      preview: { config: hooks.config, skill: skill.content, prompt: prompt.content },
    };
  },
  /* c8 ignore stop */
  // Codex returns clean responses, so they pass through unchanged.
  readLastAssistantMessage: (input) => Promise.resolve(input.last_assistant_message ?? undefined),
  feedbackSubagent: {
    loadModelCatalog: loadCodexFeedbackModelCatalog,
    buildSpawnInstruction: (feedbackModel) =>
      'Use the default general-purpose subagent for this feedback submission.' +
      (feedbackModel === undefined
        ? ''
        : ` Spawn the subagent with model ${feedbackModel.model} and reasoning effort ${feedbackModel.reasoningEffort}.`),
  },
};
