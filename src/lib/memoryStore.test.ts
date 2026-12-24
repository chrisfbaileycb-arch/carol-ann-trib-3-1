import { describe, it, expect } from 'vitest';
import { isFakeMemory, isFakeMessage } from './memoryStore';

describe('demo data filters', () => {
  it("never discards a person's own words", () => {
    for (const content of ['Ava has volleyball on Tuesday', 'Allergic to whey', 'Buy protein bars']) {
      expect(isFakeMemory({ id: 'mem_k3j2h1_x9', content, tags: ['volleyball', 'whey'] })).toBe(false);
    }
    expect(isFakeMessage({ id: 'msg_u_k3j2h1', content: 'He fabricated the invoice' })).toBe(false);
  });

  it('still removes shipped demo records by id', () => {
    expect(isFakeMemory({ id: 'seed_1', content: 'x' })).toBe(true);
    expect(isFakeMemory({ id: 'mem_4', content: 'x' })).toBe(true);
    expect(isFakeMessage({ id: 'msg_seed_2', content: 'x' })).toBe(true);
    expect(isFakeMessage({ id: 'msg_welcome', content: 'x' })).toBe(true);
  });
});
