import { describe, expect, it } from 'vitest';

import { selectHookProvider } from './provider-registry.js';

describe('공급자 선택', () => {
  it('플래그가 없으면 Codex를 선택한다', () => {
    const { provider, rest } = selectHookProvider(['hook', 'install', '--dry-run']);
    expect(provider.id).toBe('codex');
    expect(rest).toEqual(['hook', 'install', '--dry-run']);
  });
});
