import React, { useState } from 'react';
import { Eye, Plus, RefreshCw, Trash2, CheckCircle2, Clock } from 'lucide-react';
import type { WaitWatcher, WaitWatcherKind, WorkflowRoutine } from '@/data/workflowTypes';

interface WorkflowWaitsPanelProps {
  isLight: boolean;
  routines: WorkflowRoutine[];
  waits: WaitWatcher[];
  onCreateWait: (payload: {
    label: string;
    kind: WaitWatcherKind;
    url?: string;
    text?: string;
    targetRoutineId?: string;
    deadlineAt?: string;
    thenRoutineId?: string;
    thenPrompt?: string;
    expiresInHours?: number;
  }) => Promise<void>;
  onCheckWaitNow: (id: string) => Promise<void>;
  onDeleteWait: (id: string) => Promise<void>;
}

export const WorkflowWaitsPanel: React.FC<WorkflowWaitsPanelProps> = ({
  isLight,
  routines,
  waits,
  onCreateWait,
  onCheckWaitNow,
  onDeleteWait,
}) => {
  const [label, setLabel] = useState('');
  const [kind, setKind] = useState<WaitWatcherKind>('url_contains');
  const [url, setUrl] = useState('https://example.com');
  const [text, setText] = useState('Example Domain');
  const [targetRoutineId, setTargetRoutineId] = useState(routines[0]?.id || '');
  const [deadlineAt, setDeadlineAt] = useState('');
  const [thenRoutineId, setThenRoutineId] = useState('');
  const [thenPrompt, setThenPrompt] = useState('');
  const [expiresInHours, setExpiresInHours] = useState(24);
  const [submitting, setSubmitting] = useState(false);
  const [checkingId, setCheckingId] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    setSubmitting(true);
    try {
      await onCreateWait({
        label: label.trim(),
        kind,
        url: kind === 'url_contains' || kind === 'url_missing' ? url.trim() : undefined,
        text: kind === 'url_contains' || kind === 'url_missing' ? text.trim() : undefined,
        targetRoutineId: kind === 'run_completed' ? targetRoutineId : undefined,
        deadlineAt: kind === 'schedule_deadline' && deadlineAt ? new Date(deadlineAt).toISOString() : undefined,
        thenRoutineId: thenRoutineId || undefined,
        thenPrompt: thenPrompt.trim() || undefined,
        expiresInHours,
      });
      setLabel('');
      setThenPrompt('');
    } finally {
      setSubmitting(false);
    }
  };

  const fieldCls = isLight
    ? 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[var(--m-accent)] focus:outline-none'
    : 'w-full rounded-lg border border-white/12 bg-zinc-900/90 px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-[var(--m-accent-soft)] focus:outline-none';

  const cardCls = isLight
    ? 'rounded-xl border border-slate-200/80 bg-white/90 text-slate-900'
    : 'rounded-xl border border-white/10 bg-zinc-900/70 text-white';

  return (
    <div className="space-y-6">
      {/* Create Zero-AI Watcher */}
      <form onSubmit={handleSubmit} className={`${cardCls} p-5 space-y-4`}>
        <div>
          <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
            <Eye className="h-4 w-4 text-[var(--m-accent)]" />
            Create Zero-AI Wait ("Tell me when…")
          </h3>
          <p className={`mt-1 text-xs ${isLight ? 'text-slate-500' : 'text-white/55'}`}>
            Waits poll deterministically on the backend using 0 AI tokens until your condition matches, then notify your Daily Brief or launch a follow-up workflow.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider opacity-60 mb-1">
              Watcher Label
            </label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g., Alert me when Example Domain updates"
              className={fieldCls}
              required
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider opacity-60 mb-1">
              Condition Type
            </label>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as WaitWatcherKind)}
              className={fieldCls}
            >
              <option value="url_contains">Webpage contains text</option>
              <option value="url_missing">Webpage no longer contains text</option>
              <option value="run_completed">Another routine completes</option>
              <option value="schedule_deadline">Reach date & time deadline</option>
            </select>
          </div>
        </div>

        {(kind === 'url_contains' || kind === 'url_missing') && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider opacity-60 mb-1">
                Public HTTPS URL
              </label>
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://example.com"
                className={fieldCls}
                required
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider opacity-60 mb-1">
                {kind === 'url_contains' ? 'Text to appear' : 'Text to disappear'}
              </label>
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="e.g., In Stock or v2.0 Released"
                className={fieldCls}
                required
              />
            </div>
          </div>
        )}

        {kind === 'run_completed' && (
          <div className="max-w-md">
            <label className="block text-[11px] font-semibold uppercase tracking-wider opacity-60 mb-1">
              Watch Routine
            </label>
            <select
              value={targetRoutineId}
              onChange={(e) => setTargetRoutineId(e.target.value)}
              className={fieldCls}
            >
              {routines.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {kind === 'schedule_deadline' && (
          <div className="max-w-xs">
            <label className="block text-[11px] font-semibold uppercase tracking-wider opacity-60 mb-1">
              Fire At
            </label>
            <input
              type="datetime-local"
              value={deadlineAt}
              onChange={(e) => setDeadlineAt(e.target.value)}
              className={fieldCls}
              required
            />
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider opacity-60 mb-1">
              Then Launch Routine (optional)
            </label>
            <select
              value={thenRoutineId}
              onChange={(e) => setThenRoutineId(e.target.value)}
              className={fieldCls}
            >
              <option value="">Brief notification only</option>
              {routines.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider opacity-60 mb-1">
              Follow-Up Note (optional)
            </label>
            <input
              type="text"
              value={thenPrompt}
              onChange={(e) => setThenPrompt(e.target.value)}
              placeholder="Note attached when watcher fires"
              className={fieldCls}
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider opacity-60 mb-1">
              Expiry Window (hours)
            </label>
            <input
              type="number"
              min={1}
              max={168}
              value={expiresInHours}
              onChange={(e) => setExpiresInHours(Number(e.target.value))}
              className={fieldCls}
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="flex items-center gap-1.5 rounded-lg m-gradient-bg px-4 py-2 text-xs font-semibold text-white transition hover:opacity-95 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" /> Start 0-AI Watcher
          </button>
        </div>
      </form>

      {/* Active & Past Waits */}
      <section className="space-y-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wider">
          Watchers ({waits.length})
        </h3>
        {waits.length === 0 ? (
          <div
            className={`rounded-xl border border-dashed p-8 text-center text-xs ${
              isLight ? 'border-slate-300 text-slate-500' : 'border-white/15 text-white/50'
            }`}
          >
            No active waits. Create one above to monitor any public page or routine completion at zero AI token cost.
          </div>
        ) : (
          <div className="space-y-2.5">
            {waits.map((w) => (
              <div key={w.id} className={`${cardCls} p-4 flex flex-wrap items-start justify-between gap-3`}>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {w.status === 'fired' ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                    ) : (
                      <Clock className="h-4 w-4 text-[var(--m-accent)] shrink-0" />
                    )}
                    <span className="text-xs font-semibold">{w.label}</span>
                    <span
                      className={`text-[10.5px] font-mono uppercase font-semibold ${
                        w.status === 'fired'
                          ? 'text-emerald-500'
                          : w.status === 'active'
                          ? 'text-sky-500'
                          : 'text-slate-400'
                      }`}
                    >
                      · {w.status}
                    </span>
                  </div>
                  <p className={`text-[11px] font-mono ${isLight ? 'text-slate-500' : 'text-white/55'}`}>
                    {w.kind}
                    {w.url ? ` · ${w.url}` : ''}
                    {w.text ? ` · "${w.text}"` : ''} · {w.checksCount} check{w.checksCount === 1 ? '' : 's'} (0 AI tokens)
                  </p>
                  {w.lastDetail && (
                    <p className={`text-xs ${isLight ? 'text-slate-700' : 'text-white/75'}`}>{w.lastDetail}</p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {w.status === 'active' && (
                    <button
                      type="button"
                      disabled={checkingId === w.id}
                      onClick={async () => {
                        setCheckingId(w.id);
                        try {
                          await onCheckWaitNow(w.id);
                        } finally {
                          setCheckingId(null);
                        }
                      }}
                      className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                        isLight
                          ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          : 'border-white/12 bg-white/[0.04] text-white/85 hover:bg-white/10'
                      }`}
                    >
                      <RefreshCw className={`h-3 w-3 ${checkingId === w.id ? 'animate-spin' : ''}`} />
                      Check Now
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void onDeleteWait(w.id)}
                    className="rounded-lg border border-rose-500/30 p-1.5 text-rose-500 hover:bg-rose-500/10"
                    title="Delete wait"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
