import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic, MicOff, Camera, X, Monitor, Zap, ClipboardCheck, ShoppingBag, Dumbbell,
  ChevronUp, Send, Radio, Check, Trash2, LogIn, ShieldCheck, ShieldOff, Bot,
  Volume2, VolumeX, Square, Sparkles, RotateCcw, Loader2, Globe, Smartphone,
  Cpu, Play
} from 'lucide-react';
import { useCarol } from '@/contexts/CarolContext';
import { useAuth } from '@/contexts/AuthContext';
import AuthModal from '@/components/auth/AuthModal';
import { publishBus, subscribeBus, isCloudBusLive, pullBusNow } from '@/lib/realtimeBus';
import SavedShortcuts from '@/components/shortcuts/SavedShortcuts';
import MobileAgentDock from '@/components/agents/MobileAgentDock';
import AgentAvatar from '@/components/agents/AgentAvatar';
import { Emoji3DAvatar } from '@/components/common/Emoji3DAvatar';
import CopilotChat from '@/components/command/CopilotChat';
import BrowserCopilotSpotlight from '@/components/command/BrowserCopilotSpotlight';
import { subscribeCopilot, pendingStep, getActiveTask } from '@/lib/copilotSession';

import { CHAIN_LIST, parseIntent } from '@/lib/browserAgent';
import { uid } from '@/lib/memoryStore';
import { sovereignBridge, resolveSpecialistAndAction, type ExecutionHost } from '@/lib/sovereignBridge';
import { PWAInstallButton } from '@/components/common/PWAInstallButton';
import { CompanionProtocolPanel } from '@/components/copilot/CompanionProtocolWidgets';
import { SaaSConnectorsDirectory } from '@/components/connectors/SaaSConnectorsDirectory';
import { loadConnectedSaasIds } from '@/data/saasConnectors';
import { isLightTheme, FONT_OPTIONS } from '@/data/intake';
import { apiFetch } from '@/lib/apiClient';
import {
  type AgentConfig, type AgentMessage,
  loadAgents, loadThread, appendThread, clearThread,
  tonePromptFor, loadAISettings
} from '@/lib/agentStore';
import {
  loadCrew, loadActiveCrewMember, saveActiveCrewMember
} from '@/lib/copilotSession';
import { toneByKey, voiceByKey } from '@/data/agents';
import {
  resolveAgentPersonaIdentity,
  resolvePacerPersonaIdentity,
} from '@/lib/personaIdentity';
import { speakAsPersona, useVoicePlayback } from '@/lib/voiceSpeaker';
import {
  fetchWorkflowState,
  runWorkflowRoutineNow,
  sendDirectPacerMessage,
  subscribeWorkflowEvents,
} from '@/lib/workflowsApi';
import type {
  PacerChatMessage,
  PacerProfile,
  WorkflowRoutine,
  WorkflowSSEEvent,
  WorkflowWorkspaceState,
} from '@/data/workflowTypes';


interface QueueItem { id: string; text: string; state: 'queued' | 'sent'; }

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      [index: number]: { transcript: string };
      isFinal?: boolean;
    };
  };
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface WindowWithSpeech extends Window {
  SpeechRecognition?: new () => SpeechRecognitionInstance;
  webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
}

export const MobileRemote: React.FC<{ onBackToDesktop: () => void }> = ({ onBackToDesktop }) => {
  const { profile, theme, addMessage, addCheckIn } = useCarol();
  const { user } = useAuth();
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [camError, setCamError] = useState('');
  const [captured, setCaptured] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recogRef = useRef<SpeechRecognitionInstance | null>(null);

  const [relayLive, setRelayLive] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [connectorsOpen, setConnectorsOpen] = useState(false);
  const [needsPermission, setNeedsPermission] = useState(false);
  const [connectedSaasCount, setConnectedSaasCount] = useState(() => loadConnectedSaasIds().length);

  useEffect(() => subscribeBus(() => undefined), []);
  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), []);

  useEffect(
    () =>
      subscribeCopilot(() => {
        setNeedsPermission(!!pendingStep(getActiveTask()));
      }),
    [],
  );

  useEffect(() => {
    if (!user) { setRelayLive(false); return; }
    void pullBusNow();
    const t = window.setInterval(() => setRelayLive(isCloudBusLive()), 2500);
    return () => window.clearInterval(t);
  }, [user]);

  const voicePlayback = useVoicePlayback();

  // Mode toggle: direct Pacer communication vs Studio Agents
  const [commMode, setCommMode] = useState<'pacers' | 'agents'>('pacers');

  // Live Pacers & Workflows workspace state (synced via SSE with Pacers Studio)
  const [workflowState, setWorkflowState] = useState<WorkflowWorkspaceState | null>(null);
  const [activePacerId, setActivePacerId] = useState<string>('');
  const [pacerBusy, setPacerBusy] = useState(false);
  const [runningRoutineId, setRunningRoutineId] = useState<string | null>(null);
  const [pacerSelectorOpen, setPacerSelectorOpen] = useState(false);
  const pacerChatScrollRef = useRef<HTMLDivElement>(null);

  const refreshWorkflowState = useCallback(async () => {
    try {
      const next = await fetchWorkflowState();
      setWorkflowState(next);
      setActivePacerId((cur) => {
        if (cur && next.pacers.some((p) => p.id === cur)) return cur;
        return next.pacers[0]?.id || '';
      });
    } catch {
      // keep existing state if offline
    }
  }, []);

  useEffect(() => {
    void refreshWorkflowState();
    const unsubscribe = subscribeWorkflowEvents((ev: WorkflowSSEEvent) => {
      if (ev.type === 'snapshot') {
        setWorkflowState(ev.state);
        setActivePacerId((cur) =>
          cur && ev.state.pacers.some((p) => p.id === cur)
            ? cur
            : ev.state.pacers[0]?.id || '',
        );
        return;
      }
      if (ev.type === 'pacer.updated') {
        setWorkflowState((prev) => {
          if (!prev) return prev;
          const exists = prev.pacers.some((p) => p.id === ev.pacer.id);
          const nextPacers = exists
            ? prev.pacers.map((p) => (p.id === ev.pacer.id ? ev.pacer : p))
            : [...prev.pacers, ev.pacer];
          return { ...prev, pacers: nextPacers };
        });
        return;
      }
      if (ev.type === 'pacer.chat.message') {
        setWorkflowState((prev) => {
          if (!prev) return prev;
          const existing = prev.pacerChats || {};
          const list = existing[ev.message.pacerId] || [];
          if (list.some((m) => m.id === ev.message.id)) return prev;
          return {
            ...prev,
            pacerChats: {
              ...existing,
              [ev.message.pacerId]: [...list, ev.message].slice(-60),
            },
          };
        });
        return;
      }
      if (ev.type === 'run.updated') {
        setWorkflowState((prev) => {
          if (!prev) return prev;
          const exists = prev.runs.some((r) => r.runId === ev.run.runId);
          const nextRuns = exists
            ? prev.runs.map((r) => (r.runId === ev.run.runId ? ev.run : r))
            : [ev.run, ...prev.runs].slice(0, 50);
          return { ...prev, runs: nextRuns };
        });
        return;
      }
      if (ev.type === 'state.changed') {
        void refreshWorkflowState();
      }
    });
    return () => unsubscribe();
  }, [refreshWorkflowState]);

  const pacers: PacerProfile[] = useMemo(() => workflowState?.pacers || [], [workflowState?.pacers]);
  const activePacer = useMemo(() => {
    if (!pacers.length) return null;
    return pacers.find((p) => p.id === activePacerId) || pacers[0];
  }, [pacers, activePacerId]);

  const activePacerRoutines: WorkflowRoutine[] = useMemo(() => {
    if (!activePacer || !workflowState) return [];
    return workflowState.routines.filter(
      (r) => r.pacerId === activePacer.id || (!r.pacerId && r.botId === activePacer.archetypeId),
    );
  }, [activePacer, workflowState]);

  const activePacerMessages: PacerChatMessage[] = useMemo(() => {
    if (!activePacer || !workflowState) return [];
    return (workflowState.pacerChats || {})[activePacer.id] || [];
  }, [activePacer, workflowState]);

  useEffect(() => {
    if (commMode === 'pacers' && activePacerMessages.length > 0 && pacerChatScrollRef.current) {
      pacerChatScrollRef.current.scrollTop = pacerChatScrollRef.current.scrollHeight;
    }
  }, [commMode, activePacerMessages.length]);

  // Active Agent communicating state for the phone remote
  const [agents] = useState<AgentConfig[]>(() => loadAgents());
  const [crew] = useState<string[]>(() => loadCrew());
  const [activeAgentId, setActiveAgentId] = useState<string>(() => {
    const duty = loadActiveCrewMember();
    if (duty) return duty;
    const all = loadAgents();
    return all[0]?.id || 'carol-anchor';
  });
  const [agentThread, setAgentThread] = useState<AgentMessage[]>([]);
  const [agentBusy, setAgentBusy] = useState(false);
  const [autoSpeakReplies, setAutoSpeakReplies] = useState<boolean>(() => loadAISettings().speakReplies ?? true);
  const [agentSelectorOpen, setAgentSelectorOpen] = useState(false);
  const [executionHost, setExecutionHost] = useState<ExecutionHost>(() => sovereignBridge.executionHost);

  const activeAgent = useMemo(() => {
    return agents.find((a) => a.id === activeAgentId) || agents[0] || null;
  }, [agents, activeAgentId]);

  const activeAgentIdentity = useMemo(
    () =>
      activeAgent
        ? resolveAgentPersonaIdentity({
            id: activeAgent.id,
            name: activeAgent.name,
            emoji3dId: activeAgent.emoji3dId,
            voiceName: activeAgent.voiceName,
            voiceKey: activeAgent.voiceKey,
          })
        : null,
    [activeAgent],
  );

  const activePacerIdentity = useMemo(
    () =>
      activePacer
        ? resolvePacerPersonaIdentity({
            id: activePacer.id,
            agentId: activePacer.archetypeId,
            name: activePacer.name,
            emoji3dId: activePacer.emoji3dId,
            voiceName: activePacer.voiceName,
          })
        : null,
    [activePacer],
  );

  // Connect to Sovereign Bridge on Mount & sync execution host changes
  useEffect(() => {
    const targetId = commMode === 'pacers' && activePacer ? activePacer.id : activeAgentId;
    const targetName =
      commMode === 'pacers' && activePacer ? activePacer.name : activeAgent?.name || 'Carol Ann';
    sovereignBridge.connectRemote(targetId, targetName);
    const unsubscribe = sovereignBridge.subscribe((ev) => {
      if (ev.payload.executionHost) {
        setExecutionHost(ev.payload.executionHost);
      }
    });
    return () => unsubscribe();
  }, [commMode, activePacer, activeAgentId, activeAgent?.name]);

  const handleSwitchToMainDashboard = () => {
    setExecutionHost('dashboard');
    sovereignBridge.setExecutionHost('dashboard', 'mobile');
    onBackToDesktop();
  };

  const handleSetHost = (host: ExecutionHost) => {
    setExecutionHost(host);
    sovereignBridge.setExecutionHost(host, 'mobile');
    if (host === 'dashboard') {
      onBackToDesktop();
      return;
    }
    flash(`Runner Switch: ${host === 'phone' ? 'Phone Co-Pilot' : 'Dual Link'}`);
  };

  // Sync thread on agent change
  useEffect(() => {
    setAgentThread(loadThread(activeAgentId).slice(-6));
  }, [activeAgentId]);

  // Carried crew for quick switcher carousel
  const carriedCrewAgents = useMemo(() => {
    const list: AgentConfig[] = [];
    const carol = agents.find((a) => a.id === 'carol-anchor');
    if (carol) list.push(carol);
    crew.forEach((id) => {
      if (id !== 'carol-anchor') {
        const found = agents.find((a) => a.id === id);
        if (found && !list.some((existing) => existing.id === found.id)) {
          list.push(found);
        }
      }
    });
    return list;
  }, [agents, crew]);

  const switchActivePacer = (id: string) => {
    setActivePacerId(id);
    setCommMode('pacers');
    const switched = pacers.find((p) => p.id === id);
    if (switched) {
      flash(`Direct Pacer Channel: ${switched.name}`);
      sovereignBridge.connectRemote(switched.id, switched.name);
    }
  };

  const switchActiveAgent = (id: string) => {
    setActiveAgentId(id);
    setCommMode('agents');
    saveActiveCrewMember(id);
    setAgentThread(loadThread(id).slice(-6));
    const switched = agents.find((a) => a.id === id);
    if (switched) {
      flash(`Active Phone Agent: ${switched.name}`);
      sovereignBridge.connectRemote(id, switched.name);
    }
  };

  const flash = (m: string) => { setToast(m); window.setTimeout(() => setToast(''), 2200); };

  const communicateWithPacer = async (raw: string) => {
    const text = raw.trim();
    if (!text || !activePacer || pacerBusy) return;

    const item: QueueItem = { id: uid('q'), text: `[${activePacer.name}] ${text}`, state: 'sent' };
    setQueue((q) => [item, ...q].slice(0, 20));
    setTranscript('');
    setPacerBusy(true);

    publishBus('command', {
      text,
      domain: 'pacers',
      agentId: activePacer.id,
      agentName: activePacer.name,
    }, 'mobile');

    addMessage({
      domain: 'core',
      role: 'user',
      content: `[Pacer: ${activePacer.name}] ${text}`,
      source: 'mobile',
    });

    try {
      const { userMessage, pacerReply } = await sendDirectPacerMessage(activePacer.id, text, 'phone');
      setWorkflowState((prev) => {
        if (!prev) return prev;
        const existing = prev.pacerChats || {};
        const list = existing[activePacer.id] || [];
        const merged = [...list];
        for (const msg of [userMessage, pacerReply]) {
          if (msg && !merged.some((m) => m.id === msg.id)) merged.push(msg);
        }
        return {
          ...prev,
          pacerChats: {
            ...existing,
            [activePacer.id]: merged.slice(-60),
          },
        };
      });

      sovereignBridge.sendCompanionVoiceReply(pacerReply.content, activePacer.name);
      publishBus('message', {
        text: pacerReply.content,
        agentId: activePacer.id,
        agentName: activePacer.name,
      }, 'mobile');

      if (autoSpeakReplies) {
        const identity = resolvePacerPersonaIdentity({
          id: activePacer.id,
          agentId: activePacer.archetypeId,
          name: activePacer.name,
          emoji3dId: pacerReply.pacerEmoji3dId || activePacer.emoji3dId,
          voiceName: pacerReply.pacerVoiceName || activePacer.voiceName,
        });
        void speakAsPersona({
          speakerId: `remote-pacer-msg:${pacerReply.id}`,
          text: pacerReply.content,
          voiceName: identity.voice.name,
          voiceStyle: activePacer.voiceStyle || identity.voice.stylePrompt,
        });
      }
    } catch (err) {
      flash(err instanceof Error ? err.message : `Unable to reach ${activePacer.name}`);
    } finally {
      setPacerBusy(false);
    }
  };

  const handleRunPacerRoutine = async (routine: WorkflowRoutine) => {
    setRunningRoutineId(routine.id);
    try {
      await runWorkflowRoutineNow(routine.id, false);
      flash(`Started "${routine.name}" on ${routine.pacerName || activePacer?.name || 'Pacer'}`);
      await refreshWorkflowState();
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Unable to run workflow');
    } finally {
      setRunningRoutineId(null);
    }
  };

  const communicateWithAgent = async (raw: string) => {
    const text = raw.trim();
    if (!text || !activeAgent || agentBusy) return;

    const item: QueueItem = { id: uid('q'), text, state: 'sent' };
    setQueue((q) => [item, ...q].slice(0, 20));

    const updatedThread = appendThread(activeAgent.id, 'user', text);
    setAgentThread(updatedThread.slice(-6));

    publishBus('command', {
      text,
      domain: parseIntent(text) ? 'errands' : activeAgent.category,
      agentId: activeAgent.id,
      agentName: activeAgent.name,
    }, 'mobile');

    // Bi-directional sovereignBridge dispatch to Browser Co-Pilot targeting specialist
    const lower = text.toLowerCase();
    const isErrand =
      lower.includes('order') ||
      lower.includes('pizza') ||
      lower.includes('whole foods') ||
      lower.includes('grocery') ||
      lower.includes('amazon') ||
      lower.includes('cart') ||
      lower.includes('reorder') ||
      lower.includes('schedule') ||
      lower.includes('calendar') ||
      lower.includes('appointment') ||
      lower.includes('delivery') ||
      lower.includes('whey') ||
      lower.includes('isolate') ||
      Boolean(parseIntent(text));

    if (isErrand) {
      const resolution = resolveSpecialistAndAction(text, activeAgent.id);
      // Auto-target specialist agent if different
      if (resolution.agentId !== activeAgent.id && agents.some((a) => a.id === resolution.agentId)) {
        setActiveAgentId(resolution.agentId);
        saveActiveCrewMember(resolution.agentId);
      }

      sovereignBridge.dispatchErrand(
        resolution.targetTitle,
        resolution.targetUrl,
        resolution.items,
        'mobile',
        resolution.agentId,
        resolution.agentName
      );
    }

    addMessage({
      domain: parseIntent(text) ? 'errands' : 'core',
      role: 'user',
      content: text,
      source: 'mobile',
    });

    setTranscript('');
    setAgentBusy(true);

    try {
      const res = await apiFetch('/api/gemini/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          agentId: activeAgent.id,
          agentName: activeAgent.name,
          agentRole: activeAgent.role,
          agentSubject: activeAgent.subject,
          tonePrompt: tonePromptFor(activeAgent),
          voiceLabel: voiceByKey(activeAgent.voiceKey).label,
          profile: { name: profile.name, identity: profile.identity },
          history: updatedThread.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      if (!res.ok) {
        const failure = await res.json().catch(() => ({}));
        flash(failure.error || 'Your message could not be sent. Please try again.');
        return;
      }

      if (res.ok) {
        const data = await res.json();
        const reply = String(data?.reply ?? '').trim();
        if (reply) {
          const nextThread = appendThread(activeAgent.id, 'assistant', reply);
          setAgentThread(nextThread.slice(-6));
          sovereignBridge.sendCompanionVoiceReply(reply, activeAgent.name);
          publishBus('message', {
            text: reply,
            agentId: activeAgent.id,
            agentName: activeAgent.name,
          }, 'mobile');

          if (autoSpeakReplies) {
            const identity = resolveAgentPersonaIdentity({
              id: activeAgent.id,
              name: activeAgent.name,
              emoji3dId: activeAgent.emoji3dId,
              voiceName: activeAgent.voiceName,
              voiceKey: activeAgent.voiceKey,
            });
            void speakAsPersona({
              speakerId: `remote-agent:${activeAgent.id}`,
              text: reply,
              voiceName: identity.voice.name,
              voiceStyle: identity.voice.stylePrompt,
            });
          }
        }
      }
    } catch (err) {
      console.warn('[MobileRemote] Agent error:', err);
      flash('Your message could not be sent. Check your connection and try again.');
    } finally {
      setAgentBusy(false);
    }
  };

  const sendToActiveTarget = (text: string) => {
    if (commMode === 'pacers' && activePacer) {
      void communicateWithPacer(text);
    } else {
      void communicateWithAgent(text);
    }
  };

  const dispatch = (text: string) => {
    void sendToActiveTarget(text);
  };

  const toggleVoice = () => {
    const win = window as WindowWithSpeech;
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) { flash('Voice not supported in this browser'); return; }
    if (listening) { recogRef.current?.stop(); setListening(false); return; }
    const r = new SR();
    r.continuous = true;
    r.interimResults = true;
    r.lang = 'en-US';
    r.onresult = (ev) => {
      let text = '';
      for (let i = ev.resultIndex; i < ev.results.length; i += 1) text += ev.results[i][0].transcript;
      setTranscript(text);
      if (ev.results[ev.results.length - 1].isFinal) {
        publishBus('voice', { text: text.trim() }, 'mobile');
        sendToActiveTarget(text.trim());
      }
    };
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    recogRef.current = r;
    r.start();
    setListening(true);
  };

  const openCamera = async () => {
    setSheetOpen(true);
    setCaptured(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      streamRef.current = s;
      if (videoRef.current) videoRef.current.srcObject = s;
      setCamError('');
    } catch {
      setCamError('Camera unavailable. Grant permission in your browser settings.');
    }
  };

  const closeCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setSheetOpen(false);
  };

  const capture = () => {
    const v = videoRef.current; const c = canvasRef.current;
    if (!v || !c) return;
    c.width = v.videoWidth || 720; c.height = v.videoHeight || 960;
    c.getContext('2d')?.drawImage(v, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', 0.6);
    setCaptured(url);
    publishBus('vision', { label: 'Photo captured on phone — parsing for tasks', size: url.length }, 'mobile');
    flash('Frame sent to desktop agent queue');
  };

  const isLight = isLightTheme(profile);
  const currentFont = FONT_OPTIONS.find((f) => f.id === profile.fontFamily) || FONT_OPTIONS[0];

  const quickActions = [
    { label: 'Order Whole Foods', icon: ShoppingBag, run: () => dispatch('Order Whole Foods delivery') },
    { label: 'Order Pizza', icon: ShoppingBag, run: () => dispatch('Order me a pizza') },
    { label: 'Stage Amazon Cart', icon: Dumbbell, run: () => dispatch('Stage Amazon cart for 5lb Vanilla Whey') },
    { label: 'Calendar Buffer', icon: ClipboardCheck, run: () => dispatch('Schedule Google Calendar 15-min buffers') },
    { label: 'Connectors (170+)', icon: ShieldCheck, run: () => setConnectorsOpen(true) },
    { label: 'Voice memo', icon: Mic, run: toggleVoice },
  ];

  return (
    <div
      className={`carol-ann-root ${isLight ? 'is-light text-slate-900' : 'text-white'} relative flex h-full min-h-0 w-full max-w-full flex-1 flex-col overflow-x-clip overflow-y-auto m-scroll bg-transparent antialiased transition-colors duration-300`}
      style={{
        '--m-accent': profile.accentColor || theme.accent,
        '--m-accent-soft': theme.accentSoft,
        '--font-display': currentFont.displayFont,
        '--font-body': currentFont.bodyFont,
        fontFamily: currentFont.bodyFont,
      } as React.CSSProperties}
    >
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-2 px-4 pb-2 pt-5">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black tracking-[0.2em] uppercase border shadow-sm ${
              isLight
                ? 'border-[var(--m-accent)]/40 bg-[var(--m-accent)]/15 text-[var(--m-accent)]'
                : 'border-[var(--m-accent)]/60 bg-[var(--m-accent)]/25 text-white'
            }`}>
              <span className="h-2 w-2 rounded-full bg-[var(--m-accent)]" />
              Carol Ann OS
            </span>
            <span className={`text-[11px] font-bold ${isLight ? 'text-slate-600' : 'text-white/70'}`}>
              Companion Co-Pilot
            </span>
          </div>
          <h1 className={`font-display text-2xl font-black tracking-tight ${isLight ? 'text-slate-950' : 'text-white'}`}>
            {profile.name ? `${profile.name} · Carol Ann OS` : 'Carol Ann OS Mobile'}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <PWAInstallButton isLight={isLight} compact />
          <button
            onClick={handleSwitchToMainDashboard}
            className={`flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-bold shadow-sm transition cursor-pointer ${
              isLight
                ? 'border-slate-300/90 bg-white text-slate-800 hover:bg-slate-50 hover:text-slate-950'
                : 'border-white/20 bg-white/[0.08] text-white/90 hover:bg-white/15 hover:text-white'
            }`}
          >
            <Monitor className="h-3.5 w-3.5" /> Main Dashboard
          </button>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2 px-5">
        <span className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold shadow-sm ${
          isLight ? 'border-emerald-600/40 bg-emerald-50 text-emerald-900' : 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300'
        }`}>
          <span className="h-2 w-2 rounded-full bg-emerald-500" /> Paired to canvas
        </span>
        <span className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold shadow-sm ${
          relayLive
            ? (isLight ? 'border-sky-600/40 bg-sky-50 text-sky-900' : 'border-sky-400/30 bg-sky-400/10 text-sky-300')
            : (isLight ? 'border-slate-300/80 bg-white/90 text-slate-700' : 'border-white/20 text-white/80')
        }`}>
          <Radio className="h-3.5 w-3.5" /> {relayLive ? 'Cross-device relay live' : user ? 'Relay connecting…' : 'Local channel'}
        </span>

        {user ? (
          <span className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold shadow-sm ${
            isLight ? 'border-violet-600/40 bg-violet-50 text-violet-900' : 'border-violet-400/30 bg-violet-400/10 text-violet-200'
          }`}>
            <ShieldCheck className="h-3.5 w-3.5" /> {user.email?.split('@')[0] ?? 'Account'}
          </span>
        ) : (
          <button
            onClick={() => setAuthOpen(true)}
            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition shadow-sm ${
              isLight
                ? 'border-[var(--m-accent)]/50 bg-white text-slate-900 hover:bg-[var(--m-accent)]/10'
                : 'border-[var(--m-accent)]/50 bg-[var(--m-accent)]/20 text-white hover:bg-[var(--m-accent)]/30'
            }`}
          >
            <LogIn className="h-3.5 w-3.5" /> Sign in
          </button>
        )}

        <button
          onClick={() => setConnectorsOpen(true)}
          className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition shadow-sm ${
            isLight
              ? 'border-indigo-600/40 bg-indigo-50 text-indigo-900 hover:bg-indigo-100'
              : 'border-indigo-400/30 bg-indigo-400/10 text-indigo-300 hover:bg-indigo-400/20'
          }`}
        >
          <Zap className="h-3.5 w-3.5 text-indigo-500" />
          <span>170+ Connectors</span>
          <span className="rounded-full bg-indigo-500/20 px-1.5 py-0.2 text-[9px] font-mono">
            {connectedSaasCount}
          </span>
        </button>
      </div>

      {/* Browser Agent Execution Host Switcher */}
      <div className="mt-3 px-4">
        <div className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-2.5 backdrop-blur-md shadow-sm transition ${
          isLight ? 'border-rose-200/90 bg-white/95 text-slate-800' : 'border-white/10 bg-zinc-900/90 text-white'
        }`}>
          <div className="flex items-center gap-2">
            <span className="grid h-7 w-7 place-items-center rounded-xl bg-sky-500/15 text-sky-500 border border-sky-500/20">
              <Globe className="h-4 w-4" />
            </span>
            <div>
              <div className="flex items-center gap-1.5">
                <span className={`text-xs font-black tracking-tight leading-none ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  Browser Agent Runner
                </span>
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              </div>
              <p className={`text-[10px] mt-0.5 ${isLight ? 'text-slate-500' : 'text-white/50'}`}>
                {executionHost === 'phone'
                  ? 'Runner Mode: Phone Co-Pilot'
                  : executionHost === 'dashboard'
                  ? 'Runner Mode: Main Dashboard'
                  : 'Runner Mode: Dual Link (Both Synced)'}
              </p>
            </div>
          </div>

          <div className={`flex items-center gap-1 rounded-xl border p-1 ${
            isLight ? 'border-slate-200 bg-slate-50' : 'border-white/8 bg-black/40'
          }`}>
            <button
              onClick={() => handleSetHost('phone')}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                executionHost === 'phone'
                  ? 'bg-purple-600 text-white shadow-xs'
                  : isLight ? 'text-slate-600 hover:text-slate-900' : 'text-white/60 hover:text-white'
              }`}
            >
              <Smartphone className="h-3 w-3" />
              <span>Phone</span>
            </button>
            <button
              onClick={() => handleSetHost('dashboard')}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                executionHost === 'dashboard'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : isLight ? 'text-slate-600 hover:text-slate-900' : 'text-white/60 hover:text-white'
              }`}
            >
              <Monitor className="h-3 w-3" />
              <span>Dashboard</span>
            </button>
            <button
              onClick={() => handleSetHost('dual')}
              className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition cursor-pointer ${
                executionHost === 'dual'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : isLight ? 'text-slate-600 hover:text-slate-900' : 'text-white/60 hover:text-white'
              }`}
            >
              <Sparkles className="h-3 w-3" />
              <span>Dual</span>
            </button>
          </div>
        </div>
      </div>

      {/* Direct Communicator: Individual Pacers & Agents */}
      <div className="mt-4 px-4 min-w-0 max-w-full overflow-x-clip">
        {/* Mode Switcher: Pacers vs Agents */}
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div
            className={`inline-flex items-center gap-1 rounded-xl border p-1 ${
              isLight ? 'border-slate-200 bg-white/90' : 'border-white/12 bg-zinc-900/80'
            }`}
          >
            <button
              type="button"
              onClick={() => setCommMode('pacers')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                commMode === 'pacers'
                  ? 'm-gradient-bg text-white shadow-xs'
                  : isLight
                    ? 'text-slate-600 hover:text-slate-950'
                    : 'text-white/65 hover:text-white'
              }`}
            >
              <Cpu className="h-3.5 w-3.5" />
              <span>Pacers ({pacers.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setCommMode('agents')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                commMode === 'agents'
                  ? 'm-gradient-bg text-white shadow-xs'
                  : isLight
                    ? 'text-slate-600 hover:text-slate-950'
                    : 'text-white/65 hover:text-white'
              }`}
            >
              <Bot className="h-3.5 w-3.5" />
              <span>Agents ({agents.length})</span>
            </button>
          </div>
          {commMode === 'pacers' && pacers.length > 0 && (
            <button
              type="button"
              onClick={() => setPacerSelectorOpen(true)}
              className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition shrink-0 ${
                isLight
                  ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  : 'border-white/15 bg-white/10 text-white/85 hover:bg-white/15'
              }`}
            >
              <Sparkles className="h-3 w-3 text-[var(--m-accent)]" />
              <span>All Pacers</span>
            </button>
          )}
        </div>

        {/* PACERS MODE: Direct 1-on-1 Communication with Every Individual Pacer */}
        {commMode === 'pacers' && (
          <>
            <div className="flex items-center gap-1.5 overflow-x-auto m-scroll py-1 -mx-1 px-1 mb-2.5">
              <span
                className={`text-[10px] uppercase tracking-wider font-extrabold shrink-0 mr-1 ${
                  isLight ? 'text-slate-500' : 'text-white/50'
                }`}
              >
                Pacer:
              </span>
              {pacers.map((p) => {
                const isSelected = activePacer?.id === p.id;
                const pIdentity = resolvePacerPersonaIdentity({
                  id: p.id,
                  agentId: p.archetypeId,
                  name: p.name,
                  emoji3dId: p.emoji3dId,
                  voiceName: p.voiceName,
                });
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => switchActivePacer(p.id)}
                    className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold transition shadow-sm shrink-0 ${
                      isSelected
                        ? isLight
                          ? 'bg-slate-950 text-white shadow-md ring-2 ring-[var(--m-accent)]/50'
                          : 'bg-[var(--m-accent)] text-white shadow-md ring-2 ring-white/30'
                        : isLight
                          ? 'border border-slate-200/90 bg-white/95 text-slate-700 hover:bg-slate-50'
                          : 'border border-white/15 bg-white/[0.06] text-white/80 hover:bg-white/12'
                    }`}
                  >
                    <Emoji3DAvatar preset={pIdentity.emoji3d} size={22} active={isSelected} />
                    <span>{p.name}</span>
                  </button>
                );
              })}
            </div>

            {activePacer && activePacerIdentity ? (
              <div
                className={`rounded-3xl border p-4 shadow-xl backdrop-blur-md transition-all duration-300 relative overflow-hidden ${
                  isLight
                    ? 'border-slate-200/90 bg-white/95 text-slate-900 shadow-slate-200/60'
                    : 'border-white/15 bg-[#12131C]/90 text-white shadow-black/60'
                }`}
              >
                {/* Pacer Identity Header */}
                <div className="relative flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Emoji3DAvatar
                      preset={activePacerIdentity.emoji3d}
                      size={54}
                      speaking={
                        voicePlayback.status !== 'idle' &&
                        (voicePlayback.speakerId === `remote-pacer-header:${activePacer.id}` ||
                          Boolean(
                            voicePlayback.speakerId?.startsWith('remote-pacer-msg:') &&
                              activePacerMessages.some(
                                (m) => `remote-pacer-msg:${m.id}` === voicePlayback.speakerId,
                              ),
                          ))
                      }
                      listening={listening}
                      thinking={pacerBusy}
                      active={activePacer.cloudComputer.status === 'running'}
                      onClick={() =>
                        void speakAsPersona({
                          speakerId: `remote-pacer-header:${activePacer.id}`,
                          text: `Hello, I am ${activePacer.name}, your ${activePacer.role}. ${activePacerIdentity.voice.previewLine}`,
                          voiceName: activePacerIdentity.voice.name,
                          voiceStyle: activePacer.voiceStyle || activePacerIdentity.voice.stylePrompt,
                          toggle: true,
                        })
                      }
                      title={`Tap to hear ${activePacer.name} (${activePacerIdentity.voice.name})`}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2
                          className={`font-display text-lg font-black tracking-tight truncate ${
                            isLight ? 'text-slate-950' : 'text-white'
                          }`}
                        >
                          {activePacer.name}
                        </h2>
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-mono font-semibold border ${
                            isLight
                              ? 'border-amber-200 bg-amber-50 text-amber-800'
                              : 'border-amber-400/30 bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {activePacerIdentity.voice.name}
                        </span>
                      </div>
                      <p
                        className={`text-xs font-semibold line-clamp-1 ${
                          isLight ? 'text-slate-700' : 'text-white/80'
                        }`}
                      >
                        {activePacer.role}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10.5px] font-mono">
                        <span className="flex items-center gap-1 opacity-75">
                          <Cpu className="h-3 w-3 text-[var(--m-accent)]" />
                          {activePacer.cloudComputer.instanceId} ({activePacer.cloudComputer.status})
                        </span>
                        <span className="flex items-center gap-1 text-amber-600 dark:text-amber-300">
                          <ShieldOff className="h-3 w-3" /> 0% Payment Access
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setAutoSpeakReplies((v) => !v)}
                    className={`rounded-full p-2 border transition shrink-0 ${
                      autoSpeakReplies
                        ? isLight
                          ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                          : 'border-indigo-400/50 bg-indigo-500/20 text-indigo-300'
                        : isLight
                          ? 'border-slate-200 bg-white text-slate-400 hover:text-slate-700'
                          : 'border-white/10 text-white/40 hover:text-white'
                    }`}
                    title={autoSpeakReplies ? 'Auto-speak Pacer replies: ON' : 'Auto-speak Pacer replies: OFF'}
                  >
                    {autoSpeakReplies ? (
                      <Volume2 className="h-3.5 w-3.5" />
                    ) : (
                      <VolumeX className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                {/* Live Direct Pacer Thread */}
                <div
                  className={`mt-3.5 rounded-2xl border p-3 transition-all ${
                    isLight ? 'border-slate-200/80 bg-slate-50/90' : 'border-white/8 bg-black/40'
                  }`}
                >
                  {listening ? (
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[var(--m-accent)]">
                          <span className="h-2 w-2 rounded-full bg-[var(--m-accent)] animate-ping" />
                          Listening to your voice…
                        </span>
                        <span className={`text-[10px] font-medium ${isLight ? 'text-slate-500' : 'text-white/50'}`}>
                          Pacer: {activePacer.name}
                        </span>
                      </div>
                      <p className={`text-sm font-semibold italic leading-relaxed ${isLight ? 'text-slate-900' : 'text-white'}`}>
                        {transcript || '“Speak clearly into your phone…”'}
                      </p>
                    </div>
                  ) : activePacerMessages.length > 0 ? (
                    <div
                      ref={pacerChatScrollRef}
                      className="max-h-52 overflow-y-auto overflow-x-hidden m-scroll space-y-2.5 pr-1"
                    >
                      {activePacerMessages.slice(-8).map((m) => {
                        const isUser = m.role === 'user';
                        const msgSpeakerId = `remote-pacer-msg:${m.id}`;
                        const isMsgSpeaking =
                          voicePlayback.speakerId === msgSpeakerId && voicePlayback.status !== 'idle';
                        const msgVoice = m.pacerVoiceName || activePacerIdentity.voice.name;
                        return (
                          <div
                            key={m.id}
                            className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                          >
                            <div className="mb-0.5 flex items-center gap-1.5 text-[10px] font-mono opacity-65">
                              <span>
                                {isUser ? `You${m.source === 'phone' ? ' · Phone' : ''}` : `${m.pacerName} · ${msgVoice}`}
                              </span>
                              {!isUser && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void speakAsPersona({
                                      speakerId: msgSpeakerId,
                                      text: m.content,
                                      voiceName: msgVoice,
                                      voiceStyle:
                                        activePacer.voiceStyle || activePacerIdentity.voice.stylePrompt,
                                      toggle: true,
                                    })
                                  }
                                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-sans text-[10px] font-semibold ${
                                    isMsgSpeaking
                                      ? 'bg-amber-500 text-white'
                                      : isLight
                                        ? 'bg-white border border-slate-200 text-slate-700'
                                        : 'bg-white/10 text-white/85'
                                  }`}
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
                              className={`max-w-[90%] whitespace-pre-wrap break-words rounded-xl px-3 py-2 text-xs leading-relaxed ${
                                isUser
                                  ? 'm-gradient-bg text-white'
                                  : isLight
                                    ? 'border border-slate-200 bg-white text-slate-800'
                                    : 'border border-white/10 bg-white/[0.06] text-white/95'
                              }`}
                            >
                              {m.content}
                            </div>
                          </div>
                        );
                      })}
                      {pacerBusy && (
                        <div className="flex items-center gap-2 text-xs opacity-75">
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--m-accent)]" />
                          <span>{activePacer.name} is replying from {activePacer.cloudComputer.instanceId}…</span>
                        </div>
                      )}
                    </div>
                  ) : pacerBusy ? (
                    <div className="flex items-center gap-2.5 py-1.5">
                      <Loader2 className="h-4 w-4 animate-spin text-[var(--m-accent)]" />
                      <span className={`text-xs font-semibold ${isLight ? 'text-slate-700' : 'text-white/80'}`}>
                        {activePacer.name} is responding from {activePacer.cloudComputer.instanceId}…
                      </span>
                    </div>
                  ) : (
                    <p className={`text-xs leading-relaxed font-medium ${isLight ? 'text-slate-600' : 'text-white/75'}`}>
                      Direct phone line to <strong>{activePacer.name}</strong> ({activePacerIdentity.voice.name} ·{' '}
                      {activePacerIdentity.voice.timbre}). {activePacer.ownedJob || activePacer.role}
                    </p>
                  )}
                </div>

                {/* Assigned Workflows on this Pacer's Cloud VM (One-Tap Run) */}
                {activePacerRoutines.length > 0 && (
                  <div className="mt-3 space-y-1.5">
                    <p
                      className={`text-[10px] font-extrabold uppercase tracking-wider ${
                        isLight ? 'text-slate-500' : 'text-white/50'
                      }`}
                    >
                      {activePacer.name}&apos;s Workflows ({activePacerRoutines.length})
                    </p>
                    <div className="space-y-1.5">
                      {activePacerRoutines.map((rt) => (
                        <div
                          key={rt.id}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                            isLight ? 'border-slate-200/80 bg-white' : 'border-white/10 bg-white/[0.04]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold truncate">{rt.name}</p>
                            <p className={`text-[10.5px] font-mono opacity-60 truncate`}>
                              {rt.steps.length} steps · {rt.enabled ? 'Active' : 'Paused'}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={runningRoutineId === rt.id}
                            onClick={() => void handleRunPacerRoutine(rt)}
                            className="flex items-center gap-1 rounded-lg m-gradient-bg px-2.5 py-1 text-[11px] font-bold text-white shrink-0 disabled:opacity-50"
                          >
                            {runningRoutineId === rt.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Play className="h-3 w-3" />
                            )}
                            <span>Run</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Quick Pacer Prompts */}
                {!listening && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {[
                      `Status check on your Cloud VM`,
                      `What are your assigned workflows?`,
                      `Prepare next brief for me`,
                    ].map((starter) => (
                      <button
                        key={starter}
                        type="button"
                        disabled={pacerBusy}
                        onClick={() => void communicateWithPacer(starter)}
                        className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                          isLight
                            ? 'border-slate-200/90 bg-slate-50 text-slate-700 hover:border-[var(--m-accent)]/50 hover:bg-white'
                            : 'border-white/12 bg-white/[0.04] text-white/80 hover:border-white/25 hover:bg-white/10'
                        }`}
                      >
                        <Zap className="h-3 w-3 text-[var(--m-accent)] shrink-0" />
                        <span>{starter}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div
                className={`rounded-2xl border p-4 text-xs flex items-center gap-2 ${
                  isLight ? 'border-slate-200 bg-white/90 text-slate-600' : 'border-white/10 bg-zinc-900/80 text-white/70'
                }`}
              >
                <Loader2 className="h-4 w-4 animate-spin text-[var(--m-accent)]" />
                <span>Connecting to your Pacers…</span>
              </div>
            )}
          </>
        )}

        {/* AGENTS MODE: Communicating Agent Quick Switcher Strip */}
        {commMode === 'agents' && (
          <>
            <div className="flex items-center justify-between gap-1.5 mb-2.5">
              <div className="flex items-center gap-1.5 overflow-x-auto m-scroll py-1 -mx-1 px-1">
                <span className={`text-[10px] uppercase tracking-wider font-extrabold shrink-0 mr-1 ${isLight ? 'text-slate-500' : 'text-white/50'}`}>
                  Talking to:
                </span>
                {carriedCrewAgents.map((a) => {
                  const isSelected = activeAgent?.id === a.id;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => switchActiveAgent(a.id)}
                      className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold transition shadow-sm shrink-0 ${
                        isSelected
                          ? isLight
                            ? 'bg-slate-950 text-white shadow-md ring-2 ring-[var(--m-accent)]/50'
                            : 'bg-[var(--m-accent)] text-white shadow-md ring-2 ring-white/30'
                          : isLight
                            ? 'border border-slate-200/90 bg-white/95 text-slate-700 hover:bg-slate-50'
                            : 'border border-white/15 bg-white/[0.06] text-white/80 hover:bg-white/12'
                      }`}
                    >
                      <AgentAvatar
                        skin={a.skin}
                        size={22}
                        active={isSelected}
                        agentId={a.id}
                        agentName={a.name}
                        emoji3dId={a.emoji3dId}
                      />
                      <span>{a.name}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setAgentSelectorOpen(true)}
                  className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition shrink-0 ${
                    isLight
                      ? 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200'
                      : 'border-white/15 bg-white/10 text-white/80 hover:bg-white/15'
                  }`}
                >
                  <Sparkles className="h-3 w-3 text-[var(--m-accent)]" />
                  <span>More ({agents.length})</span>
                </button>
              </div>
            </div>

            {/* Representative Communicating Agent Identity Card */}
            {activeAgent && (
              <div
                className={`rounded-3xl border p-4 shadow-xl backdrop-blur-md transition-all duration-300 relative overflow-hidden ${
                  isLight
                    ? 'border-slate-200/90 bg-white/95 text-slate-900 shadow-slate-200/60'
                    : 'border-white/15 bg-[#12131C]/90 text-white shadow-black/60'
                }`}
                style={{
                  boxShadow: isLight
                    ? `0 10px 30px -8px ${activeAgent.skin.body[0]}25`
                    : `0 10px 35px -8px ${activeAgent.skin.body[0]}40`,
                }}
              >
                <div
                  className="pointer-events-none absolute -top-12 -left-12 h-36 w-36 rounded-full opacity-35 blur-2xl"
                  style={{
                    background: `radial-gradient(circle, ${activeAgent.skin.body[0]}, ${activeAgent.skin.body[1]})`,
                  }}
                />

                {/* Representative Persona Header */}
                <div className="relative flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    <div className="relative">
                      <AgentAvatar
                        skin={activeAgent.skin}
                        size={54}
                        active={listening || agentBusy}
                        agentId={activeAgent.id}
                        agentName={activeAgent.name}
                        emoji3dId={activeAgent.emoji3dId}
                        speaking={
                          voicePlayback.status !== 'idle' &&
                          voicePlayback.speakerId === `remote-agent:${activeAgent.id}`
                        }
                        listening={listening}
                        thinking={agentBusy}
                      />
                    </div>

                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className={`font-display text-lg font-black tracking-tight ${isLight ? 'text-slate-950' : 'text-white'}`}>
                          {activeAgent.name}
                        </h2>
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wider border ${
                          isLight
                            ? 'border-emerald-600/40 bg-emerald-50 text-emerald-900'
                            : 'border-emerald-400/40 bg-emerald-400/15 text-emerald-300'
                        }`}>
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          Active
                        </span>
                      </div>

                      <p className={`text-xs font-semibold line-clamp-1 ${isLight ? 'text-slate-700' : 'text-white/80'}`}>
                        {activeAgent.role}
                      </p>

                      <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                        <span className={`rounded-full px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider border ${
                          isLight ? 'border-slate-200 bg-slate-100 text-slate-700' : 'border-white/10 bg-white/5 text-white/70'
                        }`}>
                          {activeAgent.category}
                        </span>
                        <span className={`rounded-full px-2 py-0.5 text-[9.5px] font-bold border ${
                          isLight ? 'border-[var(--m-accent)]/30 bg-[var(--m-accent)]/10 text-[var(--m-accent)]' : 'border-[var(--m-accent)]/40 bg-[var(--m-accent)]/20 text-white'
                        }`}>
                          {activeAgentIdentity?.voice.name || voiceByKey(activeAgent.voiceKey).label.split('(')[0]}
                        </span>
                        <span className={`rounded-full px-2 py-0.5 text-[9.5px] font-semibold ${
                          isLight ? 'text-slate-500' : 'text-white/50'
                        }`}>
                          {toneByKey(activeAgent.toneKey).label}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Identity & Audio Action Tools */}
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setAutoSpeakReplies((v) => !v)}
                      className={`rounded-full p-2 border transition ${
                        autoSpeakReplies
                          ? isLight ? 'border-indigo-300 bg-indigo-50 text-indigo-700' : 'border-indigo-400/50 bg-indigo-500/20 text-indigo-300'
                          : isLight ? 'border-slate-200 bg-white text-slate-400 hover:text-slate-700' : 'border-white/10 text-white/40 hover:text-white'
                      }`}
                      title={autoSpeakReplies ? 'Voice Readout Enabled' : 'Voice Readout Muted'}
                    >
                      {autoSpeakReplies ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        clearThread(activeAgent.id);
                        setAgentThread([]);
                        flash(`Cleared history with ${activeAgent.name}`);
                      }}
                      className={`rounded-full p-2 border transition ${
                        isLight ? 'border-slate-200 bg-white text-slate-400 hover:text-slate-700' : 'border-white/10 text-white/40 hover:text-white'
                      }`}
                      title="Clear Conversation"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Live Dialogue & Interactive Voice Stage */}
                <div className={`mt-3.5 rounded-2xl border p-3.5 transition-all ${
                  isLight ? 'border-slate-200/80 bg-slate-50/90' : 'border-white/8 bg-black/40'
                }`}>
                  {listening ? (
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[var(--m-accent)]">
                          <span className="h-2 w-2 rounded-full bg-[var(--m-accent)] animate-ping" />
                          Listening to your voice…
                        </span>
                        <span className={`text-[10px] font-medium ${isLight ? 'text-slate-500' : 'text-white/50'}`}>
                          Target: {activeAgent.name}
                        </span>
                      </div>
                      <p className={`text-sm font-semibold italic leading-relaxed ${isLight ? 'text-slate-900' : 'text-white'}`}>
                        {transcript || '“Speak clearly into your phone…”'}
                      </p>
                      <div className="mt-3 flex h-5 items-end gap-1">
                        {Array.from({ length: 16 }).map((_, i) => (
                          <span
                            key={i}
                            className="m-wave-bar w-1 rounded-full bg-[var(--m-accent)]"
                            style={{ height: '100%', animationDelay: `${i * 0.06}s` }}
                          />
                        ))}
                      </div>
                    </div>
                  ) : agentBusy ? (
                    <div className="flex items-center gap-3 py-1.5">
                      <Loader2 className="h-4 w-4 animate-spin text-[var(--m-accent)]" />
                      <span className={`text-xs font-semibold ${isLight ? 'text-slate-700' : 'text-white/80'}`}>
                        {activeAgent.name} is formulating response & synchronizing with desktop…
                      </span>
                    </div>
                  ) : agentThread.length > 0 ? (
                    (() => {
                      const lastMsg = agentThread[agentThread.length - 1];
                      const isAssistant = lastMsg.role === 'assistant';
                      return (
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <span className={`text-[10px] font-extrabold uppercase tracking-wider ${
                              isAssistant
                                ? 'text-[var(--m-accent)]'
                                : isLight ? 'text-slate-600' : 'text-white/60'
                            }`}>
                              {isAssistant ? activeAgent.name : 'You'}
                            </span>
                            {isAssistant && (
                              <button
                                type="button"
                                onClick={() =>
                                  void speakAsPersona({
                                    speakerId: `remote-agent:${activeAgent.id}`,
                                    text: lastMsg.content,
                                    voiceName: activeAgentIdentity?.voice.name || 'Aoede',
                                    voiceStyle: activeAgentIdentity?.voice.stylePrompt,
                                    toggle: true,
                                  })
                                }
                                className={`flex items-center gap-1 text-[10px] font-bold rounded-full px-2 py-0.5 border ${
                                  isLight ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100' : 'border-white/15 text-white/80 hover:bg-white/10'
                                }`}
                              >
                                <Volume2 className="h-3 w-3" /> Replay Voice
                              </button>
                            )}
                          </div>
                          <p className={`text-xs leading-relaxed font-medium ${isLight ? 'text-slate-900' : 'text-white/95'}`}>
                            {lastMsg.content}
                          </p>
                        </div>
                      );
                    })()
                  ) : (
                    <div>
                      <p className={`text-xs leading-relaxed font-medium italic ${isLight ? 'text-slate-600' : 'text-white/70'}`}>
                        &ldquo;{activeAgent.blurb || `I am ready. Ask me anything or command me to handle ${activeAgent.subject}.`}&rdquo;
                      </p>
                    </div>
                  )}
                </div>

                {/* Quick Signature Starter Chips */}
                {activeAgent.starters && activeAgent.starters.length > 0 && !listening && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {activeAgent.starters.slice(0, 3).map((starter, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => void communicateWithAgent(starter)}
                        className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                          isLight
                            ? 'border-slate-200/90 bg-slate-50 text-slate-700 hover:border-[var(--m-accent)]/50 hover:bg-white hover:text-slate-950'
                            : 'border-white/12 bg-white/[0.04] text-white/80 hover:border-white/25 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <Zap className="h-3 w-3 text-[var(--m-accent)] shrink-0" />
                        <span className="truncate max-w-[200px]">{starter}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* Command composer targeting Active Pacer or Active Agent */}
        <div className={`mt-3 flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 shadow-sm transition ${
          isLight ? 'border-slate-300 bg-white/95 focus-within:border-[var(--m-accent)] focus-within:ring-2 focus-within:ring-[var(--m-accent)]/20' : 'border-white/20 bg-black/45 focus-within:border-[var(--m-accent)]/70'
        }`}>
          <button
            type="button"
            onClick={toggleVoice}
            className={`grid h-8 w-8 place-items-center rounded-xl transition ${
              listening
                ? 'bg-rose-500 text-white animate-pulse'
                : isLight ? 'text-slate-600 hover:bg-slate-100' : 'text-white/70 hover:bg-white/10'
            }`}
            title={listening ? 'Stop listening' : 'Start voice recognition'}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <input
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && sendToActiveTarget(transcript)}
            placeholder={
              commMode === 'pacers' && activePacer
                ? `Message or talk to Pacer ${activePacer.name} (${activePacerIdentity?.voice.name || 'Aoede'})…`
                : `Talk or give command to ${activeAgent ? activeAgent.name : 'agent'}…`
            }
            className={`flex-1 bg-transparent text-sm font-medium outline-none ${
              isLight ? 'text-slate-950 placeholder:text-slate-500' : 'text-white placeholder:text-white/50'
            }`}
          />
          <button
            type="button"
            onClick={() => sendToActiveTarget(transcript)}
            disabled={commMode === 'pacers' ? pacerBusy : agentBusy}
            aria-label="Send message"
            className="grid h-9 w-9 place-items-center rounded-xl m-gradient-bg shadow-sm text-white hover:brightness-110 active:scale-95 transition disabled:opacity-50"
          >
            {(commMode === 'pacers' ? pacerBusy : agentBusy) ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </button>
        </div>

        {/* Companion Mode Protocol: Conversational Voice Stream, Approval Action Cards & Top-3 Product Recommendation Picker */}
        <div className="mt-4">
          <CompanionProtocolPanel
            isLight={isLight}
            onVoiceCommand={(txt) => sendToActiveTarget(txt)}
            listening={listening}
            onToggleVoice={toggleVoice}
            activeVoiceKey={activeAgent?.voiceKey || 'warm'}
            onOpenMainDashboard={handleSwitchToMainDashboard}
          />
        </div>

        {/* Lit-up Browser Agent Co-pilot Spotlight */}
        <BrowserCopilotSpotlight
          className="mt-4"
          isLight={isLight}
          onOpenFullSheet={() => setCopilotOpen(true)}
        />

        {/* Quick actions */}
        <div className="mt-4 grid grid-cols-2 gap-3">
          {quickActions.map((a) => (
            <button
              key={a.label}
              onClick={a.run}
              className={`m-lift flex flex-col items-start gap-2.5 rounded-2xl border p-4 text-left transition shadow-sm ${
                isLight
                  ? 'border-slate-200/90 bg-white/95 hover:bg-white hover:shadow-md hover:border-[var(--m-accent)]/50'
                  : 'border-white/15 bg-zinc-900/75 hover:bg-zinc-800/90 shadow-sm'
              }`}
            >
              <span className="grid h-10 w-10 place-items-center rounded-xl m-gradient-bg shadow-sm text-white">
                <a.icon className="h-4 w-4" />
              </span>
              <span className={`text-[14px] font-bold tracking-tight ${isLight ? 'text-slate-950' : 'text-white'}`}>{a.label}</span>
            </button>
          ))}
        </div>

        {/* Agent roster — same little agents as the desktop studio */}
        <MobileAgentDock
          className="mt-5"
          onHandOff={() => setCopilotOpen(true)}
          isLight={isLight}
          activeAgentId={activeAgentId}
          onSelectAgent={(id) => switchActiveAgent(id)}
        />

        {/* Saved one-tap shortcuts (synced from Remote activity) */}
        <SavedShortcuts
          className="mt-5"
          variant="pills"
          title="Saved shortcuts"
          onDispatch={(c) => dispatch(c.text)}
          isLight={isLight}
        />

        {/* Chain shortcuts */}
        <p className={`mt-5 text-[11px] uppercase tracking-[0.18em] font-bold ${isLight ? 'text-slate-700' : 'text-white/80'}`}>Dispatch to cloud runner</p>
        <div className="mt-2 flex flex-wrap gap-2 pb-40">
          {CHAIN_LIST.map((c) => (
            <button
              key={c.key}
              onClick={() => dispatch(c.title)}
              className={`rounded-full border px-3.5 py-2 text-xs font-semibold shadow-sm transition ${
                isLight
                  ? 'border-slate-300/90 bg-white/95 text-slate-800 hover:bg-white hover:text-slate-950 hover:border-slate-400'
                  : 'border-white/20 bg-white/[0.08] text-white/90 hover:bg-white/15'
              }`}
            >
              <Zap className="mr-1 inline h-3.5 w-3.5 text-[var(--m-accent)]" /> {c.title}
            </button>
          ))}
        </div>

      </div>

      {/* Command queue drawer */}
      <div className={`fixed inset-x-0 bottom-0 z-30 transition-transform duration-300 ${drawerOpen ? 'translate-y-0' : 'translate-y-[calc(100%-3.25rem)]'}`}>
        <div className={`rounded-t-3xl border-t backdrop-blur-lg shadow-2xl transition ${
          isLight ? 'border-slate-200/90 bg-white/95 text-slate-900' : 'border-white/15 bg-[#15161C]/95 text-white'
        }`}>
          <button onClick={() => setDrawerOpen((v) => !v)} className="flex w-full items-center justify-between px-5 py-3.5">
            <span className={`text-xs font-bold ${isLight ? 'text-slate-950' : 'text-white/90'}`}>Command queue · {queue.length}</span>
            <ChevronUp className={`h-4 w-4 transition ${drawerOpen ? 'rotate-180' : ''} ${isLight ? 'text-slate-600' : 'text-white/60'}`} />
          </button>
          <div className="m-scroll max-h-64 space-y-2 overflow-y-auto px-5 pb-28">
            {queue.length === 0 && <p className={`text-xs font-medium ${isLight ? 'text-slate-500' : 'text-white/50'}`}>Nothing queued yet.</p>}
            {queue.map((q) => (
              <div key={q.id} className={`flex items-center gap-2 rounded-xl border px-3 py-2 ${
                isLight ? 'border-slate-200 bg-slate-50/90 text-slate-900' : 'border-white/10 bg-black/40 text-white/90'
              }`}>
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                <span className={`flex-1 truncate text-xs font-semibold ${isLight ? 'text-slate-900' : 'text-white/90'}`}>{q.text}</span>
                <button onClick={() => setQueue((list) => list.filter((x) => x.id !== q.id))} className={isLight ? 'text-slate-400 hover:text-slate-700' : 'text-white/40 hover:text-white'}>
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Thumb-zone orb (positioned cleanly above Command queue drawer handle) */}
      <div className="pointer-events-none fixed inset-x-0 bottom-16 z-40 flex items-end justify-center gap-5 px-6">
        <div className="flex flex-col items-center gap-1">
          <button
            onClick={() => void openCamera()}
            className={`pointer-events-auto grid h-14 w-14 place-items-center rounded-full border shadow-xl backdrop-blur transition hover:scale-105 active:scale-95 ${
              isLight
                ? 'border-slate-300 bg-white/95 text-slate-800 shadow-slate-300/40'
                : 'border-white/20 bg-[#1D1E28]/95 text-white/90 shadow-black/50'
            }`}
            title="Camera Vision"
          >
            <Camera className="h-5 w-5" />
          </button>
          <span className={`text-[10px] font-bold uppercase tracking-wider ${isLight ? 'text-slate-600' : 'text-white/70'}`}>
            Vision
          </span>
        </div>

        <div className="flex flex-col items-center gap-1">
          <button
            onClick={toggleVoice}
            className={`pointer-events-auto relative grid h-20 w-20 place-items-center rounded-full m-gradient-bg shadow-2xl transition hover:scale-105 active:scale-95 text-white ${listening ? 'm-pulse-ring' : ''}`}
            title="Voice Command"
          >
            {listening ? <MicOff className="h-7 w-7" /> : <Mic className="h-7 w-7" />}
          </button>
          <span className={`text-[10px] font-bold uppercase tracking-wider ${isLight ? 'text-slate-700' : 'text-white/80'}`}>
            Voice
          </span>
        </div>

        <div className="flex flex-col items-center gap-1">
          <button
            onClick={() => setCopilotOpen(true)}
            className={`pointer-events-auto relative grid h-14 w-14 place-items-center rounded-full border shadow-xl backdrop-blur transition hover:scale-105 active:scale-95 ${
              needsPermission
                ? 'border-amber-400 bg-amber-500/30 text-amber-300 ring-4 ring-amber-400/50 shadow-[0_0_25px_rgba(245,158,11,0.5)] animate-pulse'
                : isLight
                  ? 'border-[var(--m-accent)] bg-white/95 text-[var(--m-accent)] ring-2 ring-[var(--m-accent)]/40 shadow-[0_0_20px_rgba(139,95,191,0.25)]'
                  : 'border-[var(--m-accent)]/80 bg-gradient-to-tr from-[var(--m-accent)]/40 via-zinc-900 to-[#1D1E28]/95 text-white ring-2 ring-[var(--m-accent)]/50 shadow-[0_0_24px_rgba(139,95,191,0.45)]'
            }`}
            title="Browser Agent Co-pilot"
          >
            <Bot className="h-6 w-6" />
            {needsPermission ? (
              <span className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-amber-500 text-[10px] font-black text-white shadow-md animate-ping">
                !
              </span>
            ) : (
              <span className="absolute -right-0.5 -top-0.5 h-3.5 w-3.5 rounded-full bg-emerald-500 border-2 border-white dark:border-zinc-900" />
            )}
          </button>
          <span className={`text-[10px] font-black uppercase tracking-wider ${
            needsPermission
              ? 'text-amber-500 font-black'
              : isLight ? 'text-[var(--m-accent)]' : 'text-white'
          }`}>
            Co-pilot
          </span>
        </div>
      </div>

      {/* Browser co-pilot sheet — the same thread the desktop rail shows */}
      {copilotOpen && (
        <div className={`fixed inset-0 z-[75] flex flex-col ${isLight ? 'bg-white text-slate-900' : 'bg-[#101118] text-white'}`}>
          <div className={`flex items-center justify-between border-b px-4 py-3 ${isLight ? 'border-slate-200 bg-slate-50/95' : 'border-white/10 bg-black/40'}`}>
            <div>
              <div className="flex items-center gap-1.5 mb-0.5">
                <span className="px-2 py-0.5 rounded-full text-[9.5px] font-black tracking-widest uppercase bg-[var(--m-accent)]/20 text-[var(--m-accent)] border border-[var(--m-accent)]/40">
                  Carol Ann OS
                </span>
                <p className={`text-[11px] uppercase tracking-[0.2em] font-extrabold ${isLight ? 'text-slate-700' : 'text-white/80'}`}>Browser Agent Co-pilot</p>
              </div>
              <p className={`text-sm font-black ${isLight ? 'text-slate-950' : 'text-white'}`}>Autonomous Booking & Step-by-Step Automation</p>
            </div>
            <button onClick={() => setCopilotOpen(false)} className={`rounded-full border p-2 transition ${isLight ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100' : 'border-white/15 text-white/70 hover:text-white'}`}>
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="min-h-0 flex-1">
            <CopilotChat surface="mobile" isLight={isLight} />
          </div>
        </div>
      )}


      {/* Camera sheet */}
      {sheetOpen && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black">
          <div className="flex items-center justify-between px-5 py-4">
            <p className="text-sm font-semibold text-white">Vision ingestion</p>
            <button onClick={closeCamera} className="rounded-full border border-white/15 p-2 text-white/60">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="relative flex-1 overflow-hidden">
            {captured ? (
              <img src={captured} alt="Captured frame" className="h-full w-full object-contain" />
            ) : (
              <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover" />
            )}
            {camError && <p className="absolute inset-x-6 top-1/2 text-center text-sm text-rose-300">{camError}</p>}
            <canvas ref={canvasRef} className="hidden" />
          </div>
          <div className="flex items-center justify-center gap-6 py-8">
            {captured ? (
              <>
                <button onClick={() => setCaptured(null)} className="rounded-full border border-white/20 px-5 py-3 text-xs text-white/70">Retake</button>
                <button onClick={closeCamera} className="rounded-full m-gradient-bg px-6 py-3 text-xs font-semibold text-white">Send to queue</button>
              </>
            ) : (
              <button onClick={capture} className="h-[72px] w-[72px] rounded-full border-4 border-white/80 p-1">

                <span className="block h-14 w-14 rounded-full bg-white" />
              </button>
            )}
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed inset-x-8 top-6 z-[60] rounded-xl border border-white/15 bg-[#1D1E28]/95 px-4 py-3 text-center text-xs text-white/85 backdrop-blur">
          {toast}
        </div>
      )}

      {/* SaaS & Enterprise Connectors Modal Sheet */}
      {connectorsOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
          <div className={`relative flex h-[92vh] w-full flex-col rounded-t-3xl border-t p-5 shadow-2xl overflow-hidden ${
            isLight ? 'border-slate-200 bg-white text-slate-900' : 'border-white/15 bg-zinc-950 text-white'
          }`}>
            <div className="flex items-center justify-between pb-3 border-b border-black/5 dark:border-white/10">
              <div className="flex items-center gap-2">
                <div className="grid h-8 w-8 place-items-center rounded-xl bg-indigo-600/15 text-indigo-500">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-display text-sm font-bold">Carol Ann Connectors & SaaS Ecosystem</h3>
                  <p className="text-[11px] text-slate-500 dark:text-white/50">170+ enterprise data bridges across 25 categories</p>
                </div>
              </div>
              <button
                onClick={() => setConnectorsOpen(false)}
                className="rounded-full p-2 text-slate-400 hover:bg-black/5 dark:hover:bg-white/10 hover:text-slate-800 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto m-scroll pt-4 pb-12">
              <SaaSConnectorsDirectory
                isLight={isLight}
                compact
                onConnectorToggled={(ids) => setConnectedSaasCount(ids.length)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Agent Selector Sheet for Phone Remote */}
      {agentSelectorOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
          <div
            className={`relative flex max-h-[85vh] w-full flex-col rounded-t-3xl border-t p-5 shadow-2xl overflow-hidden ${
              isLight ? 'border-slate-200 bg-white text-slate-900' : 'border-white/15 bg-[#12131C] text-white'
            }`}
          >
            <div className="flex items-center justify-between pb-3 border-b border-black/5 dark:border-white/10">
              <div>
                <h3 className="font-display text-base font-bold">Select Communicating Agent</h3>
                <p className="text-[11px] text-slate-500 dark:text-white/60">
                  Switch which specialized agent represents your phone remote
                </p>
              </div>
              <button
                onClick={() => setAgentSelectorOpen(false)}
                className={`rounded-full p-2 transition ${
                  isLight ? 'text-slate-500 hover:bg-slate-100' : 'text-white/60 hover:bg-white/10'
                }`}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto m-scroll pt-3 space-y-2 pb-8">
              {agents.map((a) => {
                const isSelected = a.id === activeAgentId;
                return (
                  <button
                    key={a.id}
                    onClick={() => {
                      switchActiveAgent(a.id);
                      setAgentSelectorOpen(false);
                    }}
                    className={`flex w-full items-center justify-between p-3 rounded-2xl border text-left transition shadow-sm ${
                      isSelected
                        ? isLight
                          ? 'border-[var(--m-accent)] bg-[var(--m-accent)]/10 ring-2 ring-[var(--m-accent)]/30'
                          : 'border-[var(--m-accent)] bg-[var(--m-accent)]/20 ring-2 ring-white/20'
                        : isLight
                          ? 'border-slate-200 bg-white hover:bg-slate-50'
                          : 'border-white/10 bg-white/[0.04] hover:bg-white/8'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="p-1 rounded-xl"
                        style={{
                          background: `linear-gradient(135deg, ${a.skin.body[0]}25, ${a.skin.body[1]}25)`,
                        }}
                      >
                        <AgentAvatar
                          skin={a.skin}
                          size={42}
                          active={isSelected}
                          agentId={a.id}
                          agentName={a.name}
                          emoji3dId={a.emoji3dId}
                        />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm">{a.name}</span>
                          <span className={`text-[9.5px] uppercase font-bold px-2 py-0.5 rounded-full border ${
                            isLight ? 'border-slate-200 bg-slate-100 text-slate-600' : 'border-white/10 bg-white/5 text-white/60'
                          }`}>
                            {a.category}
                          </span>
                        </div>
                        <p className={`text-xs line-clamp-1 font-medium ${isLight ? 'text-slate-600' : 'text-white/70'}`}>
                          {a.role}
                        </p>
                      </div>
                    </div>
                    {isSelected ? (
                      <span className="h-6 w-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    ) : (
                      <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${
                        isLight ? 'border-slate-200 text-slate-600' : 'border-white/10 text-white/60'
                      }`}>
                        Switch
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* All Pacers Selector Sheet for Phone Remote */}
      {pacerSelectorOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
          <div
            className={`relative flex max-h-[85vh] w-full flex-col rounded-t-3xl border-t p-5 shadow-2xl overflow-hidden ${
              isLight ? 'border-slate-200 bg-white text-slate-900' : 'border-white/15 bg-[#12131C] text-white'
            }`}
          >
            <div className="flex items-center justify-between pb-3 border-b border-black/5 dark:border-white/10">
              <div>
                <h3 className="font-display text-base font-bold">Select Individual Pacer</h3>
                <p className="text-[11px] text-slate-500 dark:text-white/60">
                  Talk or run workflows directly with any Pacer on its isolated Cloud VM
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPacerSelectorOpen(false)}
                className={`rounded-full p-2 transition ${
                  isLight ? 'text-slate-500 hover:bg-slate-100' : 'text-white/60 hover:bg-white/10'
                }`}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto m-scroll pt-3 space-y-2 pb-8">
              {pacers.map((p) => {
                const isSelected = p.id === activePacer?.id;
                const pIdentity = resolvePacerPersonaIdentity({
                  id: p.id,
                  agentId: p.archetypeId,
                  name: p.name,
                  emoji3dId: p.emoji3dId,
                  voiceName: p.voiceName,
                });
                const pRoutinesCount = (workflowState?.routines || []).filter(
                  (r) => r.pacerId === p.id || (!r.pacerId && r.botId === p.archetypeId),
                ).length;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      switchActivePacer(p.id);
                      setPacerSelectorOpen(false);
                    }}
                    className={`flex w-full items-center justify-between p-3 rounded-2xl border text-left transition shadow-sm ${
                      isSelected
                        ? isLight
                          ? 'border-[var(--m-accent)] bg-[var(--m-accent)]/10 ring-2 ring-[var(--m-accent)]/30'
                          : 'border-[var(--m-accent)] bg-[var(--m-accent)]/20 ring-2 ring-white/20'
                        : isLight
                          ? 'border-slate-200 bg-white hover:bg-slate-50'
                          : 'border-white/10 bg-white/[0.04] hover:bg-white/8'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Emoji3DAvatar preset={pIdentity.emoji3d} size={42} active={isSelected} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm truncate">{p.name}</span>
                          <span
                            className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded border ${
                              isLight
                                ? 'border-amber-200 bg-amber-50 text-amber-800'
                                : 'border-amber-400/30 bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {pIdentity.voice.name}
                          </span>
                        </div>
                        <p className={`text-xs line-clamp-1 font-medium ${isLight ? 'text-slate-600' : 'text-white/70'}`}>
                          {p.role}
                        </p>
                        <p className="text-[10px] font-mono opacity-60">
                          {p.cloudComputer.instanceId} · {pRoutinesCount} workflow{pRoutinesCount === 1 ? '' : 's'}
                        </p>
                      </div>
                    </div>
                    {isSelected ? (
                      <span className="h-6 w-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    ) : (
                      <span
                        className={`text-xs font-semibold px-2.5 py-1 rounded-full border shrink-0 ${
                          isLight ? 'border-slate-200 text-slate-600' : 'border-white/10 text-white/60'
                        }`}
                      >
                        Chat
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
    </div>
  );
};

export default MobileRemote;
