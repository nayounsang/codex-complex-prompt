import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

import { HOOK_TIMEOUT_SECONDS } from '../../../shared/hook-timeouts.js';
import {
  CLAUDE_COMPLEX_PROMPT_HOOK_MARKER,
  CLAUDE_COMPLEX_PROMPT_STOP_HOOK_MARKER,
} from '../../setup/hooks/hook-config-constants.js';
import {
  containsOwnCommand,
  getHooks,
  parseHookGroupList,
  removeOwnCommands,
} from '../../setup/hooks/hook-config-groups.js';
import { HooksFileSchema } from '../../setup/hooks/schema.js';
import { COMPLEX_PROMPT_NAME } from '../../setup/prompts/prompt-name.js';

export const CLAUDE_COMPLEX_SKILL_FILE_MARKER = '<!-- complex-prompt:claude-skill-managed -->';
const LEGACY_CLAUDE_COMPLEX_SKILL_FILE_MARKER =
  '<!-- codex-complex-prompt:claude-skill-managed -->';

export const CLAUDE_COMPLEX_SKILL_CONTENT = `---
name: ${COMPLEX_PROMPT_NAME}
description: Open the browser command editor for complex requests and send one command to Claude Code.
disable-model-invocation: true
---

${CLAUDE_COMPLEX_SKILL_FILE_MARKER}
This is a browser-only command entrypoint. Do not analyze or answer the request before the installed
UserPromptSubmit hook returns. Follow the mode-specific instruction in the hook's additional context.
When the user chooses AI Feedback, apply it to the complete Current Markdown and return the complete
revised Markdown only, without a summary or code fence. Do not call ExitPlanMode during AI Feedback;
the Stop hook will reopen the browser editor so the user can continue review. In Plan Mode, only
after the user chooses Submit to end the review, prepare an implementation plan without editing
files and call ExitPlanMode when it is ready for approval. In other modes, execute the accepted
command as written without reopening the browser editor.
`;

export interface ClaudeConfigOptions {
  readonly settingsPath?: string;
  readonly skillPath?: string;
  readonly command?: string;
  readonly stopCommand?: string;
  readonly dryRun?: boolean;
}

export interface ClaudeConfigResult {
  readonly settingsPath: string;
  readonly skillPath: string;
  readonly hooksChanged: boolean;
  readonly skillChanged: boolean;
  readonly settings: Record<string, unknown>;
  readonly skill: string;
}

export function defaultClaudeConfigDir(): string {
  return process.env['CLAUDE_CONFIG_DIR'] ?? join(homedir(), '.claude');
}

export function defaultClaudeSettingsPath(): string {
  return join(defaultClaudeConfigDir(), 'settings.json');
}

export function defaultClaudeSkillPath(): string {
  return join(defaultClaudeConfigDir(), 'skills', COMPLEX_PROMPT_NAME, 'SKILL.md');
}

/** Installs the UserPromptSubmit and Stop hooks plus the `/complex-prompt` skill for Claude Code. */
export async function installClaudeIntegration(
  options: ClaudeConfigOptions = {},
): Promise<ClaudeConfigResult> {
  const settingsPath = options.settingsPath ?? defaultClaudeSettingsPath();
  const skillPath = options.skillPath ?? defaultClaudeSkillPath();
  const command = options.command ?? 'complex-prompt hook prompt --claude';
  const stopCommand = options.stopCommand ?? 'complex-prompt hook stop --claude';

  const currentSkill = await readOptionalFile(skillPath);
  if (currentSkill !== undefined && !isOwnedClaudeSkill(currentSkill)) {
    throw new Error(`Claude skill file already exists and is not package-owned: ${skillPath}`);
  }

  const settings = await readSettings(settingsPath);
  const hooks = getHooks(settings);
  hooks['UserPromptSubmit'] = upsertHook(
    hooks['UserPromptSubmit'],
    command,
    CLAUDE_COMPLEX_PROMPT_HOOK_MARKER,
  );
  hooks['Stop'] = upsertHook(hooks['Stop'], stopCommand, CLAUDE_COMPLEX_PROMPT_STOP_HOOK_MARKER);
  const nextSettings = { ...settings, hooks };
  const hooksChanged = JSON.stringify(settings) !== JSON.stringify(nextSettings);
  const skillChanged = currentSkill !== CLAUDE_COMPLEX_SKILL_CONTENT;

  if (options.dryRun !== true) {
    if (hooksChanged) await writeJson(settingsPath, nextSettings);
    if (skillChanged) {
      await mkdir(dirname(skillPath), { recursive: true });
      await writeFile(skillPath, CLAUDE_COMPLEX_SKILL_CONTENT, 'utf8');
    }
  }
  return {
    settingsPath,
    skillPath,
    hooksChanged,
    skillChanged,
    settings: nextSettings,
    skill: CLAUDE_COMPLEX_SKILL_CONTENT,
  };
}

/** Removes only the hooks and skill installed by this package from Claude Code settings. */
export async function removeClaudeIntegration(
  options: ClaudeConfigOptions = {},
): Promise<ClaudeConfigResult> {
  const settingsPath = options.settingsPath ?? defaultClaudeSettingsPath();
  const skillPath = options.skillPath ?? defaultClaudeSkillPath();
  const command = options.command ?? 'complex-prompt hook prompt --claude';
  const stopCommand = options.stopCommand ?? 'complex-prompt hook stop --claude';

  const settings = await readSettings(settingsPath);
  const hooks = getHooks(settings);
  hooks['UserPromptSubmit'] = removeHook(
    hooks['UserPromptSubmit'],
    command,
    CLAUDE_COMPLEX_PROMPT_HOOK_MARKER,
  );
  hooks['Stop'] = removeHook(hooks['Stop'], stopCommand, CLAUDE_COMPLEX_PROMPT_STOP_HOOK_MARKER);
  for (const event of ['UserPromptSubmit', 'Stop']) {
    if ((hooks[event] as unknown[]).length === 0) delete hooks[event];
  }
  const nextSettings = { ...settings, hooks };
  if (Object.keys(hooks).length === 0) delete (nextSettings as Record<string, unknown>)['hooks'];
  const hooksChanged = JSON.stringify(settings) !== JSON.stringify(nextSettings);

  const currentSkill = await readOptionalFile(skillPath);
  const skillChanged = currentSkill !== undefined && isOwnedClaudeSkill(currentSkill);

  if (options.dryRun !== true) {
    if (hooksChanged) await writeJson(settingsPath, nextSettings);
    if (skillChanged) await unlink(skillPath);
  }
  return {
    settingsPath,
    skillPath,
    hooksChanged,
    skillChanged,
    settings: nextSettings,
    skill: currentSkill ?? CLAUDE_COMPLEX_SKILL_CONTENT,
  };
}

function upsertHook(value: unknown, command: string, marker: string): unknown[] {
  const groups = parseHookGroupList(value)
    .map((group) =>
      containsOwnCommand(group, command, marker)
        ? removeOwnCommands(group, command, marker)
        : group,
    )
    .filter((group) => group !== undefined);
  groups.push({
    hooks: [
      {
        type: 'command',
        command,
        timeout: HOOK_TIMEOUT_SECONDS,
        statusMessage: marker,
      },
    ],
  });
  return groups;
}

function removeHook(value: unknown, command: string, marker: string): unknown[] {
  return parseHookGroupList(value)
    .map((group) => removeOwnCommands(group, command, marker))
    .filter((group) => group !== undefined);
}

async function readSettings(settingsPath: string): Promise<Record<string, unknown>> {
  const raw = await readOptionalFile(settingsPath);
  if (raw === undefined) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`Claude settings file is not valid JSON: ${settingsPath}`);
  }
  const result = HooksFileSchema.safeParse(parsed);
  if (!result.success) {
    throw new Error(`Claude settings file must contain a JSON object: ${settingsPath}`);
  }
  return result.data;
}

async function writeJson(path: string, value: Record<string, unknown>): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

async function readOptionalFile(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, 'utf8');
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return undefined;
    throw error;
  }
}

function isOwnedClaudeSkill(content: string): boolean {
  return (
    content.includes(CLAUDE_COMPLEX_SKILL_FILE_MARKER) ||
    content.includes(LEGACY_CLAUDE_COMPLEX_SKILL_FILE_MARKER)
  );
}
