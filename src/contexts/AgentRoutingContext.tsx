import React, { createContext, useCallback, useContext, useState } from 'react';

export const TAB_IDS = ['chat', 'workflows', 'sandbox', 'roster', 'ledger', 'theme'] as const;
export type TabId = (typeof TAB_IDS)[number];

export interface AgentRoutingContextType {
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
}

/** Reads `?tab=`. Unknown or retired tabs, such as old `canvas` links, open the Desk. */
export function tabFromSearch(search: string): TabId {
  const requested = new URLSearchParams(search).get('tab');
  return TAB_IDS.find((id) => id === requested) ?? 'chat';
}

const AgentRoutingContext = createContext<AgentRoutingContextType | undefined>(undefined);

export const AgentRoutingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeTab, setActiveTabState] = useState<TabId>(() =>
    typeof window === 'undefined' ? 'chat' : tabFromSearch(window.location.search),
  );

  const setActiveTab = useCallback((tab: TabId) => {
    setActiveTabState(tab);
    if (typeof window !== 'undefined' && window.location.pathname === '/') {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', tab);
      window.history.replaceState(window.history.state, '', url.toString());
    }
  }, []);

  return (
    <AgentRoutingContext.Provider value={{ activeTab, setActiveTab }}>
      {children}
    </AgentRoutingContext.Provider>
  );
};

export const useAgentRouting = () => {
  const ctx = useContext(AgentRoutingContext);
  if (!ctx) {
    throw new Error('useAgentRouting must be used within an AgentRoutingProvider');
  }
  return ctx;
};
