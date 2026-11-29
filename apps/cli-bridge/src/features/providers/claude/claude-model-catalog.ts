import type { FeedbackModelCatalogEntry } from '@codex-complex-prompt/protocol';

const EFFORTS = [
  { effort: 'low', description: 'Fastest responses with lighter reasoning.' },
  { effort: 'medium', description: 'Balanced speed and reasoning.' },
  { effort: 'high', description: 'Deeper reasoning for complex feedback.' },
] as const;

/**
 * Claude Code has no command that lists models, so the catalog mirrors the model aliases and
 * effort levels the Agent tool accepts. Aliases resolve to the latest model of each family.
 */
export const CLAUDE_FEEDBACK_MODEL_CATALOG: readonly FeedbackModelCatalogEntry[] = [
  { model: 'opus', displayName: 'Claude Opus' },
  { model: 'sonnet', displayName: 'Claude Sonnet' },
  { model: 'haiku', displayName: 'Claude Haiku' },
].map(({ model, displayName }) => ({
  model,
  displayName,
  supportedReasoningEfforts: EFFORTS.map((effort) => ({ ...effort })),
  defaultReasoningEffort: 'high',
}));
