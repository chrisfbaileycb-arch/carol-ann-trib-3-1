import { describe, expect, it } from 'vitest';
import { findLinks, phonePacers, toWebAddress } from './phoneModel';
import { WORKFLOW_AGENT_OPTIONS } from '@/data/workflowTypes';

describe('phonePacers', () => {
  it('gives every built-in pacer a plain job and starters', () => {
    const pacers = phonePacers(null);
    expect(pacers.map((p) => p.name)).toEqual(['Carol Ann', 'Archivist', 'Muse', 'Keeper', 'Coach', 'Scout']);
    for (const p of pacers) {
      expect(p.job).not.toBe(WORKFLOW_AGENT_OPTIONS.find((o) => o.id === p.id)?.role);
      expect(p.starters.length).toBeGreaterThan(0);
    }
  });
});

describe('findLinks', () => {
  it('always offers local and standard options together', () => {
    const groups = findLinks('birthday cake', 'Tulsa').map((l) => l.group);
    expect(groups).toContain('Local and small');
    expect(groups).toContain('Standard');
  });
  it('escapes what was typed and keeps the town', () => {
    for (const l of findLinks('fish & chips #1', 'Tulsa')) expect(new URL(l.url).protocol).toBe('https:');
    expect(new URL(findLinks('a&query=b', 'Tulsa')[0].url).searchParams.get('query')).toContain('a&query=b near Tulsa');
  });
  it('returns nothing for an empty search', () => expect(findLinks('  ', 'Tulsa')).toEqual([]));
});

describe('toWebAddress', () => {
  it.each([['example.com', 'https://example.com/'], [' http://a.org/x ', 'http://a.org/x']])('%s', (raw, url) => expect(toWebAddress(raw)).toBe(url));
  it.each(['', 'hello', 'two words.com', 'javascript:alert(1)', 'file:///etc/passwd'])('refuses "%s"', (raw) => expect(toWebAddress(raw)).toBeNull());
});
