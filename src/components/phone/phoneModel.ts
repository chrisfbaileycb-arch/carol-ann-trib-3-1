import type { PersonaId } from '@/data/personas';
import { WORKFLOW_AGENT_OPTIONS } from '@/data/workflowTypes';
import type { PacerAutonomyMode, WorkflowWorkspaceState } from '@/data/workflowTypes';

export const PHONE_TABS = ['Today', 'Pacers', 'Find', 'Tools'] as const;
export type PhoneTab = (typeof PHONE_TABS)[number];

export interface PhonePacer {
  id: string;
  name: string;
  job: string;
  defaultPersona: PersonaId;
  starters: string[];
  autonomy?: PacerAutonomyMode;
}

const PLAIN: Record<string, Pick<PhonePacer, 'job' | 'defaultPersona' | 'starters'>> = {
  'carol-anchor': { job: 'Plans your day', defaultPersona: 'warm', starters: ['Help me plan today', 'What should I do first?'] },
  archivist: { job: 'Research and explanations', defaultPersona: 'wise', starters: ['Explain something to me', 'Help me compare two choices'] },
  muse: { job: 'Letters, cards and ideas', defaultPersona: 'playful', starters: ['Write a birthday note', 'Help me reply to a message'] },
  keeper: { job: 'Home, bookings and calls', defaultPersona: 'calm', starters: ['Prepare me for a phone call', 'Make a checklist for home'] },
  coach: { job: 'Habits and gentle nudges', defaultPersona: 'upbeat', starters: ['Suggest a small goal for today', 'Help me start something'] },
  scout: { job: 'Places, products and websites', defaultPersona: 'direct', starters: ['Help me choose what to buy', 'What should I ask a plumber?'] },
};

/** The built-in pacers show before sign-in; the account's own list replaces them afterwards. */
export function phonePacers(state: WorkflowWorkspaceState | null): PhonePacer[] {
  const source: ReadonlyArray<{ id: string; name: string; role: string; autonomyMode?: PacerAutonomyMode }> =
    state?.pacers ?? WORKFLOW_AGENT_OPTIONS;
  return source.map((p) => ({
    id: p.id,
    name: p.name,
    autonomy: p.autonomyMode,
    ...(PLAIN[p.id] ?? { job: p.role, defaultPersona: 'warm', starters: [] }),
  }));
}

export interface PhonePrefs {
  size: 'normal' | 'large' | 'larger';
  colors: 'auto' | 'light' | 'dark';
  speak: boolean;
  town: string;
  personas: Record<string, PersonaId>;
}

const PREFS_KEY = 'carol_phone_prefs';
const DEFAULT_PREFS: PhonePrefs = { size: 'normal', colors: 'auto', speak: false, town: '', personas: {} };

export function loadPrefs(): PhonePrefs {
  try {
    return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePrefs(prefs: PhonePrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // storage unavailable: the choice lasts until the app closes
  }
}

export interface FindLink {
  group: 'Local and small' | 'Standard';
  title: string;
  detail: string;
  url: string;
}

export const mapsUrl = (q: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;

/** Real searches on public sites. The app does not make up, rank or rate results. */
export function findLinks(query: string, town: string): FindLink[] {
  const what = query.trim();
  if (!what) return [];
  const near = town.trim() ? `${what} near ${town.trim()}` : `${what} near me`;
  return [
    { group: 'Local and small', title: 'Independent places nearby', detail: 'Google Maps, asking for independent, locally owned', url: mapsUrl(`independent locally owned ${near}`) },
    { group: 'Local and small', title: 'Small makers', detail: 'Etsy, for things rather than services', url: `https://www.etsy.com/search?q=${encodeURIComponent(what)}` },
    { group: 'Standard', title: 'Everything nearby', detail: 'Google Maps, chains included', url: mapsUrl(near) },
    { group: 'Standard', title: 'Compare big stores', detail: 'Google Shopping', url: `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(what)}` },
  ];
}

/** Accepts "example.com" as typed by a person and returns a full web address, or null. */
export function toWebAddress(raw: string): string | null {
  const text = raw.trim();
  if (!text || /\s/.test(text)) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    return /^https?:$/.test(url.protocol) && url.hostname.includes('.') ? url.toString() : null;
  } catch {
    return null;
  }
}

/** What to tell the person when a request fails. */
export const problem = (err: unknown) =>
  err instanceof Error && err.message && !/fetch|network|load failed/i.test(err.message)
    ? err.message
    : "That didn't go through. Check your connection and try again.";
