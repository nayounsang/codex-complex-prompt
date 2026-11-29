import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { runProviderSetupCommand, setupVerb } from './provider-setup-command.js';

const previousCodexHome = process.env['CODEX_HOME'];
const directories: string[] = [];

afterEach(async () => {
  vi.restoreAllMocks();
  if (previousCodexHome === undefined) delete process.env['CODEX_HOME'];
  else process.env['CODEX_HOME'] = previousCodexHome;
  await Promise.all(directories.splice(0).map((d) => rm(d, { recursive: true, force: true })));
});

describe('공급자 설정 명령', () => {
  it('기본 공급자로 dry-run 설치 결과와 미리보기를 출력하고 파일은 쓰지 않는다', async () => {
    const home = await mkdtemp(join(tmpdir(), 'provider-setup-'));
    directories.push(home);
    process.env['CODEX_HOME'] = home;
    const write = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);

    await expect(runProviderSetupCommand(['hook', 'install', '--dry-run'])).resolves.toBe(true);

    const output = write.mock.calls.map(([chunk]) => String(chunk)).join('');
    expect(output).toContain(`Would install Codex UserPromptSubmit and Stop hooks in ${home}`);
    expect(output).toContain('"skill"');
    await expect(stat(join(home, 'hooks.json'))).rejects.toThrow();
  });

  it('설치 후 제거하면 제거 결과를 출력한다', async () => {
    const home = await mkdtemp(join(tmpdir(), 'provider-setup-'));
    directories.push(home);
    process.env['CODEX_HOME'] = home;
    const write = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);

    await expect(runProviderSetupCommand(['hook', 'setup'])).resolves.toBe(true);
    await expect(runProviderSetupCommand(['hook', 'uninstall'])).resolves.toBe(true);

    const output = write.mock.calls.map(([chunk]) => String(chunk)).join('');
    expect(output).toContain('Installed Codex UserPromptSubmit and Stop hooks');
    expect(output).toContain('Removed $complex-prompt skill');
  });

  it('설치·제거 명령이 아니거나 알 수 없는 인자는 처리하지 않는다', async () => {
    await expect(runProviderSetupCommand(['hook', 'prompt'])).resolves.toBe(false);
    await expect(runProviderSetupCommand(['other'])).resolves.toBe(false);
    await expect(runProviderSetupCommand(['hook', 'install', '--x'])).resolves.toBe(false);
  });

  it('작업과 dry-run 여부에 맞는 문구를 고른다', () => {
    expect(setupVerb('install', false, true)).toBe('Installed');
    expect(setupVerb('install', true, true)).toBe('Would install');
    expect(setupVerb('install', true, false)).toBe('Already installed');
    expect(setupVerb('remove', false, true)).toBe('Removed');
    expect(setupVerb('remove', true, true)).toBe('Would remove');
    expect(setupVerb('remove', false, false)).toBe('No matching');
  });
});
