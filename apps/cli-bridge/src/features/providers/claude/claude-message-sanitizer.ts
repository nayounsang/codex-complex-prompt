const SYSTEM_REMINDER_BLOCK = /<system-reminder>[\s\S]*?<\/system-reminder>/g;
const TOOL_ANNOUNCEMENT_BLOCK =
  /(?:^|\n)[ \t]*Today's date is [^\n]*\n(?:[ \t]*The tools below are now available[^\n]*\n)?[ \t]*<functions>\s*<function>[\s\S]*?<\/functions>/g;
const FUNCTIONS_BLOCK = /<functions>\s*<function>[\s\S]*?<\/functions>/g;

/** Removes Claude Code system context (reminders, deferred tool lists) a model copied into its response. */
export function sanitizeClaudeAssistantMessage(message: string): string {
  return message
    .replace(SYSTEM_REMINDER_BLOCK, '')
    .replace(TOOL_ANNOUNCEMENT_BLOCK, '')
    .replace(FUNCTIONS_BLOCK, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
