import { describe, expect, it } from 'vitest';

import { selectHookProvider } from './provider-registry.js';

describe('공급자 선택', () => {
  it('플래그가 없으면 Codex를 선택한다', () => {
    const { provider, rest } = selectHookProvider(['hook', 'install', '--dry-run']);
    expect(provider.id).toBe('codex');
    expect(rest).toEqual(['hook', 'install', '--dry-run']);
  });

  it('--claude가 있으면 Claude를 선택하고 플래그를 제거한다', () => {
    const { provider, rest } = selectHookProvider(['hook', 'stop', '--claude']);
    expect(provider.id).toBe('claude');
    expect(rest).toEqual(['hook', 'stop']);
  });

  it('같은 플래그를 두 번 넘기면 오류를 낸다', () => {
    expect(() => selectHookProvider(['hook', 'install', '--claude', '--claude'])).toThrow(
      'only once',
    );
  });
});
