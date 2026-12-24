import { AGENT_PRESETS, toneByKey, type AgentCategory, type AgentSkin } from '@/data/agents';
import { SEED_AGENT_MEMORIES } from '@/data/bestSkillsAgents';
import {
  normalizeVoiceName,
  pickFreshPersonaDefaults,
  resolveAgentPersonaIdentity,
} from '@/lib/personaIdentity';
import { speakAsPersona } from '@/lib/voiceSpeaker';

/**
 * Device-local store for the Agent Studio.
 * Every agent has an isolated workflow memory keyed by its own id — subjects never mix.
 * Everything here is the operator's to clear or delete (see AGENT_DISCLAIMER).
 */

export interface AgentConfig {
  id: string;
  name: string;
  role: string;
  subject: string;
  category: AgentCategory;
  blurb: string;
  starters: string[];
  skin: AgentSkin;
  /** Sculpted 3D emoji preset id from EMOJI_3D_CATALOG */
  emoji3dId?: string;
  caution?: string;
  toneKey: string;
  /** Extra personality instructions typed by the operator. */
  toneNote: string;
  voiceKey: string;
  custom: boolean;
  disclaimerAccepted: boolean;
  enabled: boolean;
  createdAt: string;
}

export interface AgentMemoryEntry {
  id: string;
  agentId: string;
  content: string;
  createdAt: string;
}

export interface AgentMessage {
  id: string;
  agentId: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

const AGENTS_KEY = 'carol.ann.agents.v1';
const MEM_KEY = 'carol.ann.agents.memory.v1';
const THREAD_KEY = 'carol.ann.agents.threads.v1';
const AI_KEY = 'carol.ann.ai.settings.v1';
export const AGENTS_UPDATED_EVENT = 'carol:agents-updated';

export const newId = (p: string) => `${p}_${Math.random().toString(36).slice(2, 9)}`;

/** Auto-detected IANA time zone for the current device. */
export const detectTimeZone = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
};

/** Current UTC offset label, e.g. "GMT-5". */
export const timeZoneLabel = (): string => {
  const offset = -new Date().getTimezoneOffset() / 60;
  const sign = offset >= 0 ? '+' : '−';
  return `GMT${sign}${Math.abs(offset) % 1 === 0 ? Math.abs(offset) : Math.abs(offset).toFixed(1)}`;
};

const read = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked — stay silent, this layer is best-effort */
  }
};

const emitAgentsUpdated = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(AGENTS_UPDATED_EVENT));
  }
};

const fromPreset = (id: string): AgentConfig | null => {
  const p = AGENT_PRESETS.find((a) => a.id === id);
  if (!p) return null;
  const identity = resolveAgentPersonaIdentity({
    id: p.id,
    name: p.name,
    category: p.category,
    emoji3dId: p.emoji3dId,
    geminiVoice: p.geminiVoice,
  });
  return {
    ...p,
    emoji3dId: identity.emoji3d.id,
    toneKey: p.category === 'work' ? 'teacher' : p.category === 'wellness' ? 'hype' : p.category === 'design' ? 'creative' : 'friendly',
    toneNote: '',
    voiceKey: identity.voice.name,
    custom: false,
    disclaimerAccepted: false,
    enabled: true,
    createdAt: new Date().toISOString(),
  };
};

/** All agents: presets (with any operator edits applied) plus custom ones. */
export const loadAgents = (): AgentConfig[] => {
  const stored = read<AgentConfig[]>(AGENTS_KEY, []);
  const byId = new Map(stored.map((a) => [a.id, a]));
  const presets = AGENT_PRESETS.map((p) => {
    const saved = byId.get(p.id);
    byId.delete(p.id);
    const base = fromPreset(p.id)!;
    if (!saved) return base;
    // Migrate legacy 'female-warm' placeholder so each preset retains its distinct voice
    const resolvedVoice =
      saved.voiceKey && saved.voiceKey !== 'female-warm'
        ? normalizeVoiceName(saved.voiceKey)
        : base.voiceKey;
    return {
      ...base,
      ...saved,
      skin: saved.skin ?? base.skin,
      emoji3dId: saved.emoji3dId ?? base.emoji3dId,
      voiceKey: resolvedVoice,
      custom: false,
    };
  });
  const customs = [...byId.values()]
    .filter((a) => a.custom !== false)
    .map((a) => {
      const identity = resolveAgentPersonaIdentity({
        id: a.id,
        name: a.name,
        category: a.category,
        emoji3dId: a.emoji3dId,
        voiceKey: a.voiceKey,
      });
      return {
        ...a,
        emoji3dId: a.emoji3dId || identity.emoji3d.id,
        voiceKey: a.voiceKey && a.voiceKey !== 'female-warm' ? normalizeVoiceName(a.voiceKey) : identity.voice.name,
      };
    });
  return [...presets, ...customs];
};

export const saveAgents = (agents: AgentConfig[]) => {
  write(AGENTS_KEY, agents);
  emitAgentsUpdated();
};

/** Returns any saved custom 3D emoji / voice identity override for a single agent */
export const getAgentIdentityOverride = (
  agentId: string,
): { emoji3dId?: string; voiceName?: string } | null => {
  const stored = read<AgentConfig[]>(AGENTS_KEY, []);
  const hit = stored.find((a) => a.id === agentId);
  if (!hit) return null;
  return {
    emoji3dId: hit.emoji3dId,
    voiceName:
      hit.voiceKey && hit.voiceKey !== 'female-warm'
        ? normalizeVoiceName(hit.voiceKey)
        : undefined,
  };
};

/** Persists a customized 3D Emoji and/or Gemini Voice for any preset or custom agent */
export const updateAgentIdentity = (
  agentId: string,
  patch: { emoji3dId?: string; voiceName?: string },
): AgentConfig | null => {
  const all = loadAgents();
  let updated: AgentConfig | null = null;
  const next = all.map((a) => {
    if (a.id !== agentId) return a;
    updated = {
      ...a,
      emoji3dId: patch.emoji3dId ?? a.emoji3dId,
      voiceKey: patch.voiceName ? normalizeVoiceName(patch.voiceName) : a.voiceKey,
    };
    return updated;
  });
  if (updated) {
    saveAgents(next);
  }
  return updated;
};

export const blankAgent = (): AgentConfig => {
  const existing = loadAgents();
  const id = newId('agent');
  const fresh = pickFreshPersonaDefaults(
    existing.map((a) => a.emoji3dId || '').filter(Boolean),
    existing.map((a) => a.voiceKey || '').filter(Boolean),
    id,
  );
  return {
    id,
    name: '',
    role: '',
    subject: '',
    category: 'custom',
    blurb: '',
    starters: [],
    skin: { body: ['#A78BFA', '#22D3EE'], hat: '#0F172A', prop: 'hat' },
    emoji3dId: fresh.emoji3dId,
    toneKey: 'friendly',
    toneNote: '',
    voiceKey: fresh.voiceName,
    custom: true,
    disclaimerAccepted: false,
    enabled: true,
    createdAt: new Date().toISOString(),
  };
};

/* ---------------- per-agent workflow memory (isolated by agent id) ------------- */

export const loadMemory = (agentId: string): AgentMemoryEntry[] => {
  const all = read<AgentMemoryEntry[]>(MEM_KEY, []);
  const existing = all.filter((m) => m.agentId === agentId);
  if (existing.length > 0) return existing;

  // Check if there are seed memories from best-skills or defaults
  const seeds = SEED_AGENT_MEMORIES.filter((s) => s.agentId === agentId);
  if (seeds.length > 0) {
    const seeded: AgentMemoryEntry[] = seeds.map((s) => ({
      id: newId('am_seed'),
      agentId,
      content: s.content,
      createdAt: new Date().toISOString(),
    }));
    write(MEM_KEY, [...seeded, ...all]);
    return seeded;
  }
  return [];
};

export const addMemory = (agentId: string, content: string): AgentMemoryEntry[] => {
  const all = read<AgentMemoryEntry[]>(MEM_KEY, []);
  const entry: AgentMemoryEntry = { id: newId('am'), agentId, content: content.trim(), createdAt: new Date().toISOString() };
  const next = [entry, ...all].slice(0, 500);
  write(MEM_KEY, next);
  return next.filter((m) => m.agentId === agentId);
};

export const removeMemory = (agentId: string, id: string): AgentMemoryEntry[] => {
  const next = read<AgentMemoryEntry[]>(MEM_KEY, []).filter((m) => m.id !== id);
  write(MEM_KEY, next);
  return next.filter((m) => m.agentId === agentId);
};

export const clearMemory = (agentId: string): AgentMemoryEntry[] => {
  const next = read<AgentMemoryEntry[]>(MEM_KEY, []).filter((m) => m.agentId !== agentId);
  write(MEM_KEY, next);
  return [];
};

/* ---------------- per-agent chat thread ------------- */

export const loadThread = (agentId: string): AgentMessage[] =>
  read<AgentMessage[]>(THREAD_KEY, []).filter((m) => m.agentId === agentId);

export const appendThread = (agentId: string, role: 'user' | 'assistant', content: string): AgentMessage[] => {
  const all = read<AgentMessage[]>(THREAD_KEY, []);
  const msg: AgentMessage = { id: newId('at'), agentId, role, content, createdAt: new Date().toISOString() };
  const next = [...all, msg].slice(-400);
  write(THREAD_KEY, next);
  return next.filter((m) => m.agentId === agentId);
};

export const clearThread = (agentId: string): AgentMessage[] => {
  const next = read<AgentMessage[]>(THREAD_KEY, []).filter((m) => m.agentId !== agentId);
  write(THREAD_KEY, next);
  return [];
};

/** Full wipe of one agent's footprint (used by "Delete agent"). */
export const purgeAgent = (agentId: string) => {
  write(MEM_KEY, read<AgentMemoryEntry[]>(MEM_KEY, []).filter((m) => m.agentId !== agentId));
  write(THREAD_KEY, read<AgentMessage[]>(THREAD_KEY, []).filter((m) => m.agentId !== agentId));
};

/* ---------------- global AI settings (left rail of the hub) ------------- */

export interface AISettings {
  model: string;
  creativity: number;
  replyLength: 'short' | 'balanced' | 'deep';
  useMemory: boolean;
  speakReplies: boolean;
  autoTimeZone: boolean;
  timeZone: string;
  sandboxOpen: boolean;
  confirmBeforeSubmit: boolean;
  /** Bright white + sage canvas with purple lining (welcome default). */
  brightCanvas: boolean;
}

export const MODEL_OPTIONS = [
  { key: 'google/gemini-3-flash-preview', label: 'Gemini 3 Flash', hint: 'balanced default' },
  { key: 'google/gemini-3.1-pro-preview', label: 'Gemini 3.1 Pro', hint: 'deep reasoning' },
  { key: 'gpt-5.4-mini', label: 'GPT-5.4 mini', hint: 'fast + capable' },
  { key: 'anthropic/claude-sonnet-4.6', label: 'Claude Sonnet 4.6', hint: 'long form' },
];

export const defaultAISettings = (): AISettings => ({
  model: MODEL_OPTIONS[0].key,
  creativity: 0.7,
  replyLength: 'balanced',
  useMemory: true,
  speakReplies: false,
  autoTimeZone: true,
  timeZone: detectTimeZone(),
  sandboxOpen: true,
  confirmBeforeSubmit: true,
  brightCanvas: false,
});

/** Push (or remove) the bright canvas class on the document root. */
export const applyBrightCanvas = (on: boolean) => {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('m-bright', on);
};


export const loadAISettings = (): AISettings => {
  const s = read<Partial<AISettings>>(AI_KEY, {});
  const base = defaultAISettings();
  const merged = { ...base, ...s };
  // Auto time zone always re-detects on load so travel is handled silently.
  if (merged.autoTimeZone) merged.timeZone = detectTimeZone();
  return merged;
};

export const saveAISettings = (s: AISettings) => write(AI_KEY, s);

/** Build the system-side context string for one agent (memory stays scoped). */
export const buildAgentContext = (agent: AgentConfig, memory: AgentMemoryEntry[]): string =>
  memory.slice(0, 12).map((m) => `- ${m.content}`).join('\n') || '';

/** Speak a reply using Gemini TTS with client SpeechSynthesis fallback. */
export const speak = async (text: string, voiceKey: string, speakerId = 'agent-speech') => {
  if (!voiceKey || voiceKey.toLowerCase() === 'silent' || typeof window === 'undefined') return;
  await speakAsPersona({
    speakerId,
    text,
    voiceName: voiceKey,
  });
};

export const tonePromptFor = (agent: AgentConfig): string =>
  [toneByKey(agent.toneKey).prompt, agent.toneNote.trim()].filter(Boolean).join(' ');
