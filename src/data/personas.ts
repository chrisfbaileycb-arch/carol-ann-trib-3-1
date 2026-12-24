/**
 * A pacer is the job. A persona is the personality.
 * Any persona works with any pacer, and it only changes how a reply sounds:
 * never the facts, the permissions or what the pacer is allowed to do.
 */
export const PERSONA_IDS = ['warm', 'playful', 'direct', 'calm', 'wise', 'upbeat'] as const;
export type PersonaId = (typeof PERSONA_IDS)[number];

export interface Persona {
  id: PersonaId;
  name: string;
  summary: string;
  /** Added to the pacer's instructions on the server. */
  style: string;
  voiceName: string;
  flower: { petals: number; length: number; width: number; petal: string; centre: string };
}

export const PERSONAS: Persona[] = [
  {
    id: 'warm',
    name: 'Warm',
    summary: 'Gentle and steady',
    style: 'Warm, gentle and steady. Kind without being sugary.',
    voiceName: 'Aoede',
    flower: { petals: 8, length: 15, width: 10, petal: '#d6336c', centre: '#ffd43b' },
  },
  {
    id: 'playful',
    name: 'Playful',
    summary: 'Light, a bit cheeky',
    style: 'Light-hearted and a little cheeky. Drop the humour completely for health, money or bad news.',
    voiceName: 'Puck',
    flower: { petals: 12, length: 14, width: 6, petal: '#f08c00', centre: '#7a2e00' },
  },
  {
    id: 'direct',
    name: 'Direct',
    summary: 'Short and clear',
    style: 'Short and plain. Lead with the answer, skip small talk, one or two sentences where possible.',
    voiceName: 'Kore',
    flower: { petals: 4, length: 15, width: 13, petal: '#c92a2a', centre: '#2a0c1a' },
  },
  {
    id: 'calm',
    name: 'Calm',
    summary: 'Slow and quiet',
    style: 'Slow, quiet and unhurried. One thing at a time, with no pressure.',
    voiceName: 'Charon',
    flower: { petals: 5, length: 15, width: 11, petal: '#4c6ef5', centre: '#ffe066' },
  },
  {
    id: 'wise',
    name: 'Wise',
    summary: 'Thoughtful, gives context',
    style: 'Thoughtful. Give the reason behind the advice and what else is worth weighing, briefly.',
    voiceName: 'Gacrux',
    flower: { petals: 6, length: 17, width: 8, petal: '#7b3fa0', centre: '#ffd43b' },
  },
  {
    id: 'upbeat',
    name: 'Upbeat',
    summary: 'Bright, encouraging',
    style: 'Bright and encouraging. Notice real progress; never exaggerate it.',
    voiceName: 'Zephyr',
    flower: { petals: 16, length: 17, width: 4.5, petal: '#e8b400', centre: '#8a4b00' },
  },
];

export const personaById = (id: string | undefined): Persona =>
  PERSONAS.find((p) => p.id === id) ?? PERSONAS[0];
