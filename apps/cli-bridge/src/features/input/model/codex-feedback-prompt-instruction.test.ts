import { describe, expect, it } from 'vitest';

import {
  buildCodexFeedbackSubmissionInstruction,
  CODEX_FEEDBACK_SUBMISSION_INSTRUCTION,
} from './codex-feedback-prompt-instruction.js';
import { claudeProvider } from '../../providers/claude/claude-provider.js';

describe('Codex feedback submission instruction', () => {
  it('subagent 피드백이 비활성화되면 기본 feedback 지침만 반환한다', () => {
    expect(buildCodexFeedbackSubmissionInstruction(false)).toBe(
      CODEX_FEEDBACK_SUBMISSION_INSTRUCTION,
    );
  });

  it('모델 선택이 없으면 기본 subagent를 사용하도록 안내한다', () => {
    const instruction = buildCodexFeedbackSubmissionInstruction(true);

    expect(instruction).toContain('Use the default general-purpose subagent');
    expect(instruction).not.toContain('Spawn the subagent with model');
  });

  it('선택된 모델과 reasoning effort를 subagent 지침에 포함한다', () => {
    const instruction = buildCodexFeedbackSubmissionInstruction(true, {
      model: 'gpt-6.1-sol',
      reasoningEffort: 'high',
    });

    expect(instruction).toContain(
      'Spawn the subagent with model gpt-6.1-sol and reasoning effort high.',
    );
  });
});

describe('공급자별 subagent 지침', () => {
  it('Claude는 Agent 도구의 model과 effort 인자를 사용하도록 안내한다', () => {
    const instruction = buildCodexFeedbackSubmissionInstruction(
      true,
      { model: 'sonnet', reasoningEffort: 'high' },
      claudeProvider.feedbackSubagent,
    );

    expect(instruction).toContain('Use the Agent tool with subagent_type "general-purpose"');
    expect(instruction).toContain('Pass model "sonnet" and effort "high" to the Agent tool.');
    expect(instruction).not.toContain('Spawn the subagent with model');
  });

  it('Claude는 모델 선택이 없으면 model 인자를 안내하지 않는다', () => {
    const instruction = buildCodexFeedbackSubmissionInstruction(
      true,
      undefined,
      claudeProvider.feedbackSubagent,
    );

    expect(instruction).toContain('Use the Agent tool');
    expect(instruction).not.toContain('Pass model');
  });

  it('Claude 모델 목록은 각 모델의 기본 effort를 지원 목록에 포함한다', async () => {
    const catalog = await claudeProvider.feedbackSubagent.loadModelCatalog();

    expect(catalog.map(({ model }) => model)).toEqual(['opus', 'sonnet', 'haiku']);
    for (const entry of catalog) {
      expect(
        entry.supportedReasoningEfforts.some(
          ({ effort }) => effort === entry.defaultReasoningEffort,
        ),
      ).toBe(true);
    }
  });
});
