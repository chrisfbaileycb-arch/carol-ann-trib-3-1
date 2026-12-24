import { describe, it, expect } from 'vitest';
import { TAB_IDS, tabFromSearch } from './AgentRoutingContext';

describe('tabFromSearch', () => {
  it.each(TAB_IDS)('opens the %s tab from its link', (id) => {
    expect(tabFromSearch(`?tab=${id}&agent=x`)).toBe(id);
  });

  it.each(['', '?tab=', '?tab=nope', '?tab=canvas&agent=carol-anchor'])('falls back to the Desk for "%s"', (search) => {
    expect(tabFromSearch(search)).toBe('chat');
  });
});
