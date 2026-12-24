import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Send,
  Cpu,
  ShieldOff,
  Play,
  Loader2,
  Volume2,
  VolumeX,
  Square,
  Mic,
  MicOff,
  Sparkles,
} from 'lucide-react';
import type { PacerChatMessage, PacerProfile, WorkflowRoutine } from '@/data/workflowTypes';
import { resolvePacerPersonaIdentity } from '@/lib/personaIdentity';
import { speakAsPersona, stopSpeakingPersona, useVoicePlayback } from '@/lib/voiceSpeaker';
import { Emoji3DAvatar } from '@/components/common/Emoji3DAvatar';
import { PersonaIdentityPicker } from '@/components/common/PersonaIdentityPicker';

interface RoutinePacerChatDrawerProps {
  open: boolean;
  isLight: boolean;
  routine: WorkflowRoutine | null;
  pacer: PacerProfile | null;
  messages: PacerChatMessage[];
  onClose: () => void;
  onSendMessage: (targetId: string, message: string) => Promise<void>;
  onRunRoutine?: (routine: WorkflowRoutine) => Promise<void>;
  onUpdatePacer?: (
    id: string,
    patch: { voiceName?: string; voiceStyle?: string; emoji3dId?: string },
  ) => Promise<void>;
}

const ROUTINE_STARTER_PROMPTS = [
  'Walk me through your current workflow steps and what you watch for.',
  'Summarize what happened on your last run or what you will do next.',
  'How would you handle calling a local restaurant or salon if they ask for a deposit?',
];

const DIRECT_PACER_STARTER_PROMPTS = [
  'What workflows and skills are currently assigned to your Cloud Computer?',
  'Give me a quick status check and recommend the highest-leverage next step.',
  'How do you enforce zero payment access if a vendor requests a card or deposit?',
];

export const RoutinePacerChatDrawer: React.FC<RoutinePacerChatDrawerProps> = ({
  open,
  isLight,
  routine,
  pacer,
  messages,
  onClose,
  onSendMessage,
  onRunRoutine,
  onUpdatePacer,
}) => {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [showIdentityPicker, setShowIdentityPicker] = useState(false);
  const [listening, setListening] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const lastSpokenMsgIdRef = useRef<string | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const playback = useVoicePlayback();

  const resolvedIdentity = resolvePacerPersonaIdentity({
    id: pacer?.id,
    agentId: pacer?.archetypeId || routine?.botId,
    name: routine?.pacerName || pacer?.name,
    emoji3dId: routine?.pacerEmoji3dId || pacer?.emoji3dId,
    voiceName: routine?.pacerVoiceName || pacer?.voiceName,
  });

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    } else {
      setShowIdentityPicker(false);
      stopSpeakingPersona();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
        setListening(false);
      }
    }
  }, [open, messages.length]);

  // Auto-speak incoming Pacer replies when autoSpeak is enabled
  useEffect(() => {
    if (!open || !autoSpeak || (!routine && !pacer) || messages.length === 0) return;
    const latest = messages[messages.length - 1];
    if (latest.role !== 'pacer' || lastSpokenMsgIdRef.current === latest.id) return;
    lastSpokenMsgIdRef.current = latest.id;
    const voice = latest.pacerVoiceName || resolvedIdentity.voice.name;
    void speakAsPersona({
      speakerId: `pacer-msg:${latest.id}`,
      text: latest.content,
      voiceName: voice,
      voiceStyle: pacer?.voiceStyle || resolvedIdentity.voice.stylePrompt,
    });
  }, [open, autoSpeak, messages, routine, pacer, resolvedIdentity.voice.name, resolvedIdentity.voice.stylePrompt]);

  if (!open || (!routine && !pacer)) return null;

  const targetId = routine ? routine.id : pacer!.id;
  const pacerName = routine?.pacerName || pacer?.name || 'Pacer';
  const starterPrompts = routine ? ROUTINE_STARTER_PROMPTS : DIRECT_PACER_STARTER_PROMPTS;
  const vm = pacer?.cloudComputer;
  const pacerSpeakerPrefix = `pacer-msg:`;
  const isPacerSpeaking =
    playback.status !== 'idle' &&
    (playback.speakerId === `pacer-header:${pacer?.id || targetId}` ||
      (playback.speakerId?.startsWith(pacerSpeakerPrefix) &&
        messages.some((m) => `pacer-msg:${m.id}` === playback.speakerId)));

  const handleSend = async (textToSend?: string) => {
    const content = (textToSend ?? draft).trim();
    if (!content || sending) return;
    setError(null);
    setSending(true);
    if (!textToSend) setDraft('');
    try {
      await onSendMessage(targetId, content);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Pacer.');
    } finally {
      setSending(false);
    }
  };

  const handleSpeakIntro = () => {
    const speakerId = `pacer-header:${pacer?.id || targetId}`;
    void speakAsPersona({
      speakerId,
      text: `Hello, I am ${pacerName}. ${resolvedIdentity.voice.previewLine}`,
      voiceName: resolvedIdentity.voice.name,
      voiceStyle: pacer?.voiceStyle || resolvedIdentity.voice.stylePrompt,
      toggle: true,
    });
  };

  const handleToggleMic = () => {
    if (listening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
      setListening(false);
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError('Voice microphone dictation is unavailable in this browser. Type below and click any Pacer message to hear it.');
      return;
    }

    try {
      stopSpeakingPersona();
      const rec = new SpeechRec();
      rec.lang = 'en-US';
      rec.interimResults = false;
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          setDraft((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      rec.onerror = () => {
        setListening(false);
        recognitionRef.current = null;
      };
      rec.onend = () => {
        setListening(false);
        recognitionRef.current = null;
      };
      recognitionRef.current = rec;
      setListening(true);
      setError(null);
      rec.start();
    } catch {
      setListening(false);
      setError('Could not start voice dictation.');
    }
  };

  const drawerContent = (
    <div
      className="fixed inset-0 z-[90] flex justify-end bg-black/50 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`flex h-full w-full max-w-lg flex-col border-l shadow-2xl ${
          isLight
            ? 'border-rose-200/80 bg-[#FFFDFC] text-slate-900'
            : 'border-white/12 bg-[#12131A] text-white'
        }`}
      >
        {/* Header with Sculpted 3D Emoji & Voice Controls */}
        <div
          className={`shrink-0 border-b px-5 py-4 space-y-2.5 ${
            isLight ? 'border-slate-200/80 bg-white/95' : 'border-white/10 bg-white/[0.02]'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Emoji3DAvatar
                preset={resolvedIdentity.emoji3d}
                size={46}
                speaking={isPacerSpeaking}
                listening={listening}
                thinking={sending}
                onClick={handleSpeakIntro}
                title={`Click to hear ${pacerName} (${resolvedIdentity.voice.name})`}
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-sm font-semibold truncate">
                    {pacerName}
                  </h2>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-mono font-semibold ${
                      isLight
                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                        : 'bg-amber-500/15 text-amber-300 border border-amber-400/30'
                    }`}
                  >
                    {resolvedIdentity.voice.name}
                  </span>
                </div>
                <p className={`mt-0.5 text-xs truncate ${isLight ? 'text-slate-500' : 'text-white/55'}`}>
                  {routine ? routine.name : `Direct Pacer Channel · ${pacer?.role || 'Action Pacer'}`}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setAutoSpeak((v) => !v)}
                className={`rounded-lg border p-1.5 transition ${
                  autoSpeak
                    ? isLight
                      ? 'border-amber-300 bg-amber-50 text-amber-700'
                      : 'border-amber-400/40 bg-amber-500/15 text-amber-300'
                    : isLight
                      ? 'border-slate-200 text-slate-400 hover:bg-slate-100'
                      : 'border-white/12 text-white/45 hover:bg-white/10'
                }`}
                title={autoSpeak ? 'Auto-speak Pacer replies: ON' : 'Auto-speak Pacer replies: OFF'}
                aria-label="Toggle auto-speak Pacer replies"
              >
                {autoSpeak ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              </button>
              {pacer && onUpdatePacer && (
                <button
                  type="button"
                  onClick={() => setShowIdentityPicker((v) => !v)}
                  className={`flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                    showIdentityPicker
                      ? 'border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                      : isLight
                        ? 'border-slate-200 text-slate-700 hover:bg-slate-50'
                        : 'border-white/12 text-white/80 hover:bg-white/10'
                  }`}
                  title="Customize Pacer 3D Emoji & Voice"
                >
                  <Sparkles className="h-3 w-3 text-amber-500" />
                  <span>Voice &amp; 3D</span>
                </button>
              )}
              {routine && onRunRoutine && (
                <button
                  type="button"
                  onClick={() => void onRunRoutine(routine)}
                  className="flex items-center gap-1 rounded-lg m-gradient-bg px-2.5 py-1.5 text-[11px] font-semibold text-white"
                >
                  <Play className="h-3 w-3" /> Run
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className={`rounded-lg p-1.5 transition ${
                  isLight ? 'text-slate-500 hover:bg-slate-100' : 'text-white/60 hover:bg-white/10'
                }`}
                aria-label="Close Pacer chat"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Isolated Cloud Computer + Voice Timbre + Payment Lock Metadata */}
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] font-mono">
            {vm && (
              <span className={`flex items-center gap-1 ${isLight ? 'text-slate-600' : 'text-white/65'}`}>
                <Cpu className="h-3 w-3 text-[var(--m-accent)]" />
                {vm.instanceId} ({vm.region})
              </span>
            )}
            <span className={isLight ? 'text-slate-500' : 'text-white/55'}>
              {resolvedIdentity.emoji3d.label} · {resolvedIdentity.voice.timbre}
            </span>
            <span className="flex items-center gap-1 text-amber-600 dark:text-amber-300">
              <ShieldOff className="h-3 w-3" />
              No Payment Access
            </span>
          </div>

          {/* Inline 3D Emoji & Voice Customizer */}
          {showIdentityPicker && pacer && onUpdatePacer && (
            <div className="pt-1">
              <PersonaIdentityPicker
                speakerId={pacer.id}
                personaName={pacerName}
                emoji3dId={resolvedIdentity.emoji3d.id}
                voiceName={resolvedIdentity.voice.name}
                isLight={isLight}
                compact
                onChangeEmoji3d={(nextEmoji) => {
                  void onUpdatePacer(pacer.id, { emoji3dId: nextEmoji });
                }}
                onChangeVoice={(nextVoice) => {
                  void onUpdatePacer(pacer.id, { voiceName: nextVoice });
                }}
              />
            </div>
          )}
        </div>

        {/* Messages */}
        <div className="m-scroll flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {messages.length === 0 ? (
            <div className="space-y-4 py-6">
              <div
                className={`rounded-xl border p-4 text-xs leading-relaxed flex items-start gap-3.5 ${
                  isLight ? 'border-slate-200 bg-slate-50/75 text-slate-600' : 'border-white/10 bg-white/[0.03] text-white/70'
                }`}
              >
                <Emoji3DAvatar
                  preset={resolvedIdentity.emoji3d}
                  size={52}
                  speaking={isPacerSpeaking}
                  listening={listening}
                  onClick={handleSpeakIntro}
                />
                <div className="space-y-1.5 min-w-0">
                  <p className="font-semibold text-sm text-inherit">
                    Talk or type directly with {pacerName}.
                  </p>
                  <p>
                    Speaking with voice <strong>{resolvedIdentity.voice.name}</strong> ({resolvedIdentity.voice.timbre}) from isolated Cloud Computer ({vm?.instanceId || 'dedicated VM'}). Tap the 3D emoji anytime to hear {pacerName}.
                  </p>
                </div>
              </div>
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider opacity-55">
                  Quick Prompts
                </p>
                {starterPrompts.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void handleSend(q)}
                    disabled={sending}
                    className={`block w-full rounded-lg border px-3 py-2 text-left text-xs transition ${
                      isLight
                        ? 'border-slate-200 bg-white text-slate-700 hover:border-[var(--m-accent)]'
                        : 'border-white/10 bg-white/[0.03] text-white/80 hover:bg-white/10'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => {
              const isUser = m.role === 'user';
              const msgSpeakerId = `pacer-msg:${m.id}`;
              const isMsgSpeaking =
                playback.speakerId === msgSpeakerId && playback.status !== 'idle';
              const msgEmojiId = m.pacerEmoji3dId || resolvedIdentity.emoji3d.id;
              const msgVoice = m.pacerVoiceName || resolvedIdentity.voice.name;

              return (
                <div key={m.id} className={`flex items-end gap-2 ${isUser ? 'justify-end' : 'justify-start'}`}>
                  {!isUser && (
                    <Emoji3DAvatar
                      emoji3dId={msgEmojiId}
                      size={32}
                      speaking={isMsgSpeaking}
                      onClick={() =>
                        void speakAsPersona({
                          speakerId: msgSpeakerId,
                          text: m.content,
                          voiceName: msgVoice,
                          voiceStyle: pacer?.voiceStyle || resolvedIdentity.voice.stylePrompt,
                          toggle: true,
                        })
                      }
                      title={`Listen to ${m.pacerName} (${msgVoice})`}
                    />
                  )}
                  <div className={`flex flex-col max-w-[84%] ${isUser ? 'items-end' : 'items-start'}`}>
                    <div className="mb-1 flex items-center gap-2 text-[10.5px] font-mono opacity-60">
                      <span>
                        {isUser ? 'You' : `${m.pacerName} · ${msgVoice}`} ·{' '}
                        {new Date(m.createdAt).toLocaleTimeString()}
                      </span>
                      {!isUser && (
                        <button
                          type="button"
                          onClick={() =>
                            void speakAsPersona({
                              speakerId: msgSpeakerId,
                              text: m.content,
                              voiceName: msgVoice,
                              voiceStyle: pacer?.voiceStyle || resolvedIdentity.voice.stylePrompt,
                              toggle: true,
                            })
                          }
                          className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-sans font-medium transition ${
                            isMsgSpeaking
                              ? 'bg-amber-500 text-white'
                              : isLight
                                ? 'bg-slate-100 text-slate-700 hover:bg-amber-50'
                                : 'bg-white/10 text-white/80 hover:bg-white/20'
                          }`}
                          title={isMsgSpeaking ? 'Stop speaking' : `Read aloud in ${msgVoice} voice`}
                        >
                          {isMsgSpeaking ? (
                            <>
                              <Square className="h-2.5 w-2.5 fill-current" /> Stop
                            </>
                          ) : (
                            <>
                              <Volume2 className="h-2.5 w-2.5" /> Speak
                            </>
                          )}
                        </button>
                      )}
                    </div>
                    <div
                      className={`whitespace-pre-wrap rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        isUser
                          ? 'm-gradient-bg text-white'
                          : isLight
                            ? 'border border-slate-200 bg-white text-slate-800'
                            : 'border border-white/10 bg-white/[0.06] text-white/90'
                      }`}
                    >
                      {m.content}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          {sending && (
            <div className="flex items-center gap-2.5 text-xs opacity-75">
              <Emoji3DAvatar preset={resolvedIdentity.emoji3d} size={28} thinking />
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>{pacerName} is preparing a reply ({resolvedIdentity.voice.name})…</span>
            </div>
          )}
          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
              {error}
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Input Bar with Voice Mic */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className={`shrink-0 border-t px-4 py-3 flex items-center gap-2 ${
            isLight ? 'border-slate-200 bg-white' : 'border-white/10 bg-zinc-950/75'
          }`}
        >
          <button
            type="button"
            onClick={handleToggleMic}
            className={`flex items-center justify-center rounded-lg border p-2 transition ${
              listening
                ? 'border-emerald-500 bg-emerald-500 text-white'
                : isLight
                  ? 'border-slate-200 bg-slate-50 text-slate-700 hover:border-amber-400'
                  : 'border-white/12 bg-white/[0.05] text-white/80 hover:bg-white/10'
            }`}
            title={listening ? 'Stop voice dictation' : `Speak to ${pacerName}`}
            aria-label={listening ? 'Stop listening' : `Speak to ${pacerName}`}
          >
            {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
          </button>
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={
              listening
                ? `Listening… speak to ${pacerName}`
                : `Message or talk to ${pacerName} (${resolvedIdentity.voice.name})…`
            }
            className={`flex-1 rounded-lg border px-3 py-2 text-xs focus:outline-none ${
              isLight
                ? 'border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-[var(--m-accent)]'
                : 'border-white/12 bg-zinc-900 text-white placeholder:text-white/40 focus:border-[var(--m-accent-soft)]'
            }`}
          />
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            className="flex items-center gap-1.5 rounded-lg m-gradient-bg px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-45"
            aria-label="Send message to Pacer"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(drawerContent, document.body) : drawerContent;
};
