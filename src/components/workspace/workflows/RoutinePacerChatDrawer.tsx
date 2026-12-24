import React, { useEffect, useRef, useState } from 'react';
import { X, Send, Cpu, ShieldOff, Play, Loader2, MessageSquare } from 'lucide-react';
import type { PacerChatMessage, PacerProfile, WorkflowRoutine } from '@/data/workflowTypes';

interface RoutinePacerChatDrawerProps {
  open: boolean;
  isLight: boolean;
  routine: WorkflowRoutine | null;
  pacer: PacerProfile | null;
  messages: PacerChatMessage[];
  onClose: () => void;
  onSendMessage: (routineId: string, message: string) => Promise<void>;
  onRunRoutine: (routine: WorkflowRoutine) => Promise<void>;
}

const STARTER_PROMPTS = [
  'Walk me through your current workflow steps and what you watch for.',
  'Summarize what happened on your last run or what you will do next.',
  'How would you handle calling a local restaurant or salon if they ask for a deposit?',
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
}) => {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, messages.length]);

  if (!open || !routine) return null;

  const pacerName = routine.pacerName || pacer?.name || 'Pacer';
  const vm = pacer?.cloudComputer;

  const handleSend = async (textToSend?: string) => {
    const content = (textToSend ?? draft).trim();
    if (!content || sending) return;
    setError(null);
    setSending(true);
    if (!textToSend) setDraft('');
    try {
      await onSendMessage(routine.id, content);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Pacer.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs">
      <div
        className={`flex h-full w-full max-w-lg flex-col border-l shadow-2xl ${
          isLight
            ? 'border-rose-200/80 bg-[#FFFDFC] text-slate-900'
            : 'border-white/12 bg-[#12131A] text-white'
        }`}
      >
        {/* Header */}
        <div
          className={`shrink-0 border-b px-5 py-4 space-y-2 ${
            isLight ? 'border-slate-200/80 bg-white/90' : 'border-white/10 bg-white/[0.02]'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-[var(--m-accent)] shrink-0" />
                <h2 className="font-display text-sm font-semibold truncate">
                  Direct with {pacerName}
                </h2>
              </div>
              <p className={`mt-0.5 text-xs truncate ${isLight ? 'text-slate-500' : 'text-white/55'}`}>
                Workflow: {routine.name}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void onRunRoutine(routine)}
                className="flex items-center gap-1 rounded-lg m-gradient-bg px-2.5 py-1.5 text-[11px] font-semibold text-white"
              >
                <Play className="h-3 w-3" /> Run
              </button>
              <button
                type="button"
                onClick={onClose}
                className={`rounded-lg p-1.5 transition ${
                  isLight ? 'text-slate-500 hover:bg-slate-100' : 'text-white/60 hover:bg-white/10'
                }`}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Isolated Cloud Computer + Payment Lock Metadata */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono">
            {vm && (
              <span className={`flex items-center gap-1 ${isLight ? 'text-slate-600' : 'text-white/65'}`}>
                <Cpu className="h-3 w-3 text-[var(--m-accent)]" />
                {vm.instanceId} ({vm.region})
              </span>
            )}
            <span className="flex items-center gap-1 text-amber-600 dark:text-amber-300">
              <ShieldOff className="h-3 w-3" />
              No Payment Access
            </span>
          </div>
        </div>

        {/* Messages */}
        <div className="m-scroll flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {messages.length === 0 ? (
            <div className="space-y-4 py-6">
              <div
                className={`rounded-xl border p-4 text-xs leading-relaxed ${
                  isLight ? 'border-slate-200 bg-slate-50/75 text-slate-600' : 'border-white/10 bg-white/[0.03] text-white/70'
                }`}
              >
                <p className="font-semibold text-sm mb-1 text-inherit">
                  You&apos;re talking directly to {pacerName}.
                </p>
                <p>
                  {pacerName} runs inside its own isolated Cloud Computer ({vm?.instanceId || 'dedicated VM'}) for this workflow. Ask about its steps, guide its next run, or coordinate a local business call.
                </p>
              </div>
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider opacity-55">
                  Quick Prompts
                </p>
                {STARTER_PROMPTS.map((q) => (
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
              return (
                <div key={m.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                  <span className="mb-1 text-[10.5px] font-mono opacity-55">
                    {isUser ? 'You' : m.pacerName} · {new Date(m.createdAt).toLocaleTimeString()}
                  </span>
                  <div
                    className={`max-w-[88%] whitespace-pre-wrap rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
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
              );
            })
          )}
          {sending && (
            <div className="flex items-center gap-2 text-xs opacity-65">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>{pacerName} is responding from {vm?.instanceId || 'Cloud Computer'}…</span>
            </div>
          )}
          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
              {error}
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className={`shrink-0 border-t px-4 py-3 flex items-center gap-2 ${
            isLight ? 'border-slate-200 bg-white' : 'border-white/10 bg-zinc-950/75'
          }`}
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={`Message ${pacerName} directly…`}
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
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
};
