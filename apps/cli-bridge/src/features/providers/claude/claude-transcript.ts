import { readFile } from 'node:fs/promises';

/**
 * Reads the latest assistant text from a Claude Code JSONL transcript.
 * Claude Code may omit `last_assistant_message` from Stop hook input, so the transcript is the fallback.
 */
export async function readLastAssistantMessage(
  transcriptPath: unknown,
): Promise<string | undefined> {
  if (typeof transcriptPath !== 'string' || transcriptPath.trim() === '') return undefined;
  let raw: string;
  try {
    raw = await readFile(transcriptPath, 'utf8');
  } catch {
    return undefined;
  }
  const lines = raw.split('\n');
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const text = assistantText(lines[index] ?? '');
    if (text !== undefined) return text;
  }
  return undefined;
}

function assistantText(line: string): string | undefined {
  if (line.trim() === '') return undefined;
  let entry: unknown;
  try {
    entry = JSON.parse(line);
  } catch {
    return undefined;
  }
  if (!isRecord(entry) || entry['type'] !== 'assistant' || !isRecord(entry['message'])) {
    return undefined;
  }
  const content = entry['message']['content'];
  if (typeof content === 'string') return content.trim() === '' ? undefined : content;
  if (!Array.isArray(content)) return undefined;
  const text = content
    .filter(
      (block): block is Record<string, unknown> => isRecord(block) && block['type'] === 'text',
    )
    .map((block) => (typeof block['text'] === 'string' ? block['text'] : ''))
    .join('');
  return text.trim() === '' ? undefined : text;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
