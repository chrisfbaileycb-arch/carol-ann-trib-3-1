export interface Emoji3DPreset {
  id: string;
  emoji: string;
  label: string;
  category: 'pacer' | 'executive' | 'creative' | 'technical' | 'wellness' | 'guardian';
  /** 3D glossy sphere lighting palette: [topHighlight, midBody, deepShadow] */
  palette: [string, string, string];
  /** Specular rim glow hex color */
  rimColor: string;
  /** Default expression mood */
  mood: 'warm' | 'sharp' | 'playful' | 'calm' | 'bold' | 'curious';
}

export interface VoicePersona {
  /** Canonical Gemini TTS / Live voice name */
  name: string;
  /** Lowercase key for backward compatibility with agentStore */
  key: string;
  label: string;
  gender: 'female' | 'male' | 'neutral';
  timbre: string;
  description: string;
  /** Natural speaking style guidance sent to Gemini TTS */
  stylePrompt: string;
  /** Sample line spoken when user clicks Preview Voice */
  previewLine: string;
  /** Web SpeechSynthesis fallback voice name hints */
  speechSynthMatch: string[];
  pitch: number;
  rate: number;
}

export const EMOJI_3D_CATALOG: Emoji3DPreset[] = [
  {
    id: 'radiant-star',
    emoji: '✨',
    label: 'Radiant Star',
    category: 'executive',
    palette: ['#F9E2B6', '#C6955C', '#6E4A24'],
    rimColor: '#FFE8B8',
    mood: 'warm',
  },
  {
    id: 'owl-archivist',
    emoji: '🦉',
    label: 'Wise Owl',
    category: 'pacer',
    palette: ['#D8D2F8', '#7B6EC6', '#3B3175'],
    rimColor: '#C5BCFF',
    mood: 'calm',
  },
  {
    id: 'muse-palette',
    emoji: '🎨',
    label: 'Muse Palette',
    category: 'creative',
    palette: ['#F9CBE2', '#D9649D', '#73234B'],
    rimColor: '#FFB7DA',
    mood: 'playful',
  },
  {
    id: 'keeper-shield',
    emoji: '🛡️',
    label: 'Guardian Shield',
    category: 'guardian',
    palette: ['#BFEFE0', '#3BA88C', '#165848'],
    rimColor: '#9AF5DC',
    mood: 'calm',
  },
  {
    id: 'coach-bolt',
    emoji: '⚡',
    label: 'Coach Volt',
    category: 'wellness',
    palette: ['#FFE2A8', '#E58D2E', '#7A3E0A'],
    rimColor: '#FFD685',
    mood: 'bold',
  },
  {
    id: 'cyber-bot',
    emoji: '🤖',
    label: 'Cyber Bot',
    category: 'technical',
    palette: ['#BFE4FF', '#3A85D6', '#163B70'],
    rimColor: '#9FD4FF',
    mood: 'sharp',
  },
  {
    id: 'compass-scout',
    emoji: '🧭',
    label: 'Compass Scout',
    category: 'pacer',
    palette: ['#BCEFF5', '#2E9BB2', '#124D5C'],
    rimColor: '#9BEAF5',
    mood: 'curious',
  },
  {
    id: 'rocket-pacer',
    emoji: '🚀',
    label: 'Rocket Pacer',
    category: 'pacer',
    palette: ['#FFD0C2', '#E05B3C', '#782211'],
    rimColor: '#FFB59E',
    mood: 'bold',
  },
  {
    id: 'clever-fox',
    emoji: '🦊',
    label: 'Clever Fox',
    category: 'executive',
    palette: ['#FFD9B8', '#DC7432', '#70300E'],
    rimColor: '#FFC491',
    mood: 'sharp',
  },
  {
    id: 'oracle-orb',
    emoji: '🔮',
    label: 'Oracle Orb',
    category: 'creative',
    palette: ['#E9C7FF', '#9B56D9', '#4A1F7A'],
    rimColor: '#DEB0FF',
    mood: 'curious',
  },
  {
    id: 'brain-spark',
    emoji: '🧠',
    label: 'Brain Spark',
    category: 'technical',
    palette: ['#F9C8D9', '#CF5582', '#6B1F3C'],
    rimColor: '#FFAEC9',
    mood: 'sharp',
  },
  {
    id: 'concierge-bell',
    emoji: '🛎️',
    label: 'Concierge Bell',
    category: 'executive',
    palette: ['#FDE6A6', '#CFA034', '#6E500E'],
    rimColor: '#FFDF80',
    mood: 'warm',
  },
  {
    id: 'luminous-butterfly',
    emoji: '🦋',
    label: 'Luminous Butterfly',
    category: 'creative',
    palette: ['#C2E6FF', '#4D8EE0', '#1B4480'],
    rimColor: '#A8DAFF',
    mood: 'playful',
  },
  {
    id: 'busy-bee',
    emoji: '🐝',
    label: 'Busy Bee',
    category: 'pacer',
    palette: ['#FFF0A8', '#D9A726', '#6E500B'],
    rimColor: '#FFE875',
    mood: 'playful',
  },
  {
    id: 'calm-panda',
    emoji: '🐼',
    label: 'Calm Panda',
    category: 'wellness',
    palette: ['#DDE8E2', '#648F7E', '#2A4A3E'],
    rimColor: '#C5DED2',
    mood: 'calm',
  },
  {
    id: 'bold-lion',
    emoji: '🦁',
    label: 'Bold Lion',
    category: 'executive',
    palette: ['#FFE0A3', '#D48324', '#6E3D08'],
    rimColor: '#FFD17A',
    mood: 'bold',
  },
  {
    id: 'velvet-cat',
    emoji: '🐱',
    label: 'Velvet Cat',
    category: 'creative',
    palette: ['#F7D6C8', '#C97B63', '#693424'],
    rimColor: '#F5C2AD',
    mood: 'warm',
  },
  {
    id: 'mythic-spark',
    emoji: '🦄',
    label: 'Mythic Spark',
    category: 'creative',
    palette: ['#F5D0FA', '#B862D6', '#5A2173'],
    rimColor: '#F0B8FA',
    mood: 'playful',
  },
  {
    id: 'multi-octo',
    emoji: '🐙',
    label: 'Multi-Task Octo',
    category: 'technical',
    palette: ['#FFC7CE', '#DC4F66', '#6E1929'],
    rimColor: '#FFA8B5',
    mood: 'curious',
  },
  {
    id: 'audio-dj',
    emoji: '🎧',
    label: 'Studio Audio',
    category: 'creative',
    palette: ['#C9D8FF', '#5373D9', '#203378'],
    rimColor: '#AFC5FF',
    mood: 'sharp',
  },
  {
    id: 'zen-lotus',
    emoji: '🪷',
    label: 'Zen Lotus',
    category: 'wellness',
    palette: ['#FCD3E6', '#D46D9E', '#6B2648'],
    rimColor: '#FFB8D9',
    mood: 'calm',
  },
  {
    id: 'briefcase-pro',
    emoji: '💼',
    label: 'Executive Brief',
    category: 'executive',
    palette: ['#D4DFEB', '#5A7696', '#25374D'],
    rimColor: '#BDD0E5',
    mood: 'sharp',
  },
  {
    id: 'target-bullseye',
    emoji: '🎯',
    label: 'Precision Target',
    category: 'pacer',
    palette: ['#FFC8C2', '#D94841', '#6E1B18'],
    rimColor: '#FFA8A0',
    mood: 'bold',
  },
  {
    id: 'emerald-sprout',
    emoji: '🌿',
    label: 'Growth Sprout',
    category: 'wellness',
    palette: ['#C8F2CB', '#4AA65B', '#1C5728'],
    rimColor: '#A8F0AE',
    mood: 'calm',
  },
];

export const VOICE_PERSONAS: VoicePersona[] = [
  {
    name: 'Aoede',
    key: 'aoede',
    label: 'Aoede',
    gender: 'female',
    timbre: 'Warm & Melodic',
    description: 'Calm, refined executive warmth with natural cadence.',
    stylePrompt: 'Warm, calm, poised executive anchor with gentle clarity.',
    previewLine: 'Hello! I am ready to guide your day with calm focus.',
    speechSynthMatch: ['Samantha', 'Victoria', 'Karen', 'Google US English', 'Aria'],
    pitch: 1.03,
    rate: 0.96,
  },
  {
    name: 'Kore',
    key: 'kore',
    label: 'Kore',
    gender: 'female',
    timbre: 'Crisp & Precise',
    description: 'Clear, structured intelligence for memory and analysis.',
    stylePrompt: 'Crisp, structured, articulate and reassuring.',
    previewLine: 'Everything is indexed, verified, and ready whenever you need it.',
    speechSynthMatch: ['Zira', 'Moira', 'Tessa', 'Google UK English Female'],
    pitch: 1.07,
    rate: 1.01,
  },
  {
    name: 'Puck',
    key: 'puck',
    label: 'Puck',
    gender: 'neutral',
    timbre: 'Lively & Expressive',
    description: 'Inventive, playful spark built for creative brainstorming.',
    stylePrompt: 'Lively, expressive, upbeat and imaginative.',
    previewLine: 'Ooh, I have three fresh angles we can test right away!',
    speechSynthMatch: ['Alex', 'Fred', 'Google UK English Male', 'Jenny'],
    pitch: 1.14,
    rate: 1.06,
  },
  {
    name: 'Charon',
    key: 'charon',
    label: 'Charon',
    gender: 'male',
    timbre: 'Deep & Grounded',
    description: 'Steady, composed gravitas for systems and protection.',
    stylePrompt: 'Deep, grounded, steady and reassuringly composed.',
    previewLine: 'Perimeter checked. All systems are locked in and running smoothly.',
    speechSynthMatch: ['Daniel', 'Tom', 'Google UK English Male', 'David'],
    pitch: 0.84,
    rate: 0.93,
  },
  {
    name: 'Fenrir',
    key: 'fenrir',
    label: 'Fenrir',
    gender: 'male',
    timbre: 'Driven & Bold',
    description: 'High-energy momentum built for coaching and action.',
    stylePrompt: 'Energetic, bold, encouraging coach with punchy cadence.',
    previewLine: 'Let us lock in the plan and crush today’s milestones!',
    speechSynthMatch: ['Aaron', 'Gordon', 'Arthur', 'Guy'],
    pitch: 0.93,
    rate: 1.08,
  },
  {
    name: 'Zephyr',
    key: 'zephyr',
    label: 'Zephyr',
    gender: 'neutral',
    timbre: 'Breezy & Modern',
    description: 'Light, swift conversational flow for scouting and briefings.',
    stylePrompt: 'Breezy, modern, quick-witted and friendly.',
    previewLine: 'Fresh signal coming in—here is what matters most right now.',
    speechSynthMatch: ['Allison', 'Ava', 'Siri', 'Google US English'],
    pitch: 1.09,
    rate: 1.04,
  },
  {
    name: 'Orus',
    key: 'orus',
    label: 'Orus',
    gender: 'male',
    timbre: 'Architectural & Clear',
    description: 'Measured technical precision for engineering and operations.',
    stylePrompt: 'Measured, precise, confident systems architect.',
    previewLine: 'Architecture verified. Every component is synced and ready to ship.',
    speechSynthMatch: ['Oliver', 'Ralph', 'Mark', 'Daniel'],
    pitch: 0.9,
    rate: 0.99,
  },
  {
    name: 'Leda',
    key: 'leda',
    label: 'Leda',
    gender: 'female',
    timbre: 'Velvet & Empathetic',
    description: 'Gentle, attentive voice ideal for wellness and hospitality.',
    stylePrompt: 'Soft, empathetic, unhurried and welcoming.',
    previewLine: 'Take a breath—I have handled the details so you can focus.',
    speechSynthMatch: ['Serena', 'Fiona', 'Martha', 'Samantha'],
    pitch: 1.01,
    rate: 0.92,
  },
  {
    name: 'Callirrhoe',
    key: 'callirrhoe',
    label: 'Callirrhoe',
    gender: 'female',
    timbre: 'Bright & Diplomatic',
    description: 'Polished executive presence for outreach and negotiations.',
    stylePrompt: 'Bright, diplomatic, persuasive and polished.',
    previewLine: 'I have drafted a clear, warm reply ready for your approval.',
    speechSynthMatch: ['Kate', 'Susan', 'Stephanie', 'Victoria'],
    pitch: 1.05,
    rate: 0.98,
  },
  {
    name: 'Autonoe',
    key: 'autonoe',
    label: 'Autonoe',
    gender: 'female',
    timbre: 'Insightful & Resonant',
    description: 'Thoughtful analytical voice for strategy and research.',
    stylePrompt: 'Thoughtful, resonant, insightful strategist.',
    previewLine: 'Looking at the trend data, one clear opportunity stands out.',
    speechSynthMatch: ['Nicky', 'Karen', 'Moira', 'Zira'],
    pitch: 0.98,
    rate: 0.96,
  },
  {
    name: 'Erinome',
    key: 'erinome',
    label: 'Erinome',
    gender: 'female',
    timbre: 'Crisp & Editorial',
    description: 'Articulate storytelling cadence for content and publishing.',
    stylePrompt: 'Editorial, articulate, crisp and engaging.',
    previewLine: 'Your draft is tightened, punchy, and ready to publish.',
    speechSynthMatch: ['Tessa', 'Allison', 'Victoria', 'Samantha'],
    pitch: 1.06,
    rate: 1.02,
  },
  {
    name: 'Gacrux',
    key: 'gacrux',
    label: 'Gacrux',
    gender: 'male',
    timbre: 'Seasoned & Executive',
    description: 'Authoritative boardroom tone for finance and leadership.',
    stylePrompt: 'Seasoned, calm executive authority with clarity.',
    previewLine: 'Numbers are reconciled and cash flow projections look solid.',
    speechSynthMatch: ['Bruce', 'Daniel', 'Alex', 'David'],
    pitch: 0.87,
    rate: 0.95,
  },
  {
    name: 'Laomedeia',
    key: 'laomedeia',
    label: 'Laomedeia',
    gender: 'female',
    timbre: 'Sparkling & Agile',
    description: 'Vibrant pace for launches, growth campaigns, and events.',
    stylePrompt: 'Vibrant, enthusiastic, agile and clear.',
    previewLine: 'Launch checklist is green across the board—ready when you are!',
    speechSynthMatch: ['Ava', 'Samantha', 'Jenny', 'Google US English'],
    pitch: 1.11,
    rate: 1.05,
  },
  {
    name: 'Sulafat',
    key: 'sulafat',
    label: 'Sulafat',
    gender: 'neutral',
    timbre: 'Warm & Steady',
    description: 'Balanced conversational partner for daily routines and check-ins.',
    stylePrompt: 'Warm, steady, conversational and supportive.',
    previewLine: 'Your routine is right on track. Want to review the next step?',
    speechSynthMatch: ['Alex', 'Samantha', 'Karen', 'Google US English'],
    pitch: 0.99,
    rate: 0.97,
  },
];

export const VALID_GEMINI_VOICE_NAMES = new Set(VOICE_PERSONAS.map((v) => v.name));

/** Legacy voice keys / aliases mapped safely onto canonical Gemini TTS voices */
const LEGACY_VOICE_MAP: Record<string, string> = {
  pegasus: 'Orus',
  'female-warm': 'Aoede',
  'female-crisp': 'Kore',
  'male-calm': 'Charon',
  'male-energetic': 'Fenrir',
  'neutral-bright': 'Zephyr',
};

export function normalizeVoiceName(voice?: string | null): string {
  if (!voice) return 'Aoede';
  const trimmed = voice.trim();
  if (!trimmed) return 'Aoede';
  const direct = VOICE_PERSONAS.find(
    (v) => v.name.toLowerCase() === trimmed.toLowerCase() || v.key === trimmed.toLowerCase(),
  );
  if (direct) return direct.name;
  const legacy = LEGACY_VOICE_MAP[trimmed.toLowerCase()];
  if (legacy) return legacy;
  return 'Aoede';
}

export function getVoicePersona(voiceOrKey?: string | null): VoicePersona {
  const canonical = normalizeVoiceName(voiceOrKey);
  return VOICE_PERSONAS.find((v) => v.name === canonical) || VOICE_PERSONAS[0];
}

export function getEmoji3DPreset(idOrEmoji?: string | null): Emoji3DPreset {
  if (!idOrEmoji) return EMOJI_3D_CATALOG[0];
  const lower = idOrEmoji.trim().toLowerCase();
  const byId = EMOJI_3D_CATALOG.find((e) => e.id === lower || e.emoji === idOrEmoji.trim());
  return byId || EMOJI_3D_CATALOG[0];
}

/** Deterministic FNV-1a 32-bit hash for stable persona assignment across 100+ agents & pacers */
export function stableHash(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Curated default 3D Emoji + Voice map for Core Agents and Default Pacers */
export const CORE_PERSONA_DEFAULTS: Record<string, { emoji3dId: string; voiceName: string }> = {
  'carol-anchor': { emoji3dId: 'radiant-star', voiceName: 'Aoede' },
  clara: { emoji3dId: 'radiant-star', voiceName: 'Aoede' },
  archivist: { emoji3dId: 'owl-archivist', voiceName: 'Kore' },
  muse: { emoji3dId: 'muse-palette', voiceName: 'Puck' },
  keeper: { emoji3dId: 'keeper-shield', voiceName: 'Charon' },
  coach: { emoji3dId: 'coach-bolt', voiceName: 'Fenrir' },
  architect: { emoji3dId: 'cyber-bot', voiceName: 'Orus' },
  scout: { emoji3dId: 'compass-scout', voiceName: 'Zephyr' },
  'pacer-carol-anchor': { emoji3dId: 'radiant-star', voiceName: 'Aoede' },
  'pacer-archivist': { emoji3dId: 'owl-archivist', voiceName: 'Kore' },
  'pacer-muse': { emoji3dId: 'muse-palette', voiceName: 'Puck' },
  'pacer-keeper': { emoji3dId: 'keeper-shield', voiceName: 'Charon' },
  'pacer-coach': { emoji3dId: 'coach-bolt', voiceName: 'Fenrir' },
};

const CATEGORY_EMOJI_POOLS: Record<string, string[]> = {
  Executive: ['radiant-star', 'concierge-bell', 'briefcase-pro', 'bold-lion', 'clever-fox'],
  Engineering: ['cyber-bot', 'brain-spark', 'multi-octo', 'rocket-pacer', 'target-bullseye'],
  Design: ['muse-palette', 'luminous-butterfly', 'mythic-spark', 'oracle-orb', 'velvet-cat'],
  Marketing: ['laomedeia' in {} ? 'rocket-pacer' : 'rocket-pacer', 'busy-bee', 'audio-dj', 'clever-fox', 'target-bullseye'],
  Product: ['compass-scout', 'target-bullseye', 'brain-spark', 'rocket-pacer', 'owl-archivist'],
  Operations: ['keeper-shield', 'busy-bee', 'briefcase-pro', 'concierge-bell', 'multi-octo'],
  Finance: ['briefcase-pro', 'bold-lion', 'keeper-shield', 'owl-archivist', 'target-bullseye'],
  Wellness: ['coach-bolt', 'calm-panda', 'zen-lotus', 'emerald-sprout', 'luminous-butterfly'],
  Sales: ['bold-lion', 'clever-fox', 'rocket-pacer', 'concierge-bell', 'target-bullseye'],
  Security: ['keeper-shield', 'cyber-bot', 'owl-archivist', 'target-bullseye', 'brain-spark'],
};

export interface ResolvedPersonaIdentity {
  emoji3d: Emoji3DPreset;
  voice: VoicePersona;
}

export function resolveAgentPersonaIdentity(agent: {
  id: string;
  name?: string;
  category?: string;
  emoji3dId?: string | null;
  geminiVoice?: string | null;
  voiceKey?: string | null;
  voiceName?: string | null;
}): ResolvedPersonaIdentity {
  const core = CORE_PERSONA_DEFAULTS[agent.id];
  const h = stableHash(`${agent.id}:${agent.name || ''}`);

  // 1. Resolve 3D Emoji
  let emoji3dId = agent.emoji3dId || core?.emoji3dId;
  if (!emoji3dId) {
    const pool = (agent.category && CATEGORY_EMOJI_POOLS[agent.category]) || null;
    if (pool && pool.length > 0) {
      emoji3dId = pool[h % pool.length];
    } else {
      emoji3dId = EMOJI_3D_CATALOG[h % EMOJI_3D_CATALOG.length].id;
    }
  }
  const emoji3d = getEmoji3DPreset(emoji3dId);

  // 2. Resolve Voice
  // Ignore legacy 'female-warm' placeholder unless it's explicitly carol-anchor
  const rawVoiceCandidate =
    agent.voiceName ||
    (agent.voiceKey && agent.voiceKey !== 'female-warm' ? agent.voiceKey : undefined) ||
    agent.geminiVoice ||
    core?.voiceName;

  const voice = rawVoiceCandidate
    ? getVoicePersona(rawVoiceCandidate)
    : VOICE_PERSONAS[(h >>> 4) % VOICE_PERSONAS.length];

  return { emoji3d, voice };
}

export function resolvePacerPersonaIdentity(pacer: {
  id?: string;
  agentId?: string;
  name?: string;
  emoji3dId?: string | null;
  voiceName?: string | null;
}): ResolvedPersonaIdentity {
  const lookupKey =
    (pacer.id && CORE_PERSONA_DEFAULTS[pacer.id] ? pacer.id : undefined) ||
    (pacer.agentId && CORE_PERSONA_DEFAULTS[pacer.agentId] ? pacer.agentId : undefined);
  const core = lookupKey ? CORE_PERSONA_DEFAULTS[lookupKey] : undefined;
  const h = stableHash(`${pacer.id || pacer.agentId || pacer.name || 'pacer'}`);

  const emoji3d = getEmoji3DPreset(
    pacer.emoji3dId || core?.emoji3dId || EMOJI_3D_CATALOG[h % EMOJI_3D_CATALOG.length].id,
  );

  const voice = pacer.voiceName
    ? getVoicePersona(pacer.voiceName)
    : core?.voiceName
      ? getVoicePersona(core.voiceName)
      : VOICE_PERSONAS[(h >>> 3) % VOICE_PERSONAS.length];

  return { emoji3d, voice };
}

/** Picks a fresh, unused (emoji3dId, voiceName) pair for newly created Pacers or Agents */
export function pickFreshPersonaDefaults(
  existingEmojiIds: string[],
  existingVoiceNames: string[],
  seed = 'new',
): { emoji3dId: string; voiceName: string } {
  const usedEmoji = new Set(existingEmojiIds);
  const usedVoices = new Set(existingVoiceNames.map((v) => normalizeVoiceName(v)));
  const h = stableHash(`${seed}:${existingEmojiIds.length}:${existingVoiceNames.length}`);

  const availableEmojis = EMOJI_3D_CATALOG.filter((e) => !usedEmoji.has(e.id));
  const chosenEmoji =
    availableEmojis.length > 0
      ? availableEmojis[h % availableEmojis.length]
      : EMOJI_3D_CATALOG[h % EMOJI_3D_CATALOG.length];

  const availableVoices = VOICE_PERSONAS.filter((v) => !usedVoices.has(v.name));
  const chosenVoice =
    availableVoices.length > 0
      ? availableVoices[(h >>> 2) % availableVoices.length]
      : VOICE_PERSONAS[(h >>> 2) % VOICE_PERSONAS.length];

  return {
    emoji3dId: chosenEmoji.id,
    voiceName: chosenVoice.name,
  };
}
