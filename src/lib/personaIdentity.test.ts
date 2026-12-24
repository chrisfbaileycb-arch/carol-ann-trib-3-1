import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EMOJI_3D_CATALOG,
  VOICE_PERSONAS,
  VALID_GEMINI_VOICE_NAMES,
  normalizeVoiceName,
  resolveAgentPersonaIdentity,
  resolvePacerPersonaIdentity,
  pickFreshPersonaDefaults,
} from './personaIdentity.ts';
import { CORE_AGENT_PRESETS, AGENT_PRESETS } from '../data/agents.ts';
import { WORKFLOW_AGENT_OPTIONS } from '../data/workflowTypes.ts';

test('every core agent has a unique 3D emoji and a unique valid Gemini voice', () => {
  const seenEmojis = new Set<string>();
  const seenVoices = new Set<string>();

  for (const preset of CORE_AGENT_PRESETS) {
    const identity = resolveAgentPersonaIdentity({
      id: preset.id,
      name: preset.name,
      category: preset.category,
      geminiVoice: preset.geminiVoice,
    });
    assert.ok(identity.emoji3d.emoji.length > 0, `Core agent ${preset.id} missing 3D emoji`);
    assert.ok(VALID_GEMINI_VOICE_NAMES.has(identity.voice.name), `Core agent ${preset.id} invalid voice ${identity.voice.name}`);
    assert.ok(!seenEmojis.has(identity.emoji3d.id), `Duplicate core emoji ${identity.emoji3d.id} on ${preset.id}`);
    assert.ok(!seenVoices.has(identity.voice.name), `Duplicate core voice ${identity.voice.name} on ${preset.id}`);
    seenEmojis.add(identity.emoji3d.id);
    seenVoices.add(identity.voice.name);
  }
});

test('every default Pacer archetype has a unique 3D emoji and a unique valid Gemini voice', () => {
  const seenEmojis = new Set<string>();
  const seenVoices = new Set<string>();

  for (const pacer of WORKFLOW_AGENT_OPTIONS) {
    const identity = resolvePacerPersonaIdentity({
      id: `pacer-${pacer.id}`,
      agentId: pacer.id,
      name: pacer.name,
    });
    assert.ok(identity.emoji3d.emoji.length > 0, `Pacer ${pacer.id} missing 3D emoji`);
    assert.ok(VALID_GEMINI_VOICE_NAMES.has(identity.voice.name), `Pacer ${pacer.id} invalid voice ${identity.voice.name}`);
    assert.ok(!seenEmojis.has(identity.emoji3d.id), `Duplicate pacer emoji ${identity.emoji3d.id}`);
    assert.ok(!seenVoices.has(identity.voice.name), `Duplicate pacer voice ${identity.voice.name}`);
    seenEmojis.add(identity.emoji3d.id);
    seenVoices.add(identity.voice.name);
  }
});

test('all 100+ AGENT_PRESETS resolve deterministically to valid 3D emojis and Gemini voices', () => {
  assert.ok(AGENT_PRESETS.length >= 100, `Expected at least 100 agent presets, got ${AGENT_PRESETS.length}`);
  const emojiSet = new Set(EMOJI_3D_CATALOG.map((e) => e.id));

  for (const preset of AGENT_PRESETS) {
    const first = resolveAgentPersonaIdentity({
      id: preset.id,
      name: preset.name,
      category: preset.category,
      geminiVoice: preset.geminiVoice,
    });
    const second = resolveAgentPersonaIdentity({
      id: preset.id,
      name: preset.name,
      category: preset.category,
      geminiVoice: preset.geminiVoice,
    });

    assert.equal(first.emoji3d.id, second.emoji3d.id, `Non-deterministic emoji for ${preset.id}`);
    assert.equal(first.voice.name, second.voice.name, `Non-deterministic voice for ${preset.id}`);
    assert.ok(emojiSet.has(first.emoji3d.id), `Unknown emoji id ${first.emoji3d.id}`);
    assert.ok(VALID_GEMINI_VOICE_NAMES.has(first.voice.name), `Unknown voice ${first.voice.name}`);
  }
});

test('custom user overrides win over defaults for both Agents and Pacers', () => {
  const customAgent = resolveAgentPersonaIdentity({
    id: 'carol-anchor',
    emoji3dId: 'mythic-spark',
    voiceName: 'Leda',
  });
  assert.equal(customAgent.emoji3d.id, 'mythic-spark');
  assert.equal(customAgent.voice.name, 'Leda');

  const customPacer = resolvePacerPersonaIdentity({
    id: 'pacer-coach',
    agentId: 'coach',
    emoji3dId: 'calm-panda',
    voiceName: 'Gacrux',
  });
  assert.equal(customPacer.emoji3d.id, 'calm-panda');
  assert.equal(customPacer.voice.name, 'Gacrux');
});

test('legacy voice aliases normalize cleanly to valid Gemini TTS voices', () => {
  assert.equal(normalizeVoiceName('Pegasus'), 'Orus');
  assert.equal(normalizeVoiceName('female-warm'), 'Aoede');
  assert.equal(normalizeVoiceName('fenrir'), 'Fenrir');
  assert.equal(normalizeVoiceName('unknown-voice-xyz'), 'Aoede');
  assert.ok(VOICE_PERSONAS.length >= 12);
});

test('pickFreshPersonaDefaults prefers unused 3D emojis and voices for new Pacers', () => {
  const picked = pickFreshPersonaDefaults(
    ['concierge-bell', 'owl-archivist', 'muse-palette', 'keeper-shield', 'coach-bolt'],
    ['Aoede', 'Kore', 'Puck', 'Charon', 'Fenrir'],
    'Revenue Pacer',
  );
  assert.ok(!['concierge-bell', 'owl-archivist', 'muse-palette', 'keeper-shield', 'coach-bolt'].includes(picked.emoji3dId));
  assert.ok(!['Aoede', 'Kore', 'Puck', 'Charon', 'Fenrir'].includes(picked.voiceName));
});
