import React from 'react';
import { Volume2, Square, Sparkles } from 'lucide-react';
import {
  EMOJI_3D_CATALOG,
  VOICE_PERSONAS,
  getEmoji3DPreset,
  getVoicePersona,
} from '@/lib/personaIdentity';
import { speakAsPersona, stopSpeakingPersona, useVoicePlayback } from '@/lib/voiceSpeaker';
import { Emoji3DAvatar } from './Emoji3DAvatar';

export interface PersonaIdentityPickerProps {
  /** Unique speaker id used to animate the preview 3D emoji when testing voices */
  speakerId: string;
  personaName: string;
  emoji3dId: string;
  voiceName: string;
  onChangeEmoji3d: (emoji3dId: string) => void;
  onChangeVoice: (voiceName: string) => void;
  isLight?: boolean;
  compact?: boolean;
}

/**
 * Shared 3D Emoji & Voice Persona picker used by both Pacers and Agents.
 * Includes live voice preview that animates the sculpted 3D emoji in real time.
 */
export const PersonaIdentityPicker: React.FC<PersonaIdentityPickerProps> = ({
  speakerId,
  personaName,
  emoji3dId,
  voiceName,
  onChangeEmoji3d,
  onChangeVoice,
  isLight = true,
  compact = false,
}) => {
  const playback = useVoicePlayback();
  const previewSpeakerId = `preview:${speakerId}`;
  const isSpeaking =
    playback.speakerId === previewSpeakerId && playback.status !== 'idle';

  const currentEmoji = getEmoji3DPreset(emoji3dId);
  const currentVoice = getVoicePersona(voiceName);

  const handlePreview = () => {
    if (isSpeaking) {
      stopSpeakingPersona();
      return;
    }
    const greeting = `Hi, I am ${personaName || currentEmoji.label}. ${currentVoice.previewLine}`;
    void speakAsPersona({
      speakerId: previewSpeakerId,
      text: greeting,
      voiceName: currentVoice.name,
      voiceStyle: currentVoice.stylePrompt,
    });
  };

  return (
    <div
      className={`rounded-xl border p-3 space-y-3 ${
        isLight
          ? 'bg-stone-50/90 border-stone-200 text-stone-900'
          : 'bg-white/[0.03] border-white/10 text-white'
      }`}
    >
      {/* Live Preview Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Emoji3DAvatar
            emoji3dId={currentEmoji.id}
            size={compact ? 40 : 48}
            speaking={isSpeaking}
            onClick={handlePreview}
            title={`Click to hear ${personaName || currentEmoji.label} (${currentVoice.name})`}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold">
              <Sparkles className="w-3 h-3 text-amber-500 shrink-0" />
              <span className="truncate">{currentEmoji.label}</span>
              <span className="opacity-40">·</span>
              <span className="text-amber-600 dark:text-amber-400 truncate">
                {currentVoice.name}
              </span>
            </div>
            <div
              className={`text-[10px] truncate ${
                isLight ? 'text-stone-500' : 'text-stone-400'
              }`}
            >
              {currentVoice.timbre} · {currentVoice.description}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handlePreview}
          className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
            isSpeaking
              ? 'bg-amber-600 text-white border-amber-500'
              : isLight
                ? 'bg-white hover:bg-amber-50 text-stone-800 border-stone-200'
                : 'bg-white/10 hover:bg-white/15 text-stone-100 border-white/15'
          }`}
        >
          {isSpeaking ? (
            <>
              <Square className="w-3 h-3 fill-current" />
              Stop
            </>
          ) : (
            <>
              <Volume2 className="w-3.5 h-3.5 text-amber-500" />
              Test Voice
            </>
          )}
        </button>
      </div>

      {/* 3D Emoji Selector Grid */}
      <div>
        <div
          className={`text-[10px] font-semibold uppercase tracking-wider mb-1.5 ${
            isLight ? 'text-stone-500' : 'text-stone-400'
          }`}
        >
          3D Emoji Avatar
        </div>
        <div
          className={`grid gap-1.5 ${
            compact ? 'grid-cols-6' : 'grid-cols-6 sm:grid-cols-8'
          }`}
        >
          {EMOJI_3D_CATALOG.map((item) => {
            const selected = item.id === currentEmoji.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeEmoji3d(item.id)}
                title={item.label}
                aria-label={`Select 3D emoji ${item.label}`}
                aria-pressed={selected}
                className={`flex items-center justify-center p-1 rounded-xl border transition-all ${
                  selected
                    ? isLight
                      ? 'bg-amber-50 border-amber-500 ring-1 ring-amber-400/50'
                      : 'bg-amber-500/20 border-amber-400 ring-1 ring-amber-400/40'
                    : isLight
                      ? 'bg-white/70 border-stone-200/80 hover:border-stone-300'
                      : 'bg-white/[0.02] border-white/10 hover:border-white/25'
                }`}
              >
                <Emoji3DAvatar
                  preset={item}
                  size={compact ? 28 : 32}
                  interactive={false}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Voice Selector */}
      <div>
        <div
          className={`text-[10px] font-semibold uppercase tracking-wider mb-1.5 ${
            isLight ? 'text-stone-500' : 'text-stone-400'
          }`}
        >
          Voice Persona ({VOICE_PERSONAS.length} Gemini Voices)
        </div>
        <select
          value={currentVoice.name}
          onChange={(e) => {
            const nextVoice = e.target.value;
            onChangeVoice(nextVoice);
          }}
          aria-label="Select Voice Persona"
          className={`w-full rounded-lg border px-2.5 py-2 text-xs outline-none ${
            isLight
              ? 'bg-white border-stone-200 text-stone-900 focus:border-amber-500'
              : 'bg-black/40 border-white/15 text-stone-100 focus:border-amber-400'
          }`}
        >
          {VOICE_PERSONAS.map((v) => (
            <option key={v.name} value={v.name}>
              {v.name} — {v.timbre} ({v.gender})
            </option>
          ))}
        </select>
      </div>
    </div>
  );
};

export default PersonaIdentityPicker;
