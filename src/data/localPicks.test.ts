import { describe, expect, it } from 'vitest';
import { localPicks } from './localPicks';

const names = (query: string, town = 'Tulsa') => localPicks(query, town).map((p) => p.name);

describe('local picks', () => {
  it('has complete, sourced and unique entries', () => {
    const all = localPicks('', 'Tulsa');
    expect(new Set(all.map((p) => p.name)).size).toBe(all.length);
    for (const p of all) {
      expect(p.address, p.name).toMatch(/^\d+ .+, Tulsa, OK( 74\d{3})?$/);
      if (p.phone) expect(p.phone, p.name).toMatch(/^918-\d{3}-\d{4}$/);
      expect(new URL(p.source).protocol, p.name).toBe('https:');
      if (p.checkedOn) expect(p.checkedOn, p.name).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      for (const w of p.words) expect(w, p.name).toMatch(/^[a-z]+$/);
    }
  });

  it('puts the best match first', () => {
    expect(names('birthday cakes')).toEqual(["Ludger's Bavarian Cakery", "Merritt's Bakery, Midtown"]);
    expect(names('pharmacies')).toEqual(['Freeland Brown Pharmacy', 'Couch Pharmacy on Sheridan']);
    expect(names('where can I buy flowers')[0]).toBe("Toni's Flowers & Gifts");
    expect(names("Tally's")).toEqual(["Tally's Good Food Cafe"]);
  });

  it('shows nothing rather than a poor match', () => {
    expect(names('plumber')).toEqual([]);
    expect(names('tax help in Tulsa')).toEqual([]);
  });

  it('only covers its own town', () => {
    expect(names('cake', 'tulsa, OK').length).toBeGreaterThan(0);
    expect(names('cake', 'Dallas')).toEqual([]);
    expect(names('cake', '')).toEqual([]);
  });
});
