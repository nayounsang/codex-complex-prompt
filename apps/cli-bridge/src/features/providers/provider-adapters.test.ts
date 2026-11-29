import { describe, expect, it } from 'vitest';

import { claudeProvider } from './claude/claude-provider.js';
import { sanitizeClaudeAssistantMessage } from './claude/claude-message-sanitizer.js';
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

  it('Claude는 새어 나온 시스템 문맥을 제거한다', async () => {
    await expect(
      claudeProvider.readLastAssistantMessage({
        hook_event_name: 'Stop',
        last_assistant_message: LEAKED,
      }),
    ).resolves.toBe('# Plan\n\n- step');
  });

  it('Claude는 응답과 transcript가 모두 없으면 undefined를 반환한다', async () => {
    await expect(
      claudeProvider.readLastAssistantMessage({ hook_event_name: 'Stop' }),
    ).resolves.toBeUndefined();
  });

  it('system-reminder와 단독 functions 블록만 제거하고 일반 문장은 보존한다', () => {
    expect(
      sanitizeClaudeAssistantMessage(
        "Keep\n<system-reminder>secret</system-reminder>\n\n\n<functions><function>{}</function></functions>\nToday's date is a nice phrase.",
      ),
    ).toBe("Keep\n\nToday's date is a nice phrase.");
  });
});
