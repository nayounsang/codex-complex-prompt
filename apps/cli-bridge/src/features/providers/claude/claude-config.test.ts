import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import {
  CLAUDE_COMPLEX_SKILL_CONTENT,
  defaultClaudeSettingsPath,
  defaultClaudeSkillPath,
  installClaudeIntegration,
  removeClaudeIntegration,
} from './claude-config.js';
import { CODEX_HOOK_TIMEOUT_SECONDS } from '../../../shared/hook-timeouts.js';

const directories: string[] = [];

afterEach(async () => {
  await Promise.all(directories.splice(0).map((d) => rm(d, { recursive: true, force: true })));
});

async function paths() {
  const directory = await mkdtemp(join(tmpdir(), 'claude-config-'));
  directories.push(directory);
  return {
    settingsPath: join(directory, 'settings.json'),
    skillPath: join(directory, 'skills', 'complex-prompt', 'SKILL.md'),
  };
}

describe('Claude Code 통합 설정', () => {
  it('기존 설정과 다른 훅을 보존하면서 훅과 스킬을 설치한다', async () => {
    const { settingsPath, skillPath } = await paths();
    await writeFile(
      settingsPath,
      JSON.stringify({
        model: 'opus',
        hooks: { Stop: [{ hooks: [{ type: 'command', command: 'other stop' }] }] },
      }),
    );

    const result = await installClaudeIntegration({ settingsPath, skillPath });
    const written = JSON.parse(await readFile(settingsPath, 'utf8')) as {
      model: string;
      hooks: Record<string, { hooks: { command: string; timeout: number }[] }[]>;
    };

    expect(result.hooksChanged).toBe(true);
    expect(result.skillChanged).toBe(true);
    expect(written.model).toBe('opus');
    expect(written.hooks['Stop']?.map((g) => g.hooks[0]?.command)).toEqual([
      'other stop',
      'complex-prompt hook stop --claude',
    ]);
    expect(written.hooks['UserPromptSubmit']?.[0]?.hooks[0]).toMatchObject({
      command: 'complex-prompt hook prompt --claude',
      timeout: CODEX_HOOK_TIMEOUT_SECONDS,
      statusMessage: 'Complex Prompt command editor',
    });
    expect(await readFile(skillPath, 'utf8')).toBe(CLAUDE_COMPLEX_SKILL_CONTENT);

    const again = await installClaudeIntegration({ settingsPath, skillPath });
    expect(again.hooksChanged).toBe(false);
    expect(again.skillChanged).toBe(false);
  });

  it('dry-run은 파일을 쓰지 않는다', async () => {
    const { settingsPath, skillPath } = await paths();
    const result = await installClaudeIntegration({ settingsPath, skillPath, dryRun: true });
    expect(result.hooksChanged).toBe(true);
    await expect(stat(settingsPath)).rejects.toThrow();
    await expect(stat(skillPath)).rejects.toThrow();
  });

  it('재설치할 때 같은 그룹에 있는 다른 훅을 보존한다', async () => {
    const { settingsPath, skillPath } = await paths();
    await writeFile(
      settingsPath,
      JSON.stringify({
        hooks: {
          Stop: [
            {
              matcher: 'test',
              hooks: [
                { type: 'command', command: 'complex-prompt hook stop --claude' },
                { type: 'command', command: 'other stop' },
              ],
            },
          ],
        },
      }),
    );
    await installClaudeIntegration({ settingsPath, skillPath });
    const settings = JSON.parse(await readFile(settingsPath, 'utf8'));
    expect(settings.hooks.Stop[0]).toEqual({
      matcher: 'test',
      hooks: [{ type: 'command', command: 'other stop' }],
    });
  });

  it('패키지 소유가 아닌 스킬 파일은 덮어쓰지 않는다', async () => {
    const { settingsPath, skillPath } = await paths();
    await installClaudeIntegration({ settingsPath, skillPath });
    await writeFile(skillPath, 'user skill');
    await expect(installClaudeIntegration({ settingsPath, skillPath })).rejects.toThrow(
      'not package-owned',
    );
  });

  it('제거 시 패키지 소유 항목만 제거한다', async () => {
    const { settingsPath, skillPath } = await paths();
    await writeFile(
      settingsPath,
      JSON.stringify({
        hooks: { Stop: [{ hooks: [{ type: 'command', command: 'other stop' }] }] },
      }),
    );
    await installClaudeIntegration({ settingsPath, skillPath });

    const result = await removeClaudeIntegration({ settingsPath, skillPath });

    expect(result.hooksChanged).toBe(true);
    expect(result.skillChanged).toBe(true);
    expect(JSON.parse(await readFile(settingsPath, 'utf8'))).toEqual({
      hooks: { Stop: [{ hooks: [{ type: 'command', command: 'other stop' }] }] },
    });
    await expect(stat(skillPath)).rejects.toThrow();
  });

  it('잘못된 JSON 설정 파일이면 오류를 낸다', async () => {
    const { settingsPath, skillPath } = await paths();
    await writeFile(settingsPath, '{');
    await expect(installClaudeIntegration({ settingsPath, skillPath })).rejects.toThrow(
      'not valid JSON',
    );
  });

  it('JSON 객체가 아닌 설정 파일이면 오류를 낸다', async () => {
    const { settingsPath, skillPath } = await paths();
    await writeFile(settingsPath, '[]');
    await expect(installClaudeIntegration({ settingsPath, skillPath })).rejects.toThrow(
      'JSON object',
    );
  });

  it('설치된 항목이 없으면 제거 시 아무것도 바꾸지 않는다', async () => {
    const { settingsPath, skillPath } = await paths();
    const result = await removeClaudeIntegration({ settingsPath, skillPath, dryRun: true });
    expect(result.hooksChanged).toBe(false);
    expect(result.skillChanged).toBe(false);
    expect(result.skill).toBe(CLAUDE_COMPLEX_SKILL_CONTENT);
  });

  it('dry-run 제거는 파일을 남겨 둔다', async () => {
    const { settingsPath, skillPath } = await paths();
    await installClaudeIntegration({ settingsPath, skillPath });
    const result = await removeClaudeIntegration({ settingsPath, skillPath, dryRun: true });
    expect(result.hooksChanged).toBe(true);
    expect(result.skillChanged).toBe(true);
    await expect(stat(skillPath)).resolves.toBeDefined();
  });

  it('CLAUDE_CONFIG_DIR을 기본 경로로 사용한다', () => {
    const previous = process.env['CLAUDE_CONFIG_DIR'];
    process.env['CLAUDE_CONFIG_DIR'] = '/tmp/claude-home';
    try {
      expect(defaultClaudeSettingsPath()).toBe('/tmp/claude-home/settings.json');
      expect(defaultClaudeSkillPath()).toBe('/tmp/claude-home/skills/complex-prompt/SKILL.md');
      delete process.env['CLAUDE_CONFIG_DIR'];
      expect(defaultClaudeSettingsPath()).toMatch(/\.claude[\\/]settings\.json$/);
    } finally {
      if (previous === undefined) delete process.env['CLAUDE_CONFIG_DIR'];
      else process.env['CLAUDE_CONFIG_DIR'] = previous;
    }
  });

  it('스킬 경로를 읽을 수 없으면 원래 오류를 전달한다', async () => {
    const { settingsPath, skillPath } = await paths();
    await mkdir(skillPath, { recursive: true });
    await expect(installClaudeIntegration({ settingsPath, skillPath })).rejects.toThrow();
  });
});
