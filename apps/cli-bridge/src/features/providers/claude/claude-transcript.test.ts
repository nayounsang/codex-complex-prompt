import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { readLastAssistantMessage } from './claude-transcript.js';

const directories: string[] = [];

afterEach(async () => {
  await Promise.all(directories.splice(0).map((d) => rm(d, { recursive: true, force: true })));
});

describe('Claude transcript 마지막 응답 읽기', () => {
  it('같은 message.id로 나뉜 마지막 응답의 텍스트 블록을 모두 합친다', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'transcript-'));
    directories.push(directory);
    const path = join(directory, 't.jsonl');
    const line = (id: string, content: unknown, extra: Record<string, unknown> = {}) =>
      JSON.stringify({ type: 'assistant', message: { id, content }, ...extra });
    await writeFile(
      path,
      [
        line('m1', 'old'),
        line('m2', [{ type: 'text', text: '# Doc' }]),
        line('m2', [{ type: 'tool_use' }]),
        line('m2', [{ type: 'text', text: 'body' }]),
        line('m3', [{ type: 'text', text: 'hidden' }], { visibility: 'llm_only' }),
        line('m4', [{ type: 'thinking' }]),
      ].join('\n'),
    );

    await expect(readLastAssistantMessage(path)).resolves.toBe('# Doc\nbody');
  });

  it('message.id가 없으면 마지막 assistant 텍스트 줄을 반환한다', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'transcript-'));
    directories.push(directory);
    const path = join(directory, 't.jsonl');
    await writeFile(
      path,
      [
        JSON.stringify({ type: 'assistant', message: { content: 'old' } }),
        JSON.stringify({
          type: 'assistant',
          message: {
            content: [
              { type: 'text', text: '# Doc' },
              { type: 'text', text: 'body' },
            ],
          },
        }),
        JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use' }] } }),
        JSON.stringify({ type: 'assistant', message: { content: '  ' } }),
        JSON.stringify({ type: 'assistant', message: { content: 1 } }),
        JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 1 }] } }),
        JSON.stringify({ type: 'assistant', message: 'x' }),
        '[]',
        'not json',
        JSON.stringify({ type: 'user', message: { content: 'hi' } }),
        '',
      ].join('\n'),
    );

    await expect(readLastAssistantMessage(path)).resolves.toBe('# Doc\nbody');
  });

  it('경로가 없거나 읽을 수 없으면 undefined를 반환한다', async () => {
    await expect(readLastAssistantMessage(undefined)).resolves.toBeUndefined();
    await expect(readLastAssistantMessage('/no/such/file.jsonl')).resolves.toBeUndefined();
  });
});
