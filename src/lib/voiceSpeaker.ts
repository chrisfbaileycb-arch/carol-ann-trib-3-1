import { useEffect, useState } from 'react';
import { apiFetch } from './apiClient';
import { getVoicePersona } from './personaIdentity';

export interface VoicePlaybackState {
  speakerId: string | null;
  status: 'idle' | 'loading' | 'speaking';
  voiceName: string | null;
  engine: 'gemini' | 'browser' | null;
}

type Listener = (state: VoicePlaybackState) => void;

let currentState: VoicePlaybackState = {
  speakerId: null,
  status: 'idle',
  voiceName: null,
  engine: null,
};

let activeAudioEl: HTMLAudioElement | null = null;
let fallbackEndTimer: ReturnType<typeof setTimeout> | null = null;
let requestNonce = 0;

const listeners = new Set<Listener>();

function emit(next: VoicePlaybackState) {
  currentState = next;
  listeners.forEach((fn) => fn(currentState));
}

export function getVoicePlaybackState(): VoicePlaybackState {
  return currentState;
}

export function subscribeVoicePlayback(listener: Listener): () => void {
  listeners.add(listener);
  listener(currentState);
  return () => {
    listeners.delete(listener);
  };
}

export function useVoicePlayback(): VoicePlaybackState {
  const [state, setState] = useState<VoicePlaybackState>(currentState);
  useEffect(() => subscribeVoicePlayback(setState), []);
  return state;
}

export function stopSpeakingPersona() {
  requestNonce += 1;
  if (fallbackEndTimer) {
    clearTimeout(fallbackEndTimer);
    fallbackEndTimer = null;
  }
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.src = '';
    } catch {
      // ignore audio stop error
    }
    activeAudioEl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore synthesis cancel error
    }
  }
  if (currentState.status !== 'idle') {
    emit({ speakerId: null, status: 'idle', voiceName: null, engine: null });
  }
}

function cleanSpeechText(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' code snippet ')
    .replace(/[*_`#>~]+/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 650);
}

function speakWithBrowserFallback(
  text: string,
  speakerId: string,
  voiceName: string,
  nonce: number,
): Promise<void> {
  return new Promise((resolve) => {
    const persona = getVoicePersona(voiceName);

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      // Still animate briefly so user sees expressive 3D emoji response feedback even in headless environments
      emit({ speakerId, status: 'speaking', voiceName: persona.name, engine: 'browser' });
      fallbackEndTimer = setTimeout(() => {
        if (requestNonce === nonce) {
          emit({ speakerId: null, status: 'idle', voiceName: null, engine: null });
        }
        resolve();
      }, Math.min(2600, Math.max(900, text.length * 35)));
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.pitch = persona.pitch;
      utterance.rate = persona.rate;

      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0) {
        for (const hint of persona.speechSynthMatch) {
          const match = voices.find((v) => v.name.toLowerCase().includes(hint.toLowerCase()));
          if (match) {
            utterance.voice = match;
            break;
          }
        }
      }

      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        if (fallbackEndTimer) {
          clearTimeout(fallbackEndTimer);
          fallbackEndTimer = null;
        }
        if (requestNonce === nonce) {
          emit({ speakerId: null, status: 'idle', voiceName: null, engine: null });
        }
        resolve();
      };

      utterance.onstart = () => {
        if (requestNonce === nonce) {
          emit({ speakerId, status: 'speaking', voiceName: persona.name, engine: 'browser' });
        }
      };
      utterance.onend = finish;
      utterance.onerror = finish;

      // Immediately enter speaking state for responsive 3D emoji lip-sync
      emit({ speakerId, status: 'speaking', voiceName: persona.name, engine: 'browser' });
      window.speechSynthesis.speak(utterance);

      // Safety cap so headless browsers without audio devices never stall in 'speaking'
      const estimatedMs = Math.min(20000, Math.max(1800, text.length * 75));
      fallbackEndTimer = setTimeout(finish, estimatedMs);
    } catch {
      emit({ speakerId: null, status: 'idle', voiceName: null, engine: null });
      resolve();
    }
  });
}

export async function speakAsPersona(options: {
  speakerId: string;
  text: string;
  voiceName?: string | null;
  voiceStyle?: string | null;
  /** If true and this exact speakerId is already speaking, stops playback instead of restarting */
  toggle?: boolean;
}): Promise<void> {
  const { speakerId, voiceStyle, toggle = false } = options;
  if (toggle && currentState.speakerId === speakerId && currentState.status !== 'idle') {
    stopSpeakingPersona();
    return;
  }

  const text = cleanSpeechText(options.text);
  if (!text) return;

  stopSpeakingPersona();
  const nonce = ++requestNonce;
  const persona = getVoicePersona(options.voiceName);

  emit({ speakerId, status: 'loading', voiceName: persona.name, engine: 'gemini' });

  // 1. Try high-fidelity Gemini TTS first (uses authenticated /api/gemini/tts)
  try {
    const res = await apiFetch('/api/gemini/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        voiceName: persona.name,
        voiceStyle: voiceStyle || persona.stylePrompt,
      }),
    });

    if (requestNonce !== nonce) return;

    if (res.ok) {
      const data = (await res.json()) as { audio?: string; mimeType?: string; available?: boolean };
      if (data.audio && data.available !== false) {
        const mime = data.mimeType || 'audio/wav';
        const audio = new Audio(`data:${mime};base64,${data.audio}`);
        activeAudioEl = audio;

        await new Promise<void>((resolve) => {
          const done = () => {
            if (activeAudioEl === audio) activeAudioEl = null;
            if (requestNonce === nonce) {
              emit({ speakerId: null, status: 'idle', voiceName: null, engine: null });
            }
            resolve();
          };
          audio.onplay = () => {
            if (requestNonce === nonce) {
              emit({ speakerId, status: 'speaking', voiceName: persona.name, engine: 'gemini' });
            }
          };
          audio.onended = done;
          audio.onerror = done;
          audio.play().catch(() => {
            done();
          });
        });
        return;
      }
    }
  } catch {
    // Gracefully fall through to instant browser SpeechSynthesis tuned to persona voice
  }

  if (requestNonce !== nonce) return;
  await speakWithBrowserFallback(text, speakerId, persona.name, nonce);
}
