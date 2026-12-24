import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Workflow, Play, Plus, Upload, Download, Copy, Trash2, Edit3,
  Power, Zap, Clock, Webhook, Eye, FileText, Activity, ShieldAlert,
  Loader2, Sparkles, CheckCircle2, Cpu, PhoneCall, MessageSquare, Sliders, Volume2
} from 'lucide-react';
import { resolvePacerPersonaIdentity } from '@/lib/personaIdentity';
import { speakAsPersona, useVoicePlayback } from '@/lib/voiceSpeaker';
import { Emoji3DAvatar } from '@/components/common/Emoji3DAvatar';
import type { UserProfile } from '@/data/schemas';
import { isLightTheme } from '@/data/intake';
import {
  exportRoutineToMarkdown,
  PACER_ACTION_SKILLS,
  WORKFLOW_AGENT_OPTIONS,
  WORKFLOW_STARTER_TEMPLATES,
  type WorkflowRoutine,
  type WorkflowSSEEvent,
  type WorkflowWorkspaceState,
} from '@/data/workflowTypes';
import {
  cancelWorkflowRun,
  checkWorkflowWaitNow,
  controlPacerComputer,
  createWorkflowPacer,
  createWorkflowRoutine,
  createWorkflowSavedStep,
  createWorkflowWait,
  createWorkflowWebhook,
  deleteWorkflowRoutine,
  deleteWorkflowSavedStep,
  deleteWorkflowWait,
  deleteWorkflowWebhook,
  duplicateWorkflowRoutine,
  executePacerSkill,
  fetchWorkflowState,
  importPlaybookMarkdown,
  initiateBusinessCall,
  markWorkflowBriefRead,
  replayWorkflowSavedStep,
  resolveWorkflowApproval,
  runWorkflowRoutineNow,
  sendDirectPacerMessage,
  sendRoutinePacerMessage,
  simulateWorkflowWebhook,
  subscribeWorkflowEvents,
  updateWorkflowPacer,
  updateWorkflowRoutine,
  updateWorkflowWebhook,
} from '@/lib/workflowsApi';
import { WorkflowBuilderModal } from './workflows/WorkflowBuilderModal';
import { WorkflowRunsPanel } from './workflows/WorkflowRunsPanel';
import { WorkflowWebhooksPanel } from './workflows/WorkflowWebhooksPanel';
import { WorkflowWaitsPanel } from './workflows/WorkflowWaitsPanel';
import { PlaybookImportModal, WorkflowPlaybooksPanel } from './workflows/WorkflowPlaybooksPanel';
import { WorkflowPacersPanel } from './workflows/WorkflowPacersPanel';
import { WorkflowPacerSkillsPanel } from './workflows/WorkflowPacerSkillsPanel';
import { WorkflowPhoneConciergePanel } from './workflows/WorkflowPhoneConciergePanel';
import { RoutinePacerChatDrawer } from './workflows/RoutinePacerChatDrawer';

type SubView = 'routines' | 'pacers' | 'skills' | 'calls' | 'runs' | 'webhooks' | 'waits' | 'brief';

interface WorkflowsStudioProps {
  profile: UserProfile;
}

function formatScheduleLabel(routine: WorkflowRoutine): string {
  const s = routine.schedule;
  if (s.kind === 'manual') return 'Manual run';
  if (s.kind === 'interval') return `Every ${s.everyMinutes}m`;
  if (s.kind === 'daily') {
    return `Daily ${String(s.hour).padStart(2, '0')}:${String(s.minute).padStart(2, '0')} (${s.timezone})`;
  }
  if (s.kind === 'cron') return `Cron ${s.expression} (${s.timezone})`;
  if (s.kind === 'event') return `Event: ${s.eventHint || 'webhook'}`;
  if (s.kind === 'once') return `Once: ${new Date(s.runAt).toLocaleString()}`;
  return 'Manual';
}

export const WorkflowsStudio: React.FC<WorkflowsStudioProps> = ({ profile }) => {
  const isLight = isLightTheme(profile);
  const voicePlayback = useVoicePlayback();

  const [subView, setSubView] = useState<SubView>('routines');
  const [state, setState] = useState<WorkflowWorkspaceState | null>(null);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);

  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingRoutine, setEditingRoutine] = useState<WorkflowRoutine | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [runningRoutineId, setRunningRoutineId] = useState<string | null>(null);
  const [chatRoutineId, setChatRoutineId] = useState<string | null>(null);
  const [chatPacerId, setChatPacerId] = useState<string | null>(null);
  const [selectedSkillPacerId, setSelectedSkillPacerId] = useState<string | null>(null);

  const flashBanner = useCallback((text: string, kind: 'info' | 'error' = 'info') => {
    setBanner({ kind, text });
    window.setTimeout(() => {
      setBanner((cur) => (cur?.text === text ? null : cur));
    }, 4200);
  }, []);

  const refreshState = useCallback(async () => {
    try {
      const next = await fetchWorkflowState();
      setState(next);
    } catch (err) {
      flashBanner(err instanceof Error ? err.message : 'Failed to load workflows.', 'error');
    } finally {
      setLoading(false);
    }
  }, [flashBanner]);

  useEffect(() => {
    void refreshState();

    const unsubscribe = subscribeWorkflowEvents((ev: WorkflowSSEEvent) => {
      if (ev.type === 'snapshot') {
        setState(ev.state);
        setLoading(false);
        return;
      }
      if (ev.type === 'run.updated') {
        setState((prev) => {
          if (!prev) return prev;
          const exists = prev.runs.some((r) => r.runId === ev.run.runId);
          const nextRuns = exists
            ? prev.runs.map((r) => (r.runId === ev.run.runId ? ev.run : r))
            : [ev.run, ...prev.runs].slice(0, 50);
          return { ...prev, runs: nextRuns };
        });
        return;
      }
      if (ev.type === 'approval.requested') {
        setState((prev) => {
          if (!prev) return prev;
          const filtered = prev.approvals.filter((a) => a.requestId !== ev.approval.requestId);
          return { ...prev, approvals: [ev.approval, ...filtered].slice(0, 30) };
        });
        return;
      }
      if (ev.type === 'approval.resolved') {
        setState((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            approvals: prev.approvals.map((a) =>
              a.requestId === ev.approval.requestId ? ev.approval : a,
            ),
          };
        });
        return;
      }
      if (ev.type === 'wait.updated') {
        setState((prev) => {
          if (!prev) return prev;
          const exists = prev.waits.some((w) => w.id === ev.wait.id);
          const nextWaits = exists
            ? prev.waits.map((w) => (w.id === ev.wait.id ? ev.wait : w))
            : [ev.wait, ...prev.waits];
          return { ...prev, waits: nextWaits };
        });
        return;
      }
      if (ev.type === 'webhook.attempt') {
        setState((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            webhookAttempts: [ev.attempt, ...prev.webhookAttempts].slice(0, 50),
          };
        });
        return;
      }
      if (ev.type === 'brief.added') {
        setState((prev) => {
          if (!prev) return prev;
          return { ...prev, briefs: [ev.brief, ...prev.briefs].slice(0, 40) };
        });
        return;
      }
      if (ev.type === 'pacer.updated') {
        setState((prev) => {
          if (!prev) return prev;
          const exists = prev.pacers.some((p) => p.id === ev.pacer.id);
          const nextPacers = exists
            ? prev.pacers.map((p) => (p.id === ev.pacer.id ? ev.pacer : p))
            : [...prev.pacers, ev.pacer];
          return { ...prev, pacers: nextPacers };
        });
        return;
      }
      if (ev.type === 'call.updated') {
        setState((prev) => {
          if (!prev) return prev;
          const exists = prev.phoneCalls.some((c) => c.callId === ev.call.callId);
          const nextCalls = exists
            ? prev.phoneCalls.map((c) => (c.callId === ev.call.callId ? ev.call : c))
            : [ev.call, ...prev.phoneCalls].slice(0, 40);
          return { ...prev, phoneCalls: nextCalls };
        });
        return;
      }
      if (ev.type === 'chat.message') {
        setState((prev) => {
          if (!prev) return prev;
          const list = prev.routineChats[ev.message.routineId] || [];
          if (list.some((m) => m.id === ev.message.id)) return prev;
          return {
            ...prev,
            routineChats: {
              ...prev.routineChats,
              [ev.message.routineId]: [...list, ev.message].slice(-50),
            },
          };
        });
        return;
      }
      if (ev.type === 'pacer.chat.message') {
        setState((prev) => {
          if (!prev) return prev;
          const existingChats = prev.pacerChats || {};
          const list = existingChats[ev.message.pacerId] || [];
          if (list.some((m) => m.id === ev.message.id)) return prev;
          return {
            ...prev,
            pacerChats: {
              ...existingChats,
              [ev.message.pacerId]: [...list, ev.message].slice(-60),
            },
          };
        });
        return;
      }
      if (ev.type === 'state.changed') {
        void refreshState();
      }
    });

    return () => unsubscribe();
  }, [refreshState]);

  const pendingApprovalsCount = useMemo(
    () => (state?.approvals || []).filter((a) => a.status === 'pending').length,
    [state?.approvals],
  );

  const unreadBriefsCount = useMemo(
    () => (state?.briefs || []).filter((b) => !b.read).length,
    [state?.briefs],
  );

  const activeWaitsCount = useMemo(
    () => (state?.waits || []).filter((w) => w.status === 'active').length,
    [state?.waits],
  );

  const handleSaveRoutine = async (payload: Partial<WorkflowRoutine>, editingId?: string) => {
    if (editingId) {
      await updateWorkflowRoutine(editingId, payload);
      flashBanner(`Updated "${payload.name}".`);
    } else {
      await createWorkflowRoutine(payload);
      flashBanner(`Created workflow "${payload.name}".`);
    }
    await refreshState();
  };

  const handleRunRoutine = async (routine: WorkflowRoutine) => {
    setRunningRoutineId(routine.id);
    try {
      await runWorkflowRoutineNow(routine.id, false);
      setSubView('runs');
      flashBanner(`Started "${routine.name}".`);
    } catch (err) {
      flashBanner(err instanceof Error ? err.message : 'Run failed.', 'error');
    } finally {
      setRunningRoutineId(null);
    }
  };

  const handleExportMarkdown = (routine: WorkflowRoutine) => {
    const md = exportRoutineToMarkdown(routine);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${routine.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    flashBanner(`Exported "${routine.name}" as portable .md playbook (zero secrets included).`);
  };

  const handleSaveAsDeterministicStep = async (routine: WorkflowRoutine) => {
    const phrase = routine.name.toLowerCase().replace(/[^a-z0-9\s]+/g, '').trim();
    await createWorkflowSavedStep({
      routineId: routine.id,
      phrase: phrase || 'replay workflow',
      name: routine.name,
    });
    flashBanner(`Saved "${routine.name}" for 0-AI deterministic replay.`);
    await refreshState();
  };

  const handleInstallTemplate = async (templateIndex: number) => {
    const tpl = WORKFLOW_STARTER_TEMPLATES[templateIndex];
    if (!tpl) return;
    await createWorkflowRoutine({ ...tpl.routine, enabled: false });
    setShowTemplates(false);
    flashBanner(`Added template "${tpl.name}" (paused until enabled).`);
    await refreshState();
  };

  const cardCls = isLight
    ? 'rounded-xl border border-slate-200/85 bg-white/90 text-slate-900 shadow-xs'
    : 'rounded-xl border border-white/10 bg-zinc-900/75 text-white';

  const awaitingPaymentCallsCount = useMemo(
    () => (state?.phoneCalls || []).filter((c) => c.status === 'awaiting_payment_handoff').length,
    [state?.phoneCalls],
  );

  const navItems: Array<{ id: SubView; label: string; icon: React.ElementType; count?: number; alert?: boolean }> = [
    { id: 'routines', label: 'Pacer Workflows', icon: Workflow, count: state?.routines.length },
    { id: 'pacers', label: 'Pacers & Cloud VMs', icon: Cpu, count: state?.pacers.length },
    { id: 'skills', label: 'Pacer Skills', icon: Sliders, count: PACER_ACTION_SKILLS.length },
    {
      id: 'calls',
      label: 'Phone Concierge',
      icon: PhoneCall,
      count: awaitingPaymentCallsCount > 0 ? awaitingPaymentCallsCount : state?.phoneCalls.length,
      alert: awaitingPaymentCallsCount > 0,
    },
    {
      id: 'runs',
      label: 'Runs & Approvals',
      icon: Activity,
      count: pendingApprovalsCount > 0 ? pendingApprovalsCount : state?.runs.length,
      alert: pendingApprovalsCount > 0,
    },
    { id: 'webhooks', label: 'Webhooks', icon: Webhook, count: state?.webhooks.length },
    { id: 'waits', label: 'Zero-AI Waits', icon: Eye, count: activeWaitsCount || undefined },
    { id: 'brief', label: 'Saved Steps & Brief', icon: FileText, count: unreadBriefsCount || undefined },
  ];

  return (
    <div
      className={`flex h-full flex-col overflow-hidden ${
        isLight ? 'bg-white/45 text-slate-900' : 'bg-zinc-950/55 text-white'
      }`}
    >
      {/* Top Studio Header */}
      <div
        className={`shrink-0 border-b px-6 py-4 backdrop-blur-md ${
          isLight ? 'border-rose-200/60 bg-white/75' : 'border-white/10 bg-zinc-950/75'
        }`}
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-lg font-semibold tracking-tight">
              Pacers Studio
            </h1>
            <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-white/55'}`}>
              Every Pacer runs on its own isolated Cloud Computer, communicates directly from desktop or Phone Remote with its own 3D emoji and Gemini voice, and enforces zero payment access.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                isLight
                  ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  : 'border-white/15 bg-white/[0.04] text-white/85 hover:bg-white/10'
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Import .md</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingRoutine(null);
                setBuilderOpen(true);
              }}
              className="flex items-center gap-1.5 rounded-lg m-gradient-bg px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:opacity-95"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Workflow</span>
            </button>
          </div>
        </div>

        {/* Sub-Navigation */}
        <div className="mx-auto mt-4 flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1">
            {navItems.map((item) => {
              const active = subView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSubView(item.id)}
                  className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? isLight
                        ? 'bg-slate-900 text-white font-semibold'
                        : 'bg-white text-slate-950 font-semibold'
                      : isLight
                      ? 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      : 'text-white/65 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <item.icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                  {typeof item.count === 'number' && item.count > 0 && (
                    <span
                      className={`font-mono text-[10.5px] ${
                        item.alert
                          ? 'text-amber-400 font-bold'
                          : active
                          ? 'opacity-75'
                          : 'opacity-55'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {pendingApprovalsCount > 0 && subView !== 'runs' && (
            <button
              type="button"
              onClick={() => setSubView('runs')}
              className="flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-600 dark:text-amber-300"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              <span>{pendingApprovalsCount} approval{pendingApprovalsCount === 1 ? '' : 's'} waiting</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Scrollable Stage */}
      <div className="m-scroll flex-1 overflow-y-auto px-6 py-6">
        <div className="mx-auto max-w-6xl space-y-5">
          {banner && (
            <div
              className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-medium ${
                banner.kind === 'error'
                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-500'
                  : isLight
                  ? 'border-emerald-200 bg-emerald-50/80 text-emerald-800'
                  : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              }`}
            >
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                {banner.text}
              </span>
              <button type="button" onClick={() => setBanner(null)} className="text-[11px] opacity-65 hover:opacity-100">
                Dismiss
              </button>
            </div>
          )}

          {loading || !state ? (
            <div className="flex items-center justify-center py-20 text-xs opacity-65 gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Loading workflow harness…</span>
            </div>
          ) : (
            <>
              {/* VIEW 1: Routines & Templates */}
              {subView === 'routines' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-xs font-semibold uppercase tracking-wider">
                        Active & Draft Routines ({state.routines.length})
                      </h2>
                      <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-white/55'}`}>
                        Run on demand, schedule via 5-part cron + IANA timezone, or trigger from webhooks and waits.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowTemplates((v) => !v)}
                      className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                        isLight
                          ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          : 'border-white/12 bg-white/[0.04] text-white/80 hover:bg-white/10'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[var(--m-accent)]" />
                      <span>{showTemplates ? 'Hide Starter Templates' : 'Browse Starter Templates'}</span>
                    </button>
                  </div>

                  {showTemplates && (
                    <div
                      className={`grid grid-cols-1 gap-3 rounded-xl border p-4 md:grid-cols-2 lg:grid-cols-3 ${
                        isLight ? 'border-rose-200/80 bg-rose-50/40' : 'border-white/10 bg-white/[0.02]'
                      }`}
                    >
                      {WORKFLOW_STARTER_TEMPLATES.map((tpl, idx) => (
                        <div key={tpl.id} className={`${cardCls} p-4 flex flex-col justify-between gap-3`}>
                          <div>
                            <p className="text-[10.5px] font-mono uppercase tracking-wider text-[var(--m-accent)] font-semibold">
                              {tpl.category}
                            </p>
                            <p className="mt-1 text-xs font-semibold">{tpl.name}</p>
                            <p className={`mt-1 text-[11.5px] leading-relaxed ${isLight ? 'text-slate-600' : 'text-white/60'}`}>
                              {tpl.description}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleInstallTemplate(idx)}
                            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                              isLight
                                ? 'border-slate-200 bg-slate-50 text-slate-800 hover:border-[var(--m-accent)]'
                                : 'border-white/12 bg-white/[0.04] text-white/85 hover:bg-white/10'
                            }`}
                          >
                            Add Template
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-3">
                    {state.routines.map((rt) => {
                      const pacer =
                        (rt.pacerId ? state.pacers.find((p) => p.id === rt.pacerId) : undefined) ||
                        state.pacers.find((p) => p.archetypeId === rt.botId) ||
                        state.pacers[0];
                      const agent = WORKFLOW_AGENT_OPTIONS.find((a) => a.id === rt.botId);
                      const displayPacerName = rt.pacerName || pacer?.name || agent?.name || rt.botId;
                      const chatCount = (state.routineChats[rt.id] || []).length;
                      const pacerIdentity = resolvePacerPersonaIdentity({
                        id: pacer?.id,
                        agentId: pacer?.archetypeId || rt.botId,
                        name: displayPacerName,
                        emoji3dId: rt.pacerEmoji3dId || pacer?.emoji3dId,
                        voiceName: rt.pacerVoiceName || pacer?.voiceName,
                      });
                      const routineSpeakerId = `routine-pacer:${rt.id}`;
                      const isRoutinePacerSpeaking =
                        voicePlayback.speakerId === routineSpeakerId &&
                        voicePlayback.status !== 'idle';
                      return (
                        <div key={rt.id} className={`${cardCls} p-5 space-y-3.5`}>
                          <div className="flex flex-wrap items-start justify-between gap-4">
                            <div className="flex items-start gap-3 min-w-0 flex-1">
                              <Emoji3DAvatar
                                preset={pacerIdentity.emoji3d}
                                size={44}
                                speaking={isRoutinePacerSpeaking}
                                active={rt.enabled}
                                onClick={() =>
                                  void speakAsPersona({
                                    speakerId: routineSpeakerId,
                                    text: `Hi, I am ${displayPacerName}, assigned to ${rt.name}. ${pacerIdentity.voice.previewLine}`,
                                    voiceName: pacerIdentity.voice.name,
                                    voiceStyle: pacer?.voiceStyle || pacerIdentity.voice.stylePrompt,
                                    toggle: true,
                                  })
                                }
                                title={`Click to hear ${displayPacerName} (${pacerIdentity.voice.name})`}
                              />
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-2.5">
                                  <h3 className="text-sm font-semibold">{rt.name}</h3>
                                  <span
                                    className={`text-[11px] font-mono font-semibold ${
                                      rt.enabled ? 'text-emerald-500' : isLight ? 'text-slate-400' : 'text-white/40'
                                    }`}
                                  >
                                    {rt.enabled ? '● Active' : '○ Paused'}
                                  </span>
                                  <span className={`text-[11px] font-mono ${isLight ? 'text-slate-600' : 'text-white/65'}`}>
                                    · Pacer: <strong className="font-semibold">{displayPacerName}</strong>
                                    {pacer ? ` (${pacer.cloudComputer.instanceId})` : ''}
                                    {rt.target === 'room-goal' ? ' · Multi-Pacer Room' : ''}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void speakAsPersona({
                                        speakerId: routineSpeakerId,
                                        text: `Hi, I am ${displayPacerName}. ${pacerIdentity.voice.previewLine}`,
                                        voiceName: pacerIdentity.voice.name,
                                        voiceStyle: pacer?.voiceStyle || pacerIdentity.voice.stylePrompt,
                                        toggle: true,
                                      })
                                    }
                                    className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-mono transition ${
                                      isRoutinePacerSpeaking
                                        ? 'bg-amber-500 text-white'
                                        : isLight
                                          ? 'bg-amber-50 text-amber-800 border border-amber-200/80 hover:bg-amber-100'
                                          : 'bg-amber-500/15 text-amber-300 border border-amber-400/30 hover:bg-amber-500/25'
                                    }`}
                                    title={`Hear ${displayPacerName} speak (${pacerIdentity.voice.name})`}
                                  >
                                    <Volume2 className="h-2.5 w-2.5" />
                                    <span>{pacerIdentity.voice.name}</span>
                                  </button>
                                </div>
                                <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-600' : 'text-white/65'}`}>
                                  {rt.description || rt.prompt}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => setChatRoutineId(rt.id)}
                                className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                                  isLight
                                    ? 'border-slate-200 bg-white text-slate-800 hover:border-[var(--m-accent)]'
                                    : 'border-white/15 bg-white/[0.05] text-white hover:bg-white/10'
                                }`}
                                title={`Direct 1-on-1 chat with ${displayPacerName}`}
                              >
                                <MessageSquare className="h-3.5 w-3.5 text-[var(--m-accent)]" />
                                <span>Chat with {displayPacerName.split('—')[0].trim()}</span>
                                {chatCount > 0 && (
                                  <span className="font-mono text-[10px] opacity-65">({chatCount})</span>
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={runningRoutineId === rt.id}
                                onClick={() => void handleRunRoutine(rt)}
                                className="flex items-center gap-1.5 rounded-lg m-gradient-bg px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-95 disabled:opacity-50"
                              >
                                <Play className="h-3 w-3" /> Run Now
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void updateWorkflowRoutine(rt.id, { enabled: !rt.enabled }).then(() =>
                                    refreshState(),
                                  )
                                }
                                className={`rounded-lg border p-1.5 transition ${
                                  rt.enabled
                                    ? 'border-emerald-500/40 text-emerald-500 hover:bg-emerald-500/10'
                                    : isLight
                                    ? 'border-slate-200 text-slate-500 hover:bg-slate-100'
                                    : 'border-white/12 text-white/60 hover:bg-white/10'
                                }`}
                                title={rt.enabled ? 'Pause schedule' : 'Enable schedule'}
                              >
                                <Power className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingRoutine(rt);
                                  setBuilderOpen(true);
                                }}
                                className={`rounded-lg border p-1.5 transition ${
                                  isLight
                                    ? 'border-slate-200 text-slate-600 hover:bg-slate-100'
                                    : 'border-white/12 text-white/70 hover:bg-white/10'
                                }`}
                                title="Edit workflow steps"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleSaveAsDeterministicStep(rt)}
                                className={`rounded-lg border p-1.5 transition ${
                                  isLight
                                    ? 'border-slate-200 text-emerald-600 hover:bg-emerald-50'
                                    : 'border-white/12 text-emerald-400 hover:bg-emerald-500/10'
                                }`}
                                title="Save as 0-AI deterministic replay step"
                              >
                                <Zap className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleExportMarkdown(rt)}
                                className={`rounded-lg border p-1.5 transition ${
                                  isLight
                                    ? 'border-slate-200 text-slate-600 hover:bg-slate-100'
                                    : 'border-white/12 text-white/70 hover:bg-white/10'
                                }`}
                                title="Export portable .md playbook"
                              >
                                <Download className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void duplicateWorkflowRoutine(rt.id).then(() => {
                                    flashBanner(`Duplicated "${rt.name}".`);
                                    return refreshState();
                                  })
                                }
                                className={`rounded-lg border p-1.5 transition ${
                                  isLight
                                    ? 'border-slate-200 text-slate-600 hover:bg-slate-100'
                                    : 'border-white/12 text-white/70 hover:bg-white/10'
                                }`}
                                title="Duplicate workflow"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void deleteWorkflowRoutine(rt.id).then(() => {
                                    flashBanner(`Deleted "${rt.name}".`);
                                    return refreshState();
                                  })
                                }
                                className="rounded-lg border border-rose-500/30 p-1.5 text-rose-500 hover:bg-rose-500/10"
                                title="Delete workflow"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Ordered Pipeline Summary & Metadata */}
                          <div
                            className={`flex flex-wrap items-center justify-between gap-3 border-t pt-3 text-[11px] ${
                              isLight ? 'border-slate-100 text-slate-600' : 'border-white/8 text-white/60'
                            }`}
                          >
                            <div className="flex flex-wrap items-center gap-1.5 font-mono">
                              {rt.steps.map((s, idx) => (
                                <React.Fragment key={s.id}>
                                  <span className={isLight ? 'text-slate-800' : 'text-white/85'}>
                                    {idx + 1}. {s.name}
                                  </span>
                                  {idx < rt.steps.length - 1 && <span className="opacity-45">→</span>}
                                </React.Fragment>
                              ))}
                            </div>
                            <div className="flex flex-wrap items-center gap-3 font-mono text-[10.5px]">
                              <span className="flex items-center gap-1">
                                <Clock className="h-3 w-3 opacity-60" />
                                {formatScheduleLabel(rt)}
                              </span>
                              <span>· {rt.access}</span>
                              {rt.preCheck.mode === 'url_changed' && <span>· 0-AI pre-check</span>}
                              {rt.nextRunAt && rt.enabled && (
                                <span className="text-[var(--m-accent)]">
                                  · Next: {new Date(rt.nextRunAt).toLocaleString()}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* VIEW 2: Pacers & Isolated Cloud Computers */}
              {subView === 'pacers' && (
                <WorkflowPacersPanel
                  isLight={isLight}
                  pacers={state.pacers}
                  routines={state.routines}
                  onCreatePacer={async (payload) => {
                    const created = await createWorkflowPacer(payload);
                    flashBanner(
                      `Provisioned Pacer "${created.name}" on isolated Cloud Computer ${created.cloudComputer.instanceId}.`,
                    );
                    await refreshState();
                  }}
                  onUpdatePacer={async (id, patch) => {
                    const updated = await updateWorkflowPacer(id, patch);
                    flashBanner(`Updated Pacer "${updated.name}".`);
                    await refreshState();
                  }}
                  onControlComputer={async (id, action) => {
                    const updated = await controlPacerComputer(id, action);
                    flashBanner(
                      `Cloud Computer ${updated.cloudComputer.instanceId}: ${action.replace('_', ' ')} complete.`,
                    );
                  }}
                  onOpenPacerSkills={(pacerId) => {
                    setSelectedSkillPacerId(pacerId);
                    setSubView('skills');
                  }}
                  onChatWithPacer={(pacerId) => {
                    setChatRoutineId(null);
                    setChatPacerId(pacerId);
                  }}
                />
              )}

              {/* VIEW 2B: Action Pacer Skills, Autonomy & Permissioned Connections */}
              {subView === 'skills' && (
                <WorkflowPacerSkillsPanel
                  isLight={isLight}
                  pacers={state.pacers}
                  initialPacerId={selectedSkillPacerId}
                  onUpdatePacer={async (id, patch) => {
                    const updated = await updateWorkflowPacer(id, patch);
                    flashBanner(`Saved Action Pacer settings for "${updated.name}".`);
                    await refreshState();
                  }}
                  onExecuteSkill={async (pacerId, payload) => {
                    const run = await executePacerSkill(pacerId, payload);
                    setSubView('runs');
                    flashBanner(`Dispatched "${run.routineName}" inside ${run.cloudComputerInstanceId || 'Pacer VM'}.`);
                    await refreshState();
                  }}
                />
              )}

              {/* VIEW 3: Outbound Local Business Phone Concierge */}
              {subView === 'calls' && (
                <WorkflowPhoneConciergePanel
                  isLight={isLight}
                  pacers={state.pacers}
                  phoneCalls={state.phoneCalls}
                  telephonyConfigured={state.telephonyConfigured}
                  onPlaceCall={async (payload) => {
                    const call = await initiateBusinessCall(payload);
                    flashBanner(
                      call.requiresPaymentHandoff
                        ? `Call to ${call.businessName} paused at Payment Handoff Gate (0% Pacer payment access).`
                        : `${call.mode === 'live_twilio' ? 'Live call placed' : 'Rehearsal preview ready'} for ${call.businessName}.`,
                    );
                    await refreshState();
                  }}
                  onResolveApproval={async (requestId, decision, answer) => {
                    await resolveWorkflowApproval(requestId, decision, answer);
                    flashBanner(
                      decision === 'allow'
                        ? 'Payment handoff approved for direct completion.'
                        : 'Payment handoff declined — no charge authorized.',
                    );
                    await refreshState();
                  }}
                />
              )}

              {/* VIEW 4: Live Runs & Approvals */}
              {subView === 'runs' && (
                <WorkflowRunsPanel
                  isLight={isLight}
                  runs={state.runs}
                  approvals={state.approvals}
                  onResolveApproval={async (requestId, decision, answer) => {
                    await resolveWorkflowApproval(requestId, decision, answer);
                    flashBanner(
                      decision === 'allow'
                        ? 'Approved — workflow resumed.'
                        : 'Denied — workflow stopped cleanly.',
                    );
                  }}
                  onCancelRun={async (runId) => {
                    await cancelWorkflowRun(runId);
                    flashBanner('Run cancelled.');
                  }}
                />
              )}

              {/* VIEW 3: Webhooks & Trigger Recipes */}
              {subView === 'webhooks' && (
                <WorkflowWebhooksPanel
                  isLight={isLight}
                  routines={state.routines}
                  webhooks={state.webhooks}
                  attempts={state.webhookAttempts}
                  onCreateWebhook={async (payload) => {
                    const wh = await createWorkflowWebhook(payload);
                    flashBanner(`Created webhook "${wh.name}". Copy its secret token now.`);
                    await refreshState();
                    return wh;
                  }}
                  onToggleWebhook={async (id, enabled) => {
                    await updateWorkflowWebhook(id, { enabled });
                    await refreshState();
                  }}
                  onDeleteWebhook={async (id) => {
                    await deleteWorkflowWebhook(id);
                    flashBanner('Webhook removed.');
                    await refreshState();
                  }}
                  onSimulateWebhook={async (id, payload) => {
                    const res = await simulateWorkflowWebhook(id, payload);
                    await refreshState();
                    return res;
                  }}
                  onJumpToRuns={() => setSubView('runs')}
                />
              )}

              {/* VIEW 4: Zero-AI Waits */}
              {subView === 'waits' && (
                <WorkflowWaitsPanel
                  isLight={isLight}
                  routines={state.routines}
                  waits={state.waits}
                  onCreateWait={async (payload) => {
                    await createWorkflowWait(payload);
                    flashBanner(`Watcher "${payload.label}" started (0 AI tokens).`);
                    await refreshState();
                  }}
                  onCheckWaitNow={async (id) => {
                    const updated = await checkWorkflowWaitNow(id);
                    flashBanner(updated.lastDetail || 'Checked condition.');
                    await refreshState();
                  }}
                  onDeleteWait={async (id) => {
                    await deleteWorkflowWait(id);
                    flashBanner('Watcher removed.');
                    await refreshState();
                  }}
                />
              )}

              {/* VIEW 5: Saved Steps & Daily Brief */}
              {subView === 'brief' && (
                <WorkflowPlaybooksPanel
                  isLight={isLight}
                  savedSteps={state.savedSteps}
                  briefs={state.briefs}
                  onReplaySavedStep={async (id) => {
                    await replayWorkflowSavedStep(id);
                    setSubView('runs');
                    flashBanner('Replaying saved steps deterministically (0 AI calls).');
                  }}
                  onDeleteSavedStep={async (id) => {
                    await deleteWorkflowSavedStep(id);
                    flashBanner('Saved step forgotten.');
                    await refreshState();
                  }}
                  onMarkBriefRead={async (id) => {
                    await markWorkflowBriefRead(id);
                    await refreshState();
                  }}
                />
              )}
            </>
          )}
        </div>
      </div>

      {/* Multi-Step Routine Builder Modal */}
      <WorkflowBuilderModal
        open={builderOpen}
        isLight={isLight}
        pacers={state?.pacers || []}
        initialRoutine={editingRoutine}
        onClose={() => {
          setBuilderOpen(false);
          setEditingRoutine(null);
        }}
        onSave={handleSaveRoutine}
      />

      {/* Direct 1-on-1 Pacer Chat Drawer (Routine-Scoped or Direct Pacer Channel) */}
      {(() => {
        const activeChatRoutine =
          chatRoutineId && state ? state.routines.find((r) => r.id === chatRoutineId) || null : null;
        const activeChatPacer = activeChatRoutine && state
          ? (activeChatRoutine.pacerId
              ? state.pacers.find((p) => p.id === activeChatRoutine.pacerId)
              : undefined) ||
            state.pacers.find((p) => p.archetypeId === activeChatRoutine.botId) ||
            state.pacers[0] ||
            null
          : chatPacerId && state
            ? state.pacers.find((p) => p.id === chatPacerId) || null
            : null;
        const drawerMessages = activeChatRoutine && state
          ? state.routineChats[activeChatRoutine.id] || []
          : activeChatPacer && state
            ? (state.pacerChats || {})[activeChatPacer.id] || []
            : [];
        return (
          <RoutinePacerChatDrawer
            open={Boolean(activeChatRoutine || activeChatPacer)}
            isLight={isLight}
            routine={activeChatRoutine}
            pacer={activeChatPacer}
            messages={drawerMessages}
            onClose={() => {
              setChatRoutineId(null);
              setChatPacerId(null);
            }}
            onSendMessage={async (targetId, message) => {
              if (activeChatRoutine) {
                await sendRoutinePacerMessage(targetId, message);
              } else {
                await sendDirectPacerMessage(targetId, message, 'desktop');
              }
            }}
            onRunRoutine={
              activeChatRoutine
                ? async (rt) => {
                    setChatRoutineId(null);
                    setChatPacerId(null);
                    await handleRunRoutine(rt);
                  }
                : undefined
            }
            onUpdatePacer={async (id, patch) => {
              const updated = await updateWorkflowPacer(id, patch);
              flashBanner(`Updated ${updated.name}'s 3D emoji & voice (${updated.voiceName || 'Aoede'}).`);
              await refreshState();
            }}
          />
        );
      })()}

      {/* Portable Markdown Playbook Import Modal */}
      <PlaybookImportModal
        open={importOpen}
        isLight={isLight}
        onClose={() => setImportOpen(false)}
        onImport={async (markdown) => {
          const imported = await importPlaybookMarkdown(markdown);
          flashBanner(`Imported "${imported.name}" as paused routine.`);
          await refreshState();
        }}
      />
    </div>
  );
};

export default WorkflowsStudio;
