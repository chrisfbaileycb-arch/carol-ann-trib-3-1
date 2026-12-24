import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TULSA, localPicks, matchPicks } from './localPicks';

const names = (query: string) => matchPicks(TULSA, query).map((p) => p.name);

describe('local picks', () => {
  it('has complete, sourced and unique entries', () => {
    expect(new Set(TULSA.map((p) => p.name)).size).toBe(TULSA.length);
    for (const p of TULSA) {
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

  describe('what the app shows', () => {
    const [first] = TULSA;
    const original = first.checkedOn;
    beforeEach(() => { first.checkedOn = '2027-01-05'; });
    afterEach(() => { first.checkedOn = original; });

    it('hides every place no person has checked', () => {
      const shown = localPicks('', 'Tulsa');
      expect(shown).toContain(first);
      expect(shown).toEqual(TULSA.filter((p) => p.checkedOn));
      first.checkedOn = undefined;
      expect(localPicks('', 'Tulsa')).not.toContain(first);
    });

    it('only covers its own town', () => {
      expect(localPicks('cake', 'tulsa, OK')).toContain(first);
      expect(localPicks('cake', 'Dallas')).toEqual([]);
      expect(localPicks('cake', '')).toEqual([]);
    });
  });
});
