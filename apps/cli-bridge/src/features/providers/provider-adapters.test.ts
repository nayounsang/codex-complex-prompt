import { describe, expect, it } from 'vitest';

import { claudeProvider } from './claude/claude-provider.js';
import { codexProvider } from './codex/codex-provider.js';

const LEAKED = `# Plan

- step

Today's date is 2026-11-29.
The tools below are now available and immediately callable exactly like any tool listed at the start of the conversation.
<functions>
<function>{"name": "tool"}</function>
</functions>
`;

describe('공급자별 마지막 응답 읽기', () => {
  it('Codex는 응답을 그대로 반환한다', async () => {
    await expect(
      codexProvider.readLastAssistantMessage({
        hook_event_name: 'Stop',
        last_assistant_message: LEAKED,
      }),
    ).resolves.toBe(LEAKED);
    await expect(
      codexProvider.readLastAssistantMessage({ hook_event_name: 'Stop' }),
    ).resolves.toBeUndefined();
  });

  it('Claude는 Stop 입력의 응답을 사용한다', async () => {
    await expect(
      claudeProvider.readLastAssistantMessage({
        hook_event_name: 'Stop',
        last_assistant_message: '# Plan',
      }),
    ).resolves.toBe('# Plan');
  });

  it('Claude는 응답과 transcript가 모두 없으면 undefined를 반환한다', async () => {
    await expect(
      claudeProvider.readLastAssistantMessage({ hook_event_name: 'Stop' }),
    ).resolves.toBeUndefined();
  });
});
