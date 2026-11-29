/**
 * TODO: Workaround for Claude responses containing injected system context, including tool
 * announcements. Investigate the root cause and remove this sanitization once it is resolved.
 *
 * Lines that start Claude Code's injected system context. Some models copy that context after
 * their real answer: a `<system-reminder>` block, or the date line, alone at the end or followed
 * by the deferred tool announcement. Everything from the first such line to the end is dropped.
 */
const LEAKED_CONTEXT_START =
  /^(?:<system-reminder>|Today's date is \d{4}-\d{2}-\d{2}\.[ \t]*(?:\n[ \t]*The tools below are now available|\s*$(?![\s\S])))/m;

/** Cuts Claude Code system context that a model appended to its Markdown response. */
export function sanitizeClaudeAssistantMessage(message: string): string {
  const match = LEAKED_CONTEXT_START.exec(message);
  return match === null ? message : message.slice(0, match.index).trimEnd();
}
