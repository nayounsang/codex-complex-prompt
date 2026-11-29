import type {
  CodexStopHookInput,
  FeedbackModel,
  FeedbackModelCatalogEntry,
} from '@codex-complex-prompt/protocol';

export type HookProviderId = 'codex' | 'claude';

/** A file or settings entry a provider setup action touched. */
export interface ProviderSetupEntry {
  readonly description: string;
  readonly path: string;
  readonly changed: boolean;
}

export interface ProviderSetupResult {
  readonly entries: readonly ProviderSetupEntry[];
  /** What would be written, shown by `--dry-run`. */
  readonly preview: Record<string, unknown>;
}

/** How a provider runs AI Feedback in a fresh subagent with an optional model choice. */
export interface FeedbackSubagentAdapter {
  /** Models the browser offers for the feedback subagent; empty when unavailable. */
  readonly loadModelCatalog: () => Promise<readonly FeedbackModelCatalogEntry[]>;
  /** Tells the agent which subagent to start and with which model. */
  readonly buildSpawnInstruction: (feedbackModel: FeedbackModel | undefined) => string;
}

export interface ProviderSetupOptions {
  readonly dryRun: boolean;
}

/**
 * Everything that differs between agent CLI platforms (Codex CLI, Claude Code).
 * Hook runtimes and the browser editor stay provider-agnostic and receive the adapter.
 */
export interface HookProviderAdapter {
  readonly id: HookProviderId;
  readonly displayName: string;
  /** CLI flag that selects this provider; `undefined` for the default provider. */
  readonly cliFlag: string | undefined;
  install(options: ProviderSetupOptions): Promise<ProviderSetupResult>;
  remove(options: ProviderSetupOptions): Promise<ProviderSetupResult>;
  /** Returns the latest assistant response from Stop hook input as editor-ready Markdown. */
  readLastAssistantMessage(input: CodexStopHookInput): Promise<string | undefined>;
  readonly feedbackSubagent: FeedbackSubagentAdapter;
}
