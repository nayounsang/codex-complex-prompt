/**
 * Lines that start Claude Code's injected system context. Some models copy that context after
 * their real answer, so everything from the first marker line to the end is dropped.
 */
const LEAKED_CONTEXT_START =
  /^(?:<system-reminder>|Today's date is \d{4}-\d{2}-\d{2}\.\s*\n\s*The tools below are now available)/m;

/** Cuts Claude Code system context that a model appended to its Markdown response. */
export function sanitizeClaudeAssistantMessage(message: string): string {
  const match = LEAKED_CONTEXT_START.exec(message);
  return match === null ? message : message.slice(0, match.index).trimEnd();
}
