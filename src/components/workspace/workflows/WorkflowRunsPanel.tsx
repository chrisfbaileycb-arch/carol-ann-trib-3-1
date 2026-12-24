import React, { useMemo, useState } from 'react';
import {
  ShieldAlert, ShieldOff, PhoneCall, Cpu, CheckCircle2, XCircle, Loader2, Clock, ChevronDown,
  ChevronRight, StopCircle, Sparkles, Zap, AlertTriangle, HelpCircle
} from 'lucide-react';
import type { WorkflowApprovalRequest, WorkflowRun } from '@/data/workflowTypes';

interface WorkflowRunsPanelProps {
  isLight: boolean;
  runs: WorkflowRun[];
  approvals: WorkflowApprovalRequest[];
  onResolveApproval: (requestId: string, decision: 'allow' | 'deny', answer?: string) => Promise<void>;
  onCancelRun: (runId: string) => Promise<void>;
}

type RunFilter = 'all' | 'problems' | 'waiting' | 'running' | 'completed' | 'quiet';

export const WorkflowRunsPanel: React.FC<WorkflowRunsPanelProps> = ({
  isLight,
  runs,
  approvals,
  onResolveApproval,
  onCancelRun,
}) => {
  const [filter, setFilter] = useState<RunFilter>('all');
  const [expandedRunId, setExpandedRunId] = useState<string | null>(null);
  const [notesByRequest, setNotesByRequest] = useState<Record<string, string>>({});
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  const pendingApprovals = useMemo(
    () => approvals.filter((a) => a.status === 'pending'),
    [approvals],
  );

  const filteredRuns = useMemo(() => {
    return runs.filter((r) => {
      if (filter === 'all') return true;
      if (filter === 'problems') return r.status === 'failed' || r.status === 'cancelled';
      return r.status === filter;
    });
  }, [runs, filter]);

  const handleDecision = async (requestId: string, decision: 'allow' | 'deny') => {
    setResolvingId(requestId);
    try {
      await onResolveApproval(requestId, decision, notesByRequest[requestId]);
    } finally {
      setResolvingId(null);
    }
  };

  const cardBg = isLight
    ? 'border-slate-200/80 bg-white/90 text-slate-900'
    : 'border-white/10 bg-zinc-900/70 text-white';

  return (
    <div className="space-y-6">
      {/* Inline Permission Broker Approval Cards */}
      {pendingApprovals.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-500">
              <ShieldAlert className="h-4 w-4" />
              Awaiting Operator Approval ({pendingApprovals.length})
            </h3>
          </div>
          <div className="space-y-3">
            {pendingApprovals.map((apr) => {
              const isPaymentHandoff = apr.kind === 'payment_handoff';
              const isEscalation = apr.kind === 'escalation';
              const allowLabel = apr.options?.[0]?.label || 'Allow & Continue';
              const denyLabel = apr.options?.[1]?.label || 'Deny';
              return (
                <div
                  key={apr.requestId}
                  className={`rounded-xl border p-4 shadow-sm ${
                    isPaymentHandoff
                      ? isLight
                        ? 'border-rose-300 bg-rose-50/75 text-slate-900'
                        : 'border-rose-400/45 bg-rose-500/12 text-white'
                      : isEscalation
                      ? isLight
                        ? 'border-sky-300 bg-sky-50/75 text-slate-900'
                        : 'border-sky-400/40 bg-sky-500/12 text-white'
                      : isLight
                      ? 'border-amber-300 bg-amber-50/70 text-slate-900'
                      : 'border-amber-400/35 bg-amber-500/10 text-white'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                        {isPaymentHandoff ? (
                          <ShieldOff className="h-4 w-4 text-rose-500 shrink-0" />
                        ) : isEscalation ? (
                          <HelpCircle className="h-4 w-4 text-sky-500 shrink-0" />
                        ) : (
                          <ShieldAlert className="h-4 w-4 text-amber-500 shrink-0" />
                        )}
                        <span>{apr.title}</span>
                        <span className="text-[10px] font-mono uppercase tracking-wider opacity-70">
                          · {apr.toolLabel} · {apr.riskLevel} risk
                        </span>
                      </div>

                      {isPaymentHandoff && (
                        <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono">
                          {apr.businessName && (
                            <span className="flex items-center gap-1 font-semibold">
                              <PhoneCall className="h-3 w-3 text-rose-500" />
                              {apr.businessName}
                            </span>
                          )}
                          {apr.phoneNumber && <span>{apr.phoneNumber}</span>}
                          {apr.requestedAmount && (
                            <span className="text-rose-600 dark:text-rose-300 font-semibold">
                              {apr.requestedAmount}
                            </span>
                          )}
                          <span className="opacity-75">· 0% Pacer Payment Access</span>
                        </div>
                      )}

                      <p
                        className={`mt-1 whitespace-pre-wrap text-xs leading-relaxed ${
                          isLight ? 'text-slate-700' : 'text-white/80'
                        }`}
                      >
                        {apr.subtitle}
                      </p>
                    </div>
                    <span className="text-[11px] font-mono opacity-60">
                      {new Date(apr.requestedAt).toLocaleTimeString()}
                    </span>
                  </div>

                  <div className="mt-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      value={notesByRequest[apr.requestId] || ''}
                      onChange={(e) =>
                        setNotesByRequest((prev) => ({ ...prev, [apr.requestId]: e.target.value }))
                      }
                      placeholder={
                        isPaymentHandoff
                          ? 'Optional handoff confirmation note (never enter card digits)…'
                          : isEscalation
                          ? 'Provide the missing context or human decision for your Pacer…'
                          : 'Optional approval note or guidance passed to next step…'
                      }
                      className={`flex-1 rounded-lg border px-3 py-1.5 text-xs focus:outline-none ${
                        isLight
                          ? 'border-amber-300/80 bg-white text-slate-900 placeholder:text-slate-400'
                          : 'border-white/15 bg-black/35 text-white placeholder:text-white/40'
                      }`}
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={resolvingId === apr.requestId}
                        onClick={() => handleDecision(apr.requestId, 'allow')}
                        className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {allowLabel}
                      </button>
                      <button
                        type="button"
                        disabled={resolvingId === apr.requestId}
                        onClick={() => handleDecision(apr.requestId, 'deny')}
                        className="flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3.5 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-300 transition hover:bg-rose-500/25 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        {denyLabel}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'all', label: 'All Runs' },
              { id: 'problems', label: 'Problems' },
              { id: 'waiting', label: 'Waiting' },
              { id: 'running', label: 'Running' },
              { id: 'completed', label: 'Completed' },
              { id: 'quiet', label: 'Quiet (0-AI)' },
            ] as { id: RunFilter; label: string }[]
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? isLight
                      ? 'bg-slate-900 text-white'
                      : 'bg-white text-slate-950 font-semibold'
                    : isLight
                    ? 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    : 'text-white/65 hover:bg-white/10 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <span className={`text-[11px] font-mono ${isLight ? 'text-slate-500' : 'text-white/50'}`}>
          {filteredRuns.length} execution{filteredRuns.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* Runs List */}
      {filteredRuns.length === 0 ? (
        <div
          className={`rounded-xl border border-dashed p-10 text-center ${
            isLight ? 'border-slate-300 bg-white/50 text-slate-500' : 'border-white/15 bg-white/[0.02] text-white/50'
          }`}
        >
          <p className="text-sm font-medium">No runs matching this view yet.</p>
          <p className="mt-1 text-xs opacity-80">
            Launch any routine from the Routines tab, fire a Webhook test delivery, or replay a Saved Step.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredRuns.map((run) => {
            const isExpanded = expandedRunId === run.runId || run.status === 'running' || run.status === 'waiting';
            const statusColor =
              run.status === 'completed'
                ? 'text-emerald-500'
                : run.status === 'failed'
                ? 'text-rose-500'
                : run.status === 'waiting'
                ? 'text-amber-500'
                : run.status === 'running'
                ? 'text-sky-500'
                : 'text-slate-400';

            return (
              <div key={run.runId} className={`rounded-xl border transition ${cardBg}`}>
                <div
                  onClick={() => setExpandedRunId(expandedRunId === run.runId ? null : run.runId)}
                  className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {isExpanded ? (
                      <ChevronDown className="h-4 w-4 shrink-0 opacity-55" />
                    ) : (
                      <ChevronRight className="h-4 w-4 shrink-0 opacity-55" />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold truncate">{run.routineName}</span>
                        <span className={`text-[11px] font-mono uppercase font-semibold ${statusColor}`}>
                          {run.status}
                        </span>
                        {run.deterministicReplay && (
                          <span className="flex items-center gap-1 text-[10.5px] font-mono text-emerald-500">
                            <Zap className="h-3 w-3" /> 0-AI Replay
                          </span>
                        )}
                      </div>
                      <p className={`mt-0.5 text-[11px] truncate ${isLight ? 'text-slate-500' : 'text-white/55'}`}>
                        {run.pacerName ? `Pacer: ${run.pacerName}` : `Bot: ${run.botId}`}
                        {run.cloudComputerInstanceId ? ` · VM ${run.cloudComputerInstanceId}` : ''} · Trigger: {run.trigger}
                        {run.triggerDetail ? ` — ${run.triggerDetail}` : ''} · {run.aiCallsCount} AI call
                        {run.aiCallsCount === 1 ? '' : 's'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {(run.status === 'running' || run.status === 'waiting') && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void onCancelRun(run.runId);
                        }}
                        className="flex items-center gap-1 rounded-md border border-rose-500/35 px-2 py-1 text-[11px] font-medium text-rose-500 hover:bg-rose-500/10"
                      >
                        <StopCircle className="h-3 w-3" /> Stop
                      </button>
                    )}
                    <span className={`text-[11px] font-mono ${isLight ? 'text-slate-500' : 'text-white/45'}`}>
                      {new Date(run.startedAt).toLocaleTimeString()}
                    </span>
                  </div>
                </div>

                {isExpanded && (
                  <div
                    className={`border-t px-4 py-3.5 space-y-3 ${
                      isLight ? 'border-slate-100 bg-slate-50/60' : 'border-white/8 bg-black/25'
                    }`}
                  >
                    {run.summary && (
                      <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-700' : 'text-white/80'}`}>
                        {run.summary}
                      </p>
                    )}
                    {run.error && (
                      <div className="flex items-start gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                        <span>{run.error}</span>
                      </div>
                    )}

                    {/* Step Trace */}
                    <div className="space-y-2">
                      {run.stepResults.map((sr, idx) => (
                        <div
                          key={sr.stepId}
                          className={`rounded-lg border px-3 py-2.5 text-xs ${
                            isLight ? 'border-slate-200/80 bg-white' : 'border-white/10 bg-zinc-950/60'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              {sr.status === 'running' ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-500 shrink-0" />
                              ) : sr.status === 'completed' ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                              ) : sr.status === 'failed' ? (
                                <XCircle className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                              ) : sr.status === 'waiting' ? (
                                <ShieldAlert className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                              ) : (
                                <Clock className="h-3.5 w-3.5 opacity-40 shrink-0" />
                              )}
                              <span className="font-semibold truncate">
                                {idx + 1}. {sr.stepName}
                              </span>
                              <span className="text-[10px] font-mono uppercase opacity-55">{sr.type}</span>
                              {sr.usedAi && (
                                <span className="flex items-center gap-0.5 text-[10px] font-mono text-[var(--m-accent)]">
                                  <Sparkles className="h-2.5 w-2.5" /> Gemini
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-[10.5px] font-mono opacity-60 shrink-0">
                              {sr.cloudComputerInstanceId && (
                                <span className="hidden sm:inline-flex items-center gap-1">
                                  <Cpu className="h-2.5 w-2.5" /> {sr.cloudComputerInstanceId}
                                </span>
                              )}
                              <span>{sr.status}</span>
                              {typeof sr.durationMs === 'number' && <span>· {sr.durationMs}ms</span>}
                            </div>
                          </div>
                          {sr.output && (
                            <pre
                              className={`mt-2 whitespace-pre-wrap break-words font-sans text-[11.5px] leading-relaxed ${
                                isLight ? 'text-slate-600' : 'text-white/75'
                              }`}
                            >
                              {sr.output}
                            </pre>
                          )}
                          {sr.error && (
                            <p className="mt-1.5 text-[11.5px] text-rose-500">{sr.error}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
