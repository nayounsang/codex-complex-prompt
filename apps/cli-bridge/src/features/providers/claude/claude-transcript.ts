import { readFile } from 'node:fs/promises';

/**
 * Reads the latest rendered assistant message from a Claude Code JSONL transcript.
 *
 * Claude Code may omit `last_assistant_message` from Stop hook input. A transcript writes each
 * content block of one response as its own line sharing `message.id`, so the text blocks of the
 * newest assistant message are collected and joined, skipping hidden entries
 * (based on Plannotator's `extractLastRenderedMessage`).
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
  const entries = raw.split('\n').map(parseEntry);
  let targetMessageId: string | undefined;
  const parts: string[] = [];
  for (let index = entries.length - 1; index >= 0; index -= 1) {
    const entry = entries[index];
    if (entry === undefined || !isRenderedAssistant(entry)) continue;
    const texts = textBlocks(entry);
    if (targetMessageId === undefined) {
      if (texts.length === 0) continue;
      targetMessageId = messageId(entry) ?? `line-${index}`;
    } else if (messageId(entry) !== targetMessageId) {
      break;
    }
    parts.unshift(...texts);
  }
  return parts.length === 0 ? undefined : parts.join('\n');
}

type Entry = Record<string, unknown>;

function parseEntry(line: string): Entry | undefined {
  if (line.trim() === '') return undefined;
  try {
    const value: unknown = JSON.parse(line);
    return isRecord(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

function isRenderedAssistant(entry: Entry): boolean {
  if (entry['type'] !== 'assistant' || !isRecord(entry['message'])) return false;
  const visibility = entry['visibility'] ?? entry['message']['visibility'];
  return !(
    typeof visibility === 'string' &&
    ['llm_only', 'assistant_only', 'hidden'].includes(visibility.trim().toLowerCase())
  );
}

function messageId(entry: Entry): string | undefined {
  const message = entry['message'] as Entry;
  const id = message['id'] ?? entry['id'];
  return typeof id === 'string' ? id : undefined;
}

function textBlocks(entry: Entry): string[] {
  const content = (entry['message'] as Entry)['content'];
  if (typeof content === 'string') return content.trim() === '' ? [] : [content];
  if (!Array.isArray(content)) return [];
  return content.flatMap((block) =>
    isRecord(block) &&
    block['type'] === 'text' &&
    typeof block['text'] === 'string' &&
    block['text'].trim() !== ''
      ? [block['text']]
      : [],
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
