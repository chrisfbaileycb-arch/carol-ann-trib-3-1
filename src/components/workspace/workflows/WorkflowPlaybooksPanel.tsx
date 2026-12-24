import React, { useState } from 'react';
import { Zap, Play, Trash2, FileText, Check, Upload, X, AlertCircle } from 'lucide-react';
import type { BriefItem, SavedStepRecipe } from '@/data/workflowTypes';

interface WorkflowPlaybooksPanelProps {
  isLight: boolean;
  savedSteps: SavedStepRecipe[];
  briefs: BriefItem[];
  onReplaySavedStep: (id: string) => Promise<void>;
  onDeleteSavedStep: (id: string) => Promise<void>;
  onMarkBriefRead: (id: string) => Promise<void>;
}

export const WorkflowPlaybooksPanel: React.FC<WorkflowPlaybooksPanelProps> = ({
  isLight,
  savedSteps,
  briefs,
  onReplaySavedStep,
  onDeleteSavedStep,
  onMarkBriefRead,
}) => {
  const [replayingId, setReplayingId] = useState<string | null>(null);

  const cardCls = isLight
    ? 'rounded-xl border border-slate-200/80 bg-white/90 text-slate-900'
    : 'rounded-xl border border-white/10 bg-zinc-900/70 text-white';

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* Left: Deterministic Saved Steps (0-AI Replay) */}
      <section className="space-y-3">
        <div>
          <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
            <Zap className="h-4 w-4 text-emerald-500" />
            Saved Steps — 0-AI Deterministic Replay ({savedSteps.length})
          </h3>
          <p className={`mt-1 text-xs ${isLight ? 'text-slate-500' : 'text-white/55'}`}>
            Save any proven routine as a deterministic recipe to replay its HTTP, browser, and brief steps with zero AI token cost.
          </p>
        </div>

        {savedSteps.length === 0 ? (
          <div
            className={`rounded-xl border border-dashed p-8 text-center text-xs ${
              isLight ? 'border-slate-300 text-slate-500' : 'border-white/15 text-white/50'
            }`}
          >
            No saved steps yet. Click "Save 0-AI Step" on any routine in the Routines tab.
          </div>
        ) : (
          <div className="space-y-2.5">
            {savedSteps.map((recipe) => (
              <div key={recipe.id} className={`${cardCls} p-4 space-y-2.5`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold">{recipe.name}</p>
                    <p className={`mt-0.5 font-mono text-[11px] ${isLight ? 'text-slate-500' : 'text-white/55'}`}>
                      Phrase: "{recipe.phrase}" · {recipe.steps.length} step{recipe.steps.length === 1 ? '' : 's'} ·{' '}
                      {recipe.runCount} replay{recipe.runCount === 1 ? '' : 's'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={replayingId === recipe.id}
                      onClick={async () => {
                        setReplayingId(recipe.id);
                        try {
                          await onReplaySavedStep(recipe.id);
                        } finally {
                          setReplayingId(null);
                        }
                      }}
                      className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
                    >
                      <Play className="h-3 w-3" /> Replay (0 AI)
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteSavedStep(recipe.id)}
                      className="rounded-lg border border-rose-500/30 p-1.5 text-rose-500 hover:bg-rose-500/10"
                      title="Forget saved step"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-white/60'}`}>
                  Steps: {recipe.steps.map((s) => s.name).join(' → ')}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Right: Daily Brief Feed */}
      <section className="space-y-3">
        <div>
          <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
            <FileText className="h-4 w-4 text-[var(--m-accent)]" />
            Executive Daily Brief ({briefs.length})
          </h3>
          <p className={`mt-1 text-xs ${isLight ? 'text-slate-500' : 'text-white/55'}`}>
            Completed workflows and fired waits land here as calm, structured briefs instead of noisy chat spam.
          </p>
        </div>

        {briefs.length === 0 ? (
          <div
            className={`rounded-xl border border-dashed p-8 text-center text-xs ${
              isLight ? 'border-slate-300 text-slate-500' : 'border-white/15 text-white/50'
            }`}
          >
            Your Daily Brief is clear. Run a workflow or trigger a webhook to see executive summaries delivered here.
          </div>
        ) : (
          <div className="space-y-2.5">
            {briefs.map((item) => (
              <div
                key={item.id}
                className={`${cardCls} p-4 space-y-2 ${!item.read ? 'border-l-2 border-l-[var(--m-accent)]' : 'opacity-80'}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold">{item.routineName}</p>
                    <p className={`text-[10.5px] font-mono ${isLight ? 'text-slate-500' : 'text-white/50'}`}>
                      {new Date(item.createdAt).toLocaleString()} · via {item.trigger}
                    </p>
                  </div>
                  {!item.read && (
                    <button
                      type="button"
                      onClick={() => void onMarkBriefRead(item.id)}
                      className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[10.5px] font-medium ${
                        isLight
                          ? 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          : 'border-white/12 text-white/70 hover:bg-white/10'
                      }`}
                    >
                      <Check className="h-3 w-3" /> Mark read
                    </button>
                  )}
                </div>
                <p className={`whitespace-pre-wrap text-xs leading-relaxed ${isLight ? 'text-slate-700' : 'text-white/80'}`}>
                  {item.summary}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

interface PlaybookImportModalProps {
  open: boolean;
  isLight: boolean;
  onClose: () => void;
  onImport: (markdown: string) => Promise<void>;
}

const SAMPLE_PLAYBOOK = `---
name: "Weekly Artisan Market Pulse"
description: "Checks an independent craft directory and summarizes highlights into the Daily Brief."
bot: "archivist"
target: "bot"
access: "read-and-draft"
delivery: "brief"
schedule_kind: "cron"
cron: "0 9 * * 1"
timezone: "America/Los_Angeles"
pre_check: "none"
---

# Weekly Artisan Market Pulse

Identify newly listed independent craftspeople and summarize three standout stories.

## Steps
1. [http_check] Fetch Public Directory
   - url: https://example.com
2. [ai_reasoning] Draft Artisan Brief
   - prompt: Summarize key findings from the fetched content in 3 concise bullet points.
3. [deliver_brief] Deliver to Daily Brief
`;

export const PlaybookImportModal: React.FC<PlaybookImportModalProps> = ({
  open,
  isLight,
  onClose,
  onImport,
}) => {
  const [markdown, setMarkdown] = useState(SAMPLE_PLAYBOOK);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setMarkdown(text);
  };

  const handleImport = async () => {
    setError(null);
    setImporting(true);
    try {
      await onImport(markdown);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not import Markdown playbook.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
      <div
        className={`flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border shadow-2xl ${
          isLight ? 'border-rose-200/80 bg-white text-slate-900' : 'border-white/12 bg-[#14151C] text-white'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-white/10 px-6 py-4">
          <div>
            <h2 className="font-display text-base font-semibold">Import Portable .md Playbook</h2>
            <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-white/55'}`}>
              YAML frontmatter + Markdown steps. Imported workflows always arrive paused for safety.
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 opacity-60 hover:opacity-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {error && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold">Playbook Markdown</label>
            <label
              className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                isLight
                  ? 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  : 'border-white/12 bg-white/[0.04] text-white/80 hover:bg-white/10'
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Load .md file</span>
              <input type="file" accept=".md,.markdown,text/markdown,text/plain" className="hidden" onChange={handleFile} />
            </label>
          </div>

          <textarea
            rows={14}
            value={markdown}
            onChange={(e) => setMarkdown(e.target.value)}
            className={`w-full rounded-xl border p-3.5 font-mono text-xs leading-relaxed focus:outline-none ${
              isLight
                ? 'border-slate-200 bg-slate-50 text-slate-900'
                : 'border-white/12 bg-black/40 text-white/90'
            }`}
          />
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200/70 dark:border-white/10 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-xs font-medium opacity-70 hover:opacity-100"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={importing || !markdown.trim()}
            onClick={() => void handleImport()}
            className="rounded-lg m-gradient-bg px-5 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            {importing ? 'Importing…' : 'Import as Paused Routine'}
          </button>
        </div>
      </div>
    </div>
  );
};
