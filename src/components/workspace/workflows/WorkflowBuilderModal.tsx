import React, { useEffect, useState } from 'react';
import {
  X, Plus, Trash2, ArrowUp, ArrowDown, Globe, Monitor, Sparkles,
  ShieldAlert, Users, FileText, Send, Clock, CheckCircle2, AlertCircle,
  PhoneCall, Cpu, ShieldOff, Briefcase
} from 'lucide-react';
import {
  PACER_ACTION_SKILLS,
  PACER_SERVICE_CONNECTIONS,
  WORKFLOW_AGENT_OPTIONS,
  type BusinessCallCategory,
  type PacerAutonomyMode,
  type PacerProfile,
  type WorkflowAccessMode,
  type WorkflowRoutine,
  type WorkflowSchedule,
  type WorkflowStep,
  type WorkflowStepType,
} from '@/data/workflowTypes';
import { previewCronSchedule } from '@/lib/workflowsApi';

interface WorkflowBuilderModalProps {
  open: boolean;
  isLight: boolean;
  pacers: PacerProfile[];
  initialRoutine?: WorkflowRoutine | null;
  onClose: () => void;
  onSave: (payload: Partial<WorkflowRoutine>, editingId?: string) => Promise<void>;
}

const STEP_TYPE_META: Record<
  WorkflowStepType,
  { label: string; hint: string; icon: React.ElementType; zeroAi?: boolean }
> = {
  http_check: {
    label: 'HTTP / Page Check',
    hint: '0-AI fetch with optional keyword check',
    icon: Globe,
    zeroAi: true,
  },
  browser_extract: {
    label: 'Cloud Browser Extract',
    hint: '0-AI Playwright DOM capture',
    icon: Monitor,
    zeroAi: true,
  },
  ai_reasoning: {
    label: 'Gemini AI Step',
    hint: 'Analyze prior outputs & draft insights',
    icon: Sparkles,
  },
  approval_gate: {
    label: 'Approval Gate',
    hint: 'Pause run for inline Allow / Deny',
    icon: ShieldAlert,
    zeroAi: true,
  },
  agent_handoff: {
    label: 'Pacer Handoff',
    hint: 'Delegate step to another Pacer on its own Cloud Computer',
    icon: Users,
  },
  phone_call: {
    label: 'Phone Call (Business)',
    hint: 'Call a local restaurant, salon, or shop (0% payment access)',
    icon: PhoneCall,
  },
  pacer_skill: {
    label: 'Action Pacer Skill',
    hint: 'Research, Gmail/Slack/SMS, Calendar, Vendors, Docs, CRM, or Gated Bookings',
    icon: Briefcase,
  },
  deliver_brief: {
    label: 'Deliver to Daily Brief',
    hint: 'Save final summary to your Brief feed',
    icon: FileText,
    zeroAi: true,
  },
  webhook_notify: {
    label: 'Outbound Webhook POST',
    hint: 'Requires supervised-approval access mode',
    icon: Send,
    zeroAi: true,
  },
};

const TIMEZONE_OPTIONS = [
  'America/Los_Angeles',
  'America/Denver',
  'America/Chicago',
  'America/New_York',
  'UTC',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Tokyo',
];

function createEmptyStep(type: WorkflowStepType): WorkflowStep {
  const id = `step_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  switch (type) {
    case 'http_check':
      return { id, name: 'Fetch Web Page', type, url: 'https://example.com', matchText: '' };
    case 'browser_extract':
      return { id, name: 'Extract Rendered DOM', type, url: 'https://example.com', selector: 'body' };
    case 'ai_reasoning':
      return {
        id,
        name: 'Synthesize Findings',
        type,
        prompt: 'Summarize the prior outputs clearly in 3 concise executive bullet points.',
      };
    case 'approval_gate':
      return {
        id,
        name: 'Operator Sign-Off',
        type,
        approvalPrompt: 'Review the draft above. Approve continuing to the next step?',
        riskLevel: 'medium',
      };
    case 'agent_handoff':
      return {
        id,
        name: 'Specialist Pacer Review',
        type,
        agentId: 'archivist',
        prompt: 'Verify facts, surface edge cases, and hand back structured notes.',
      };
    case 'phone_call':
      return {
        id,
        name: 'Call Local Business for Availability',
        type,
        callCategory: 'restaurant_reservation',
        businessName: 'Osteria Verbena',
        phoneNumber: '+14155550199',
        callObjective:
          'Check table or appointment availability on behalf of the client. Pause at Payment Handoff Gate if any deposit or card hold is requested.',
        requiresPaymentHandoff: true,
      };
    case 'pacer_skill':
      return {
        id,
        name: 'Action Pacer: Research & Draft Outcome',
        type,
        skillId: 'pacer-research-retrieval',
        serviceId: 'web-browser',
        prompt: 'Gather verified information and produce a concrete, actionable outcome.',
        irreversibleAction: false,
      };
    case 'deliver_brief':
      return { id, name: 'Deliver to Daily Brief', type };
    case 'webhook_notify':
      return { id, name: 'Send Outbound Webhook', type, url: 'https://example.com/webhook' };
  }
}

export const WorkflowBuilderModal: React.FC<WorkflowBuilderModalProps> = ({
  open,
  isLight,
  pacers,
  initialRoutine,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [prompt, setPrompt] = useState('');
  const [pacerId, setPacerId] = useState('');
  const [pacerName, setPacerName] = useState('');
  const [botId, setBotId] = useState('carol-anchor');
  const [target, setTarget] = useState<'bot' | 'room-goal'>('bot');
  const [access, setAccess] = useState<WorkflowAccessMode>('read-and-draft');
  const [enabled, setEnabled] = useState(false);

  const [scheduleKind, setScheduleKind] = useState<WorkflowSchedule['kind']>('manual');
  const [everyMinutes, setEveryMinutes] = useState(60);
  const [dailyHour, setDailyHour] = useState(8);
  const [dailyMinute, setDailyMinute] = useState(30);
  const [cronExpr, setCronExpr] = useState('0 8 * * 1-5');
  const [timezone, setTimezone] = useState('America/Los_Angeles');
  const [eventHint, setEventHint] = useState('pull_request.opened');
  const [onceAt, setOnceAt] = useState('');

  const [preCheckMode, setPreCheckMode] = useState<'none' | 'url_changed'>('none');
  const [preCheckUrl, setPreCheckUrl] = useState('');

  const [steps, setSteps] = useState<WorkflowStep[]>([]);
  const [cronPreview, setCronPreview] = useState<{ valid: boolean; nextRuns?: string[]; error?: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initialRoutine) {
      setName(initialRoutine.name);
      setDescription(initialRoutine.description);
      setPrompt(initialRoutine.prompt);
      const matchedPacer =
        (initialRoutine.pacerId ? pacers.find((p) => p.id === initialRoutine.pacerId) : undefined) ||
        pacers.find((p) => p.archetypeId === initialRoutine.botId) ||
        pacers[0];
      setPacerId(matchedPacer?.id || '');
      setPacerName(initialRoutine.pacerName || matchedPacer?.name || '');
      setBotId(matchedPacer?.archetypeId || initialRoutine.botId);
      setTarget(initialRoutine.target);
      setAccess(initialRoutine.access);
      setEnabled(initialRoutine.enabled);
      setScheduleKind(initialRoutine.schedule.kind);
      if (initialRoutine.schedule.kind === 'interval') setEveryMinutes(initialRoutine.schedule.everyMinutes);
      if (initialRoutine.schedule.kind === 'daily') {
        setDailyHour(initialRoutine.schedule.hour);
        setDailyMinute(initialRoutine.schedule.minute);
        setTimezone(initialRoutine.schedule.timezone);
      }
      if (initialRoutine.schedule.kind === 'cron') {
        setCronExpr(initialRoutine.schedule.expression);
        setTimezone(initialRoutine.schedule.timezone);
      }
      if (initialRoutine.schedule.kind === 'event') {
        setEventHint(initialRoutine.schedule.eventHint || 'custom.event');
      }
      if (initialRoutine.schedule.kind === 'once') {
        setOnceAt(initialRoutine.schedule.runAt.slice(0, 16));
      }
      setPreCheckMode(initialRoutine.preCheck?.mode || 'none');
      setPreCheckUrl(initialRoutine.preCheck?.url || '');
      setSteps(initialRoutine.steps.map((s) => ({ ...s })));
    } else {
      const defaultPacer = pacers[0];
      setName('');
      setDescription('');
      setPrompt('');
      setPacerId(defaultPacer?.id || '');
      setPacerName(defaultPacer?.name || '');
      setBotId(defaultPacer?.archetypeId || 'carol-anchor');
      setTarget('bot');
      setAccess('read-and-draft');
      setEnabled(false);
      setScheduleKind('manual');
      setEveryMinutes(60);
      setDailyHour(8);
      setDailyMinute(30);
      setCronExpr('0 8 * * 1-5');
      setTimezone('America/Los_Angeles');
      setEventHint('pull_request.opened');
      setOnceAt('');
      setPreCheckMode('none');
      setPreCheckUrl('');
      setSteps([createEmptyStep('http_check'), createEmptyStep('ai_reasoning'), createEmptyStep('deliver_brief')]);
    }
  }, [open, initialRoutine, pacers]);

  // Live Cron Preview
  useEffect(() => {
    if (!open || scheduleKind !== 'cron') {
      setCronPreview(null);
      return;
    }
    const timer = setTimeout(async () => {
      const res = await previewCronSchedule(cronExpr, timezone);
      setCronPreview(res);
    }, 300);
    return () => clearTimeout(timer);
  }, [open, scheduleKind, cronExpr, timezone]);

  if (!open) return null;

  const moveStep = (index: number, delta: number) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= steps.length) return;
    const copy = [...steps];
    const [item] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, item);
    setSteps(copy);
  };

  const updateStep = (index: number, patch: Partial<WorkflowStep>) => {
    setSteps((prev) => prev.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  };

  const removeStep = (index: number) => {
    setSteps((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Give this workflow a clear name.');
      return;
    }
    if (steps.length === 0) {
      setError('Add at least one step to the workflow pipeline.');
      return;
    }

    let schedule: WorkflowSchedule = { kind: 'manual' };
    if (scheduleKind === 'interval') {
      schedule = { kind: 'interval', everyMinutes: Math.max(1, Number(everyMinutes) || 60) };
    } else if (scheduleKind === 'daily') {
      schedule = { kind: 'daily', hour: dailyHour, minute: dailyMinute, timezone };
    } else if (scheduleKind === 'cron') {
      schedule = { kind: 'cron', expression: cronExpr.trim(), timezone };
    } else if (scheduleKind === 'event') {
      schedule = { kind: 'event', eventHint: eventHint.trim() || 'custom.event' };
    } else if (scheduleKind === 'once') {
      if (!onceAt) {
        setError('Pick a date & time for the one-time schedule.');
        return;
      }
      schedule = { kind: 'once', runAt: new Date(onceAt).toISOString() };
    }

    setSaving(true);
    try {
      const selectedPacer = pacers.find((p) => p.id === pacerId) || pacers[0];
      const effectiveBotId = selectedPacer?.archetypeId || botId;
      await onSave(
        {
          name: name.trim(),
          description: description.trim(),
          prompt: prompt.trim(),
          botId: effectiveBotId,
          pacerId: selectedPacer?.id || undefined,
          pacerName: pacerName.trim() || selectedPacer?.name || undefined,
          botIds: target === 'room-goal' ? ['carol-anchor', 'archivist', 'muse'] : [effectiveBotId],
          target,
          access,
          delivery: 'brief',
          enabled,
          schedule,
          preCheck:
            preCheckMode === 'url_changed' && preCheckUrl.trim()
              ? { mode: 'url_changed', url: preCheckUrl.trim() }
              : { mode: 'none' },
          steps,
        },
        initialRoutine?.id,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save workflow.');
    } finally {
      setSaving(false);
    }
  };

  const fieldCls = isLight
    ? 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[var(--m-accent)] focus:outline-none'
    : 'w-full rounded-lg border border-white/12 bg-zinc-900/90 px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-[var(--m-accent-soft)] focus:outline-none';

  const labelCls = `block text-[11px] font-semibold uppercase tracking-wider mb-1 ${
    isLight ? 'text-slate-500' : 'text-white/55'
  }`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
      <div
        className={`flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border shadow-2xl ${
          isLight
            ? 'border-rose-200/80 bg-[#FFFDFC] text-slate-900'
            : 'border-white/12 bg-[#14151C] text-white'
        }`}
      >
        <div
          className={`flex items-center justify-between border-b px-6 py-4 ${
            isLight ? 'border-slate-200/80 bg-white/80' : 'border-white/10 bg-white/[0.02]'
          }`}
        >
          <div>
            <h2 className="font-display text-base font-semibold">
              {initialRoutine ? 'Edit Workflow Routine' : 'Create Multi-Step Workflow'}
            </h2>
            <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-white/55'}`}>
              Chain deterministic checks, cloud browser extraction, Gemini reasoning, and approval gates.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`rounded-lg p-1.5 transition ${
              isLight ? 'text-slate-500 hover:bg-slate-100 hover:text-slate-900' : 'text-white/60 hover:bg-white/10 hover:text-white'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="m-scroll flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {error && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-500">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Core Identity + Per-Workflow Pacer Picker & Custom Name */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className={labelCls}>Workflow Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Friday Dinner Reservation Caller or Morning Status Watch"
                className={fieldCls}
                required
              />
            </div>
            <div>
              <label className={labelCls}>Pick Pacer (Isolated Cloud Computer)</label>
              <select
                value={pacerId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setPacerId(nextId);
                  const chosen = pacers.find((p) => p.id === nextId);
                  if (chosen) {
                    setBotId(chosen.archetypeId);
                    if (!pacerName.trim() || pacers.some((p) => p.name === pacerName.trim())) {
                      setPacerName(chosen.name);
                    }
                  }
                }}
                className={fieldCls}
              >
                {pacers.length > 0
                  ? pacers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {p.cloudComputer.instanceId} ({p.cloudComputer.region})
                      </option>
                    ))
                  : WORKFLOW_AGENT_OPTIONS.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} — {a.role}
                      </option>
                    ))}
              </select>
              {(() => {
                const chosen = pacers.find((p) => p.id === pacerId);
                return chosen ? (
                  <p className="mt-1 flex items-center gap-1.5 text-[10.5px] font-mono opacity-65">
                    <Cpu className="h-3 w-3 text-[var(--m-accent)]" />
                    Runs in dedicated VM {chosen.cloudComputer.instanceId} · Payment access blocked
                  </p>
                ) : null;
              })()}
            </div>
            <div>
              <label className={labelCls}>Pacer Display Name Inside This Workflow</label>
              <input
                type="text"
                value={pacerName}
                onChange={(e) => setPacerName(e.target.value)}
                placeholder="Defaults to selected Pacer (e.g., Carol Ann, Archivist, Keeper)"
                className={fieldCls}
              />
              <p className="mt-1 text-[10.5px] opacity-60">
                Direct 1-on-1 messages and calls in this workflow use this Pacer name.
              </p>
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>Description</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What this Pacer monitors, calls, drafts, or orchestrates"
                className={fieldCls}
              />
            </div>
          </div>

          {/* Safety Access & Mode */}
          <div
            className={`grid grid-cols-1 gap-4 rounded-xl border p-4 sm:grid-cols-3 ${
              isLight ? 'border-slate-200/80 bg-slate-50/70' : 'border-white/10 bg-white/[0.02]'
            }`}
          >
            <div>
              <label className={labelCls}>Execution Scope</label>
              <select
                value={target}
                onChange={(e) => setTarget(e.target.value as 'bot' | 'room-goal')}
                className={fieldCls}
              >
                <option value="bot">Single Pacer Routine</option>
                <option value="room-goal">Multi-Pacer Room Goal</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Safety Access Mode</label>
              <select
                value={access}
                onChange={(e) => setAccess(e.target.value as WorkflowAccessMode)}
                className={fieldCls}
              >
                <option value="read-and-draft">Read & Draft (blocks outbound POST)</option>
                <option value="supervised-approval">Supervised Approval (allows gates + webhooks)</option>
              </select>
            </div>
            <div className="flex flex-col justify-end">
              <label className="flex items-center gap-2.5 cursor-pointer py-2">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="h-4 w-4 accent-[var(--m-accent)] rounded"
                />
                <span className="text-xs font-medium">Active schedule enabled</span>
              </label>
            </div>
          </div>

          {/* Trigger / Schedule */}
          <div
            className={`rounded-xl border p-4 space-y-3 ${
              isLight ? 'border-slate-200/80 bg-white' : 'border-white/10 bg-white/[0.02]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold">
                <Clock className="h-3.5 w-3.5 text-[var(--m-accent)]" /> Schedule & Pre-AI Change Check
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
              {(['manual', 'interval', 'daily', 'cron', 'event', 'once'] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setScheduleKind(kind)}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium capitalize transition ${
                    scheduleKind === kind
                      ? 'border-[var(--m-accent)] bg-[var(--m-accent)]/15 text-[var(--m-accent)] font-semibold'
                      : isLight
                      ? 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      : 'border-white/10 text-white/70 hover:bg-white/5'
                  }`}
                >
                  {kind}
                </button>
              ))}
            </div>

            {scheduleKind === 'interval' && (
              <div className="max-w-xs">
                <label className={labelCls}>Run every (minutes)</label>
                <input
                  type="number"
                  min={1}
                  max={10080}
                  value={everyMinutes}
                  onChange={(e) => setEveryMinutes(Number(e.target.value))}
                  className={fieldCls}
                />
              </div>
            )}

            {scheduleKind === 'daily' && (
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className={labelCls}>Hour (0-23)</label>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={dailyHour}
                    onChange={(e) => setDailyHour(Number(e.target.value))}
                    className={fieldCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Minute (0-59)</label>
                  <input
                    type="number"
                    min={0}
                    max={59}
                    value={dailyMinute}
                    onChange={(e) => setDailyMinute(Number(e.target.value))}
                    className={fieldCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>IANA Timezone</label>
                  <select value={timezone} onChange={(e) => setTimezone(e.target.value)} className={fieldCls}>
                    {TIMEZONE_OPTIONS.map((tz) => (
                      <option key={tz} value={tz}>{tz}</option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {scheduleKind === 'cron' && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className={labelCls}>5-Part Cron (min hr dom mon dow)</label>
                    <input
                      type="text"
                      value={cronExpr}
                      onChange={(e) => setCronExpr(e.target.value)}
                      placeholder="0 8 * * 1-5"
                      className={`${fieldCls} font-mono`}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>IANA Timezone</label>
                    <select value={timezone} onChange={(e) => setTimezone(e.target.value)} className={fieldCls}>
                      {TIMEZONE_OPTIONS.map((tz) => (
                        <option key={tz} value={tz}>{tz}</option>
                      ))}
                    </select>
                  </div>
                </div>
                {cronPreview && (
                  <div
                    className={`rounded-lg border px-3 py-2 text-[11px] ${
                      cronPreview.valid
                        ? isLight
                          ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800'
                          : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                        : 'border-rose-500/35 bg-rose-500/10 text-rose-500'
                    }`}
                  >
                    {cronPreview.valid && cronPreview.nextRuns ? (
                      <div>
                        <p className="font-semibold flex items-center gap-1.5 mb-1">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Next 5 Scheduled Runs ({timezone})
                        </p>
                        <div className="grid grid-cols-1 gap-0.5 sm:grid-cols-2 font-mono text-[10.5px]">
                          {cronPreview.nextRuns.map((iso) => (
                            <span key={iso}>
                              {new Date(iso).toLocaleString(undefined, {
                                timeZone: timezone,
                                weekday: 'short',
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <span>{cronPreview.error}</span>
                    )}
                  </div>
                )}
              </div>
            )}

            {scheduleKind === 'event' && (
              <div>
                <label className={labelCls}>Webhook Event Hint</label>
                <input
                  type="text"
                  value={eventHint}
                  onChange={(e) => setEventHint(e.target.value)}
                  placeholder="pull_request.opened"
                  className={`${fieldCls} font-mono`}
                />
              </div>
            )}

            {scheduleKind === 'once' && (
              <div className="max-w-xs">
                <label className={labelCls}>Run Once At</label>
                <input
                  type="datetime-local"
                  value={onceAt}
                  onChange={(e) => setOnceAt(e.target.value)}
                  className={fieldCls}
                />
              </div>
            )}

            {/* Pre-AI Quiet Skip */}
            <div className={`pt-2 border-t grid grid-cols-1 gap-3 sm:grid-cols-3 ${isLight ? 'border-slate-100' : 'border-white/8'}`}>
              <div>
                <label className={labelCls}>Pre-AI Change Check</label>
                <select
                  value={preCheckMode}
                  onChange={(e) => setPreCheckMode(e.target.value as 'none' | 'url_changed')}
                  className={fieldCls}
                >
                  <option value="none">Always run steps</option>
                  <option value="url_changed">Skip AI ("quiet") if URL unchanged</option>
                </select>
              </div>
              {preCheckMode === 'url_changed' && (
                <div className="sm:col-span-2">
                  <label className={labelCls}>Watched Public HTTPS URL</label>
                  <input
                    type="url"
                    value={preCheckUrl}
                    onChange={(e) => setPreCheckUrl(e.target.value)}
                    placeholder="https://example.com"
                    className={fieldCls}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Ordered Multi-Step Pipeline */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider">
                  Ordered Workflow Steps ({steps.length})
                </h3>
                <p className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-white/50'}`}>
                  Each step passes its output forward to subsequent steps in sequence.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(STEP_TYPE_META) as WorkflowStepType[]).map((stType) => {
                  const Icon = STEP_TYPE_META[stType].icon;
                  return (
                    <button
                      key={stType}
                      type="button"
                      onClick={() => setSteps((prev) => [...prev, createEmptyStep(stType)])}
                      className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                        isLight
                          ? 'border-slate-200 bg-white text-slate-700 hover:border-[var(--m-accent)] hover:text-slate-900'
                          : 'border-white/12 bg-white/[0.04] text-white/80 hover:border-white/30 hover:text-white'
                      }`}
                    >
                      <Plus className="h-3 w-3" />
                      <Icon className="h-3 w-3 opacity-75" />
                      <span>{STEP_TYPE_META[stType].label.split(' ')[0]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              {steps.map((step, idx) => {
                const meta = STEP_TYPE_META[step.type];
                const Icon = meta.icon;
                return (
                  <div
                    key={step.id}
                    className={`rounded-xl border p-3.5 space-y-3 ${
                      isLight ? 'border-slate-200/90 bg-white' : 'border-white/10 bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span
                          className={`grid h-6 w-6 shrink-0 place-items-center rounded-md text-[11px] font-mono font-bold ${
                            isLight ? 'bg-slate-100 text-slate-700' : 'bg-white/10 text-white/85'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--m-accent)]" />
                        <input
                          type="text"
                          value={step.name}
                          onChange={(e) => updateStep(idx, { name: e.target.value })}
                          className={`min-w-0 flex-1 bg-transparent text-xs font-semibold focus:outline-none border-b border-transparent focus:border-[var(--m-accent)] py-0.5`}
                        />
                        <span
                          className={`shrink-0 text-[10px] font-mono uppercase tracking-wider ${
                            isLight ? 'text-slate-400' : 'text-white/45'
                          }`}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveStep(idx, -1)}
                          disabled={idx === 0}
                          className="p-1 opacity-60 hover:opacity-100 disabled:opacity-25"
                          title="Move step up"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveStep(idx, 1)}
                          disabled={idx === steps.length - 1}
                          className="p-1 opacity-60 hover:opacity-100 disabled:opacity-25"
                          title="Move step down"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeStep(idx)}
                          className="p-1 text-rose-500/70 hover:text-rose-500"
                          title="Remove step"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Step-type specific configuration */}
                    {(step.type === 'http_check' || step.type === 'browser_extract' || step.type === 'webhook_notify') && (
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <div>
                          <label className={labelCls}>Target HTTPS URL</label>
                          <input
                            type="url"
                            value={step.url || ''}
                            onChange={(e) => updateStep(idx, { url: e.target.value })}
                            placeholder="https://example.com"
                            className={fieldCls}
                          />
                        </div>
                        {step.type === 'http_check' && (
                          <div>
                            <label className={labelCls}>Expected Keyword (optional)</label>
                            <input
                              type="text"
                              value={step.matchText || ''}
                              onChange={(e) => updateStep(idx, { matchText: e.target.value })}
                              placeholder="Fail step if text missing"
                              className={fieldCls}
                            />
                          </div>
                        )}
                        {step.type === 'browser_extract' && (
                          <div>
                            <label className={labelCls}>CSS Selector (optional)</label>
                            <input
                              type="text"
                              value={step.selector || 'body'}
                              onChange={(e) => updateStep(idx, { selector: e.target.value })}
                              placeholder="main, article, body"
                              className={`${fieldCls} font-mono`}
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {(step.type === 'ai_reasoning' || step.type === 'agent_handoff') && (
                      <div className="space-y-2.5">
                        {step.type === 'agent_handoff' && (
                          <div className="max-w-xs">
                            <label className={labelCls}>Delegate to Pacer</label>
                            <select
                              value={step.agentId || 'archivist'}
                              onChange={(e) => updateStep(idx, { agentId: e.target.value })}
                              className={fieldCls}
                            >
                              {pacers.length > 0
                                ? pacers.map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.name} — {p.role}
                                    </option>
                                  ))
                                : WORKFLOW_AGENT_OPTIONS.map((a) => (
                                    <option key={a.id} value={a.id}>
                                      {a.name} — {a.role}
                                    </option>
                                  ))}
                            </select>
                          </div>
                        )}
                        <div>
                          <label className={labelCls}>Step Instruction</label>
                          <textarea
                            rows={2}
                            value={step.prompt || ''}
                            onChange={(e) => updateStep(idx, { prompt: e.target.value })}
                            placeholder="What should the model analyze, verify, or draft from prior step outputs?"
                            className={fieldCls}
                          />
                        </div>
                      </div>
                    )}

                    {step.type === 'approval_gate' && (
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                        <div className="sm:col-span-2">
                          <label className={labelCls}>Approval Question</label>
                          <input
                            type="text"
                            value={step.approvalPrompt || ''}
                            onChange={(e) => updateStep(idx, { approvalPrompt: e.target.value })}
                            placeholder="Approve publishing or continuing?"
                            className={fieldCls}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>Risk Level</label>
                          <select
                            value={step.riskLevel || 'medium'}
                            onChange={(e) =>
                              updateStep(idx, { riskLevel: e.target.value as 'low' | 'medium' | 'high' })
                            }
                            className={fieldCls}
                          >
                            <option value="low">Low</option>
                            <option value="medium">Medium</option>
                            <option value="high">High</option>
                          </select>
                        </div>
                      </div>
                    )}

                    {step.type === 'phone_call' && (
                      <div className="space-y-2.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-mono text-amber-600 dark:text-amber-300">
                          <ShieldOff className="h-3.5 w-3.5 shrink-0" />
                          <span>Zero Payment Access Enforced — any card hold or deposit triggers a Payment Handoff Gate.</span>
                        </div>
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                          <div>
                            <label className={labelCls}>Business Name</label>
                            <input
                              type="text"
                              value={step.businessName || ''}
                              onChange={(e) => updateStep(idx, { businessName: e.target.value })}
                              placeholder="e.g., Osteria Verbena"
                              className={fieldCls}
                            />
                          </div>
                          <div>
                            <label className={labelCls}>Business Phone Number</label>
                            <input
                              type="tel"
                              value={step.phoneNumber || ''}
                              onChange={(e) => updateStep(idx, { phoneNumber: e.target.value })}
                              placeholder="+14155550199"
                              className={`${fieldCls} font-mono`}
                            />
                          </div>
                          <div>
                            <label className={labelCls}>Business Category</label>
                            <select
                              value={step.callCategory || 'restaurant_reservation'}
                              onChange={(e) =>
                                updateStep(idx, {
                                  callCategory: e.target.value as BusinessCallCategory,
                                })
                              }
                              className={fieldCls}
                            >
                              <option value="restaurant_reservation">Restaurant Reservation</option>
                              <option value="hair_salon">Hair Salon</option>
                              <option value="spa_wellness">Spa &amp; Wellness</option>
                              <option value="home_auto_service">Home / Auto Service</option>
                              <option value="medical_dental">Medical / Dental</option>
                              <option value="local_shop">Local Shop / Order</option>
                            </select>
                          </div>
                        </div>
                        <div>
                          <label className={labelCls}>Call Objective (Availability / Inquiry)</label>
                          <textarea
                            rows={2}
                            value={step.callObjective || ''}
                            onChange={(e) => updateStep(idx, { callObjective: e.target.value })}
                            placeholder="What should your Pacer ask on this call?"
                            className={fieldCls}
                          />
                        </div>
                        <label className="flex items-center gap-2 cursor-pointer text-xs">
                          <input
                            type="checkbox"
                            checked={Boolean(step.requiresPaymentHandoff)}
                            onChange={(e) =>
                              updateStep(idx, { requiresPaymentHandoff: e.target.checked })
                            }
                            className="h-4 w-4 accent-[var(--m-accent)] rounded"
                          />
                          <span>Pause at Mandatory Payment Handoff Gate if business asks for a card hold or deposit</span>
                        </label>
                      </div>
                    )}

                    {step.type === 'pacer_skill' && (
                      <div className="space-y-2.5">
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                          <div>
                            <label className={labelCls}>Action Pacer Skill</label>
                            <select
                              value={step.skillId || 'pacer-research-retrieval'}
                              onChange={(e) => {
                                const sk = PACER_ACTION_SKILLS.find((s) => s.id === e.target.value);
                                updateStep(idx, {
                                  skillId: e.target.value,
                                  serviceId: sk?.requiredServices[0] || step.serviceId,
                                  irreversibleAction: Boolean(sk?.hardToReverse),
                                  requiresPaymentHandoff: Boolean(sk?.requiresPaymentHandoff),
                                });
                              }}
                              className={fieldCls}
                            >
                              {PACER_ACTION_SKILLS.map((sk) => (
                                <option key={sk.id} value={sk.id}>
                                  {sk.name}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className={labelCls}>Connected Service</label>
                            <select
                              value={step.serviceId || 'web-browser'}
                              onChange={(e) =>
                                updateStep(idx, {
                                  serviceId: e.target.value,
                                  requiresPaymentHandoff:
                                    e.target.value === 'payments' ? true : step.requiresPaymentHandoff,
                                })
                              }
                              className={fieldCls}
                            >
                              {PACER_SERVICE_CONNECTIONS.map((svc) => (
                                <option key={svc.id} value={svc.id}>
                                  {svc.name} ({svc.minPlan})
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className={labelCls}>Autonomy Mode</label>
                            <select
                              value={step.actionAutonomyOverride || ''}
                              onChange={(e) =>
                                updateStep(idx, {
                                  actionAutonomyOverride:
                                    (e.target.value as PacerAutonomyMode) || undefined,
                                })
                              }
                              className={fieldCls}
                            >
                              <option value="">Use Pacer default</option>
                              <option value="draft_only">Draft-Only</option>
                              <option value="ask_approval">Ask Approval Before Acting</option>
                              <option value="autonomous_defined">Autonomous (Defined Work)</option>
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          <div>
                            <label className={labelCls}>Recipient / Record / Vendor Target</label>
                            <input
                              type="text"
                              value={step.recipientOrTarget || ''}
                              onChange={(e) => updateStep(idx, { recipientOrTarget: e.target.value })}
                              placeholder="e.g., vendor@example.com, CRM Deal #12, or Drive folder"
                              className={fieldCls}
                            />
                          </div>
                          <div>
                            <label className={labelCls}>Estimated Amount (optional — triggers Payment Gate)</label>
                            <input
                              type="text"
                              value={step.estimatedAmount || ''}
                              onChange={(e) => updateStep(idx, { estimatedAmount: e.target.value })}
                              placeholder="e.g., $145.00"
                              className={fieldCls}
                            />
                          </div>
                        </div>

                        <div>
                          <label className={labelCls}>Outcome Instruction</label>
                          <textarea
                            rows={2}
                            value={step.prompt || ''}
                            onChange={(e) => updateStep(idx, { prompt: e.target.value })}
                            placeholder="What concrete job or deliverable should the Action Pacer complete here?"
                            className={fieldCls}
                          />
                        </div>

                        <label className="flex items-center gap-2 cursor-pointer text-xs">
                          <input
                            type="checkbox"
                            checked={Boolean(step.irreversibleAction)}
                            onChange={(e) =>
                              updateStep(idx, { irreversibleAction: e.target.checked })
                            }
                            className="h-4 w-4 accent-[var(--m-accent)] rounded"
                          />
                          <span>Hard-to-reverse action (always pause for human approval before executing)</span>
                        </label>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200/60 dark:border-white/10">
            <button
              type="button"
              onClick={onClose}
              className={`rounded-lg border px-4 py-2 text-xs font-medium transition ${
                isLight
                  ? 'border-slate-200 text-slate-700 hover:bg-slate-100'
                  : 'border-white/12 text-white/75 hover:bg-white/10'
              }`}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg m-gradient-bg px-5 py-2 text-xs font-semibold text-white shadow-sm transition hover:opacity-95 disabled:opacity-50"
            >
              {saving ? 'Saving…' : initialRoutine ? 'Save Changes' : 'Create Workflow'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
