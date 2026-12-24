import React, { useState } from 'react';
import {
  Cpu,
  Plus,
  Power,
  Moon,
  RotateCw,
  RefreshCw,
  ShieldOff,
  Edit3,
  Check,
  X,
  Terminal,
  FileCode2,
  ChevronDown,
  ChevronRight,
  Globe,
  Loader2,
  Sliders,
  Volume2,
  Square,
  Sparkles,
  MessageSquare,
} from 'lucide-react';
import {
  WORKFLOW_AGENT_OPTIONS,
  type CloudComputerRegion,
  type PacerAutonomyMode,
  type PacerPlanTier,
  type PacerProfile,
  type WorkflowRoutine,
} from '@/data/workflowTypes';
import {
  pickFreshPersonaDefaults,
  resolvePacerPersonaIdentity,
} from '@/lib/personaIdentity';
import { speakAsPersona, useVoicePlayback } from '@/lib/voiceSpeaker';
import { Emoji3DAvatar } from '@/components/common/Emoji3DAvatar';
import { PersonaIdentityPicker } from '@/components/common/PersonaIdentityPicker';

interface WorkflowPacersPanelProps {
  isLight: boolean;
  pacers: PacerProfile[];
  routines: WorkflowRoutine[];
  onCreatePacer: (payload: {
    name: string;
    archetypeId?: string;
    role?: string;
    ownedJob?: string;
    autonomyMode?: PacerAutonomyMode;
    planTier?: PacerPlanTier;
    personaInstructions?: string;
    voiceName?: string;
    emoji3dId?: string;
    region?: CloudComputerRegion;
  }) => Promise<void>;
  onUpdatePacer: (
    id: string,
    patch: {
      name?: string;
      role?: string;
      region?: CloudComputerRegion;
      voiceName?: string;
      emoji3dId?: string;
    },
  ) => Promise<void>;
  onControlComputer: (
    id: string,
    action: 'boot' | 'sleep' | 'restart' | 'reset_sandbox',
  ) => Promise<void>;
  onOpenPacerSkills?: (pacerId: string) => void;
  onChatWithPacer?: (pacerId: string) => void;
}

const REGIONS: Array<{ id: CloudComputerRegion; label: string }> = [
  { id: 'us-east5', label: 'us-east5 (Columbus)' },
  { id: 'us-west1', label: 'us-west1 (Oregon)' },
  { id: 'us-central1', label: 'us-central1 (Iowa)' },
  { id: 'europe-west1', label: 'europe-west1 (Belgium)' },
  { id: 'asia-northeast1', label: 'asia-northeast1 (Tokyo)' },
];

export const WorkflowPacersPanel: React.FC<WorkflowPacersPanelProps> = ({
  isLight,
  pacers,
  routines,
  onCreatePacer,
  onUpdatePacer,
  onControlComputer,
  onOpenPacerSkills,
  onChatWithPacer,
}) => {
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newArchetype, setNewArchetype] = useState('carol-anchor');
  const [newRole, setNewRole] = useState('');
  const [newOwnedJob, setNewOwnedJob] = useState('');
  const [newAutonomy, setNewAutonomy] = useState<PacerAutonomyMode>('ask_approval');
  const [newPlanTier, setNewPlanTier] = useState<PacerPlanTier>('pro');
  const [newRegion, setNewRegion] = useState<CloudComputerRegion>('us-east5');
  const [newInstructions, setNewInstructions] = useState('');
  const freshNewDefaults = pickFreshPersonaDefaults(
    pacers.map((p) => p.emoji3dId || '').filter(Boolean),
    pacers.map((p) => p.voiceName || '').filter(Boolean),
    'new-pacer',
  );
  const [newEmoji3dId, setNewEmoji3dId] = useState(freshNewDefaults.emoji3dId);
  const [newVoiceName, setNewVoiceName] = useState(freshNewDefaults.voiceName);
  const [submitting, setSubmitting] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState('');
  const [editEmoji3dId, setEditEmoji3dId] = useState('');
  const [editVoiceName, setEditVoiceName] = useState('');
  const [customizingIdentityId, setCustomizingIdentityId] = useState<string | null>(null);

  const [expandedConsoleId, setExpandedConsoleId] = useState<string | null>(null);
  const [busyActionKey, setBusyActionKey] = useState<string | null>(null);
  const playback = useVoicePlayback();

  const cardCls = isLight
    ? 'rounded-xl border border-slate-200/85 bg-white/95 text-slate-900 shadow-xs'
    : 'rounded-xl border border-white/10 bg-zinc-900/75 text-white';

  const fieldCls = isLight
    ? 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[var(--m-accent)] focus:outline-none'
    : 'w-full rounded-lg border border-white/12 bg-zinc-950/80 px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-[var(--m-accent-soft)] focus:outline-none';

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setSubmitting(true);
    try {
      await onCreatePacer({
        name: newName.trim(),
        archetypeId: newArchetype,
        role: newRole.trim() || undefined,
        ownedJob: newOwnedJob.trim() || undefined,
        autonomyMode: newAutonomy,
        planTier: newPlanTier,
        region: newRegion,
        voiceName: newVoiceName,
        emoji3dId: newEmoji3dId,
        personaInstructions: newInstructions.trim() || undefined,
      });
      setNewName('');
      setNewRole('');
      setNewOwnedJob('');
      setNewInstructions('');
      const nextFresh = pickFreshPersonaDefaults(
        [...pacers.map((p) => p.emoji3dId || ''), newEmoji3dId].filter(Boolean),
        [...pacers.map((p) => p.voiceName || ''), newVoiceName].filter(Boolean),
        `new-${pacers.length + 1}`,
      );
      setNewEmoji3dId(nextFresh.emoji3dId);
      setNewVoiceName(nextFresh.voiceName);
      setCreating(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleControl = async (
    pacerId: string,
    action: 'boot' | 'sleep' | 'restart' | 'reset_sandbox',
  ) => {
    const key = `${pacerId}:${action}`;
    setBusyActionKey(key);
    try {
      await onControlComputer(pacerId, action);
    } finally {
      setBusyActionKey(null);
    }
  };

  const handleSaveEdit = async (pacerId: string) => {
    if (!editName.trim()) return;
    setBusyActionKey(`${pacerId}:edit`);
    try {
      await onUpdatePacer(pacerId, {
        name: editName.trim(),
        role: editRole.trim() || undefined,
        emoji3dId: editEmoji3dId || undefined,
        voiceName: editVoiceName || undefined,
      });
      setEditingId(null);
    } finally {
      setBusyActionKey(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider">
            Pacers & Isolated Cloud Computers ({pacers.length})
          </h2>
          <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-white/55'}`}>
            Every individual Pacer runs inside its own isolated Cloud Computer with a dedicated browser session, workspace storage, and zero payment access.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreating((v) => !v)}
          className="flex items-center gap-1.5 rounded-lg m-gradient-bg px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:opacity-95"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{creating ? 'Close Form' : 'New Pacer & Cloud Computer'}</span>
        </button>
      </div>

      {/* Create New Pacer Form */}
      {creating && (
        <form onSubmit={handleCreate} className={`${cardCls} p-5 space-y-4`}>
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--m-accent)]">
              Provision New Pacer & Dedicated Cloud Computer
            </h3>
            <span className="flex items-center gap-1 text-[11px] font-mono text-amber-500">
              <ShieldOff className="h-3.5 w-3.5" /> Payment Access Locked
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider opacity-60 mb-1">
                Pacer Name
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g., Maya, Atlas, Concierge-1"
                className={fieldCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider opacity-60 mb-1">
                Role / Specialty
              </label>
              <input
                type="text"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value)}
                placeholder="e.g., Reservations & Local Concierge"
                className={fieldCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider opacity-60 mb-1">
                Base Archetype
              </label>
              <select
                value={newArchetype}
                onChange={(e) => setNewArchetype(e.target.value)}
                className={fieldCls}
              >
                {WORKFLOW_AGENT_OPTIONS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} — {a.role}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider opacity-60 mb-1">
                Cloud Computer Region
              </label>
              <select
                value={newRegion}
                onChange={(e) => setNewRegion(e.target.value as CloudComputerRegion)}
                className={fieldCls}
              >
                {REGIONS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider opacity-60 mb-1">
                Autonomy Mode
              </label>
              <select
                value={newAutonomy}
                onChange={(e) => setNewAutonomy(e.target.value as PacerAutonomyMode)}
                className={fieldCls}
              >
                <option value="draft_only">Draft-Only</option>
                <option value="ask_approval">Ask Approval Before Acting</option>
                <option value="autonomous_defined">Autonomous (Defined Reversible Work)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider opacity-60 mb-1">
                System Plan Tier
              </label>
              <select
                value={newPlanTier}
                onChange={(e) => setNewPlanTier(e.target.value as PacerPlanTier)}
                className={fieldCls}
              >
                <option value="starter">Starter (Gmail, Calendar, Drive, Slack, Web, Phone)</option>
                <option value="pro">Pro (+ CRM, Cloud Storage, Forms, Gated Payments)</option>
                <option value="enterprise">Enterprise (+ Internal Tools &amp; Custom APIs/MCP)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider opacity-60 mb-1">
                Owned Job / Outcome Mandate
              </label>
              <input
                type="text"
                value={newOwnedJob}
                onChange={(e) => setNewOwnedJob(e.target.value)}
                placeholder="e.g., Own vendor quotes, calendar booking & CRM updates"
                className={fieldCls}
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider opacity-60 mb-1">
              Direct Persona Guidance (optional)
            </label>
            <textarea
              rows={2}
              value={newInstructions}
              onChange={(e) => setNewInstructions(e.target.value)}
              placeholder="How this Pacer should communicate and work inside its workflows…"
              className={fieldCls}
            />
          </div>

          <PersonaIdentityPicker
            speakerId="create-new-pacer"
            personaName={newName || 'New Pacer'}
            emoji3dId={newEmoji3dId}
            voiceName={newVoiceName}
            isLight={isLight}
            onChangeEmoji3d={setNewEmoji3dId}
            onChangeVoice={setNewVoiceName}
          />

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreating(false)}
              className={`rounded-lg border px-3.5 py-1.5 text-xs font-medium ${
                isLight ? 'border-slate-200 text-slate-600' : 'border-white/12 text-white/75'
              }`}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg m-gradient-bg px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
            >
              {submitting ? 'Provisioning…' : 'Provision Pacer & VM'}
            </button>
          </div>
        </form>
      )}

      {/* Pacer Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {pacers.map((pacer) => {
          const vm = pacer.cloudComputer;
          const assignedRoutines = routines.filter(
            (r) => r.pacerId === pacer.id || (!r.pacerId && r.botId === pacer.archetypeId),
          );
          const isEditing = editingId === pacer.id;
          const isCustomizingIdentity = customizingIdentityId === pacer.id;
          const isExpanded = expandedConsoleId === pacer.id;
          const identity = resolvePacerPersonaIdentity({
            id: pacer.id,
            agentId: pacer.archetypeId,
            name: pacer.name,
            emoji3dId: pacer.emoji3dId,
            voiceName: pacer.voiceName,
          });
          const pacerSpeakerId = `pacer-card:${pacer.id}`;
          const isSpeaking =
            playback.speakerId === pacerSpeakerId && playback.status !== 'idle';

          const statusTone =
            vm.status === 'running'
              ? 'text-emerald-500'
              : vm.status === 'sleeping'
              ? 'text-slate-400'
              : 'text-sky-500';

          const handleSpeakPacer = () => {
            void speakAsPersona({
              speakerId: pacerSpeakerId,
              text: `Hi, I am ${pacer.name}, your ${pacer.role}. ${identity.voice.previewLine}`,
              voiceName: identity.voice.name,
              voiceStyle: pacer.voiceStyle || identity.voice.stylePrompt,
              toggle: true,
            });
          };

          return (
            <div key={pacer.id} className={`${cardCls} p-5 flex flex-col justify-between gap-4`}>
              <div className="space-y-3.5">
                {/* Identity Header with Sculpted 3D Emoji & Voice */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <Emoji3DAvatar
                      preset={identity.emoji3d}
                      size={52}
                      speaking={isSpeaking}
                      active={vm.status === 'running'}
                      onClick={handleSpeakPacer}
                      title={`Click to hear ${pacer.name} (${identity.voice.name})`}
                    />
                    <div className="min-w-0 flex-1">
                      {isEditing ? (
                        <div className="space-y-2">
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className={fieldCls}
                            placeholder="Pacer name"
                          />
                          <input
                            type="text"
                            value={editRole}
                            onChange={(e) => setEditRole(e.target.value)}
                            className={fieldCls}
                            placeholder="Role"
                          />
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleSaveEdit(pacer.id)}
                              disabled={busyActionKey === `${pacer.id}:edit`}
                              className="flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                            >
                              <Check className="h-3 w-3" /> Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="flex items-center gap-1 rounded-md border border-slate-300/60 px-2.5 py-1 text-[11px]"
                            >
                              <X className="h-3 w-3" /> Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-semibold truncate">{pacer.name}</h3>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(pacer.id);
                                setEditName(pacer.name);
                                setEditRole(pacer.role);
                                setEditEmoji3dId(identity.emoji3d.id);
                                setEditVoiceName(identity.voice.name);
                              }}
                              className="opacity-55 hover:opacity-100"
                              title="Rename Pacer"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-white/55'}`}>
                            {pacer.role}
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={handleSpeakPacer}
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-medium transition ${
                                isSpeaking
                                  ? 'border-amber-500 bg-amber-500 text-white'
                                  : isLight
                                    ? 'border-amber-200 bg-amber-50/80 text-amber-800 hover:bg-amber-100'
                                    : 'border-amber-400/30 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                              }`}
                              title={`Play ${pacer.name}'s ${identity.voice.name} voice`}
                            >
                              {isSpeaking ? (
                                <Square className="h-2.5 w-2.5 fill-current" />
                              ) : (
                                <Volume2 className="h-3 w-3" />
                              )}
                              <span>
                                {identity.voice.name} · {identity.voice.timbre}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setCustomizingIdentityId(isCustomizingIdentity ? null : pacer.id)
                              }
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-medium transition ${
                                isCustomizingIdentity
                                  ? 'border-[var(--m-accent)] bg-[var(--m-accent)]/15 text-[var(--m-accent)]'
                                  : isLight
                                    ? 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                    : 'border-white/12 bg-white/[0.04] text-white/75 hover:bg-white/10'
                              }`}
                            >
                              <Sparkles className="h-2.5 w-2.5" />
                              <span>{isCustomizingIdentity ? 'Done' : 'Change 3D & Voice'}</span>
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className={`text-[11px] font-mono font-semibold uppercase ${statusTone}`}>
                      ● {vm.status}
                    </span>
                    <p className={`text-[10.5px] font-mono ${isLight ? 'text-slate-400' : 'text-white/45'}`}>
                      {assignedRoutines.length} workflow{assignedRoutines.length === 1 ? '' : 's'}
                    </p>
                  </div>
                </div>

                {/* Expandable 3D Emoji & Voice Persona Customizer */}
                {isCustomizingIdentity && (
                  <PersonaIdentityPicker
                    speakerId={pacer.id}
                    personaName={pacer.name}
                    emoji3dId={identity.emoji3d.id}
                    voiceName={identity.voice.name}
                    isLight={isLight}
                    compact
                    onChangeEmoji3d={(nextEmoji) => {
                      void onUpdatePacer(pacer.id, { emoji3dId: nextEmoji });
                    }}
                    onChangeVoice={(nextVoice) => {
                      void onUpdatePacer(pacer.id, { voiceName: nextVoice });
                    }}
                  />
                )}

                {/* Dedicated Cloud Computer Spec Box */}
                <div
                  className={`rounded-lg border p-3.5 space-y-2.5 ${
                    isLight ? 'border-slate-200/80 bg-slate-50/75' : 'border-white/10 bg-black/30'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-mono font-semibold">
                      <Cpu className="h-3.5 w-3.5 text-[var(--m-accent)]" />
                      {vm.instanceId}
                    </span>
                    <span className="text-[11px] font-mono opacity-65">
                      {vm.vcpu} vCPU · {vm.memoryGb} GB RAM
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-[11px]">
                    <div className="flex items-center gap-1.5">
                      <Globe className="h-3.5 w-3.5 opacity-55 shrink-0" />
                      <select
                        value={vm.region}
                        onChange={(e) =>
                          void onUpdatePacer(pacer.id, {
                            region: e.target.value as CloudComputerRegion,
                          })
                        }
                        aria-label={`Cloud Computer region for ${pacer.name}`}
                        className={`rounded border px-2 py-0.5 font-mono text-[11px] ${
                          isLight
                            ? 'border-slate-200 bg-white text-slate-800'
                            : 'border-white/12 bg-zinc-900 text-white/85'
                        }`}
                      >
                        {REGIONS.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.id}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono text-[10.5px] text-amber-600 dark:text-amber-300">
                      <ShieldOff className="h-3.5 w-3.5 shrink-0" />
                      <span>Payment Access: Blocked</span>
                    </div>
                  </div>

                  <div className={`text-[11px] font-mono ${isLight ? 'text-slate-500' : 'text-white/50'}`}>
                    Isolated Browser Context: {vm.isolatedContextId}
                  </div>

                  {vm.activeTask && (
                    <div className="text-[11px] font-medium text-[var(--m-accent)]">
                      Active task: {vm.activeTask}
                    </div>
                  )}

                  {/* VM Power & Sandbox Controls */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {(
                      [
                        { id: 'boot', label: 'Boot', icon: Power },
                        { id: 'sleep', label: 'Sleep', icon: Moon },
                        { id: 'restart', label: 'Restart', icon: RotateCw },
                        { id: 'reset_sandbox', label: 'Reset Sandbox', icon: RefreshCw },
                      ] as const
                    ).map((ctrl) => {
                      const busy = busyActionKey === `${pacer.id}:${ctrl.id}`;
                      return (
                        <button
                          key={ctrl.id}
                          type="button"
                          disabled={busy}
                          onClick={() => void handleControl(pacer.id, ctrl.id)}
                          className={`flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
                            isLight
                              ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                              : 'border-white/12 bg-white/[0.04] text-white/80 hover:bg-white/10'
                          }`}
                        >
                          {busy ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <ctrl.icon className="h-3 w-3" />
                          )}
                          <span>{ctrl.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Action Pacer Summary Strip */}
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-[11px] ${
                    isLight ? 'border-slate-200/80 bg-white' : 'border-white/10 bg-white/[0.02]'
                  }`}
                >
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <p className={`truncate ${isLight ? 'text-slate-700' : 'text-white/80'}`}>
                      <strong className="font-semibold">Owned Job:</strong>{' '}
                      {pacer.ownedJob || 'Action Pacer ready for workflow outcomes.'}
                    </p>
                    <p className="font-mono text-[10.5px] opacity-65">
                      Mode: {(pacer.autonomyMode || 'ask_approval').replace('_', ' ')} · Plan:{' '}
                      {(pacer.planTier || 'starter').toUpperCase()} · {pacer.skillIds?.length || 0} skills ·{' '}
                      {Object.values(pacer.connections || {}).filter((v) => v !== 'off').length} connected services
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {onChatWithPacer && (
                      <button
                        type="button"
                        onClick={() => onChatWithPacer(pacer.id)}
                        className="flex items-center gap-1 rounded-md m-gradient-bg px-2.5 py-1 text-[11px] font-semibold text-white shadow-xs transition hover:opacity-95"
                      >
                        <MessageSquare className="h-3 w-3" /> Direct Chat
                      </button>
                    )}
                    {onOpenPacerSkills && (
                      <button
                        type="button"
                        onClick={() => onOpenPacerSkills(pacer.id)}
                        className="flex items-center gap-1 rounded-md border border-[var(--m-accent)]/40 bg-[var(--m-accent)]/10 px-2.5 py-1 text-[11px] font-semibold text-[var(--m-accent)] shrink-0 hover:bg-[var(--m-accent)]/15"
                      >
                        <Sliders className="h-3 w-3" /> Skills &amp; Permissions
                      </button>
                    )}
                  </div>
                </div>

                {/* Assigned Workflow Names */}
                {assignedRoutines.length > 0 && (
                  <div className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-white/65'}`}>
                    <span className="font-semibold">Workflows on this Cloud Computer: </span>
                    {assignedRoutines
                      .map((r) =>
                        r.pacerName && r.pacerName !== pacer.name
                          ? `${r.name} (as "${r.pacerName}")`
                          : r.name,
                      )
                      .join(' · ')}
                  </div>
                )}
              </div>

              {/* Expandable Isolated Files & Console Log */}
              <div className={`border-t pt-2.5 ${isLight ? 'border-slate-100' : 'border-white/10'}`}>
                <button
                  type="button"
                  onClick={() => setExpandedConsoleId(isExpanded ? null : pacer.id)}
                  className="flex w-full items-center justify-between text-[11px] font-mono opacity-75 hover:opacity-100"
                >
                  <span className="flex items-center gap-1.5">
                    <Terminal className="h-3.5 w-3.5" />
                    Isolated Files ({vm.workspaceFiles.length}) & Console ({vm.consoleLog.length})
                  </span>
                  {isExpanded ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                </button>

                {isExpanded && (
                  <div className="mt-3 space-y-3">
                    {vm.workspaceFiles.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[10.5px] font-semibold uppercase tracking-wider opacity-60">
                          Sandbox Files
                        </p>
                        {vm.workspaceFiles.slice(0, 4).map((f) => (
                          <div
                            key={`${f.name}-${f.updatedAt}`}
                            className={`rounded-md border px-2.5 py-1.5 text-[11px] ${
                              isLight ? 'border-slate-200 bg-slate-50' : 'border-white/10 bg-black/40'
                            }`}
                          >
                            <div className="flex items-center justify-between font-mono text-[10.5px]">
                              <span className="flex items-center gap-1 font-semibold">
                                <FileCode2 className="h-3 w-3 opacity-65" />
                                {f.name}
                              </span>
                              <span className="opacity-55">
                                {new Date(f.updatedAt).toLocaleTimeString()}
                              </span>
                            </div>
                            <p className="mt-1 line-clamp-2 opacity-75">{f.preview}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="space-y-1">
                      <p className="text-[10.5px] font-semibold uppercase tracking-wider opacity-60">
                        Cloud Computer Console
                      </p>
                      <div
                        className={`max-h-36 overflow-y-auto rounded-md border p-2.5 font-mono text-[10.5px] space-y-1 ${
                          isLight
                            ? 'border-slate-200 bg-slate-900 text-slate-100'
                            : 'border-white/10 bg-black/60 text-white/80'
                        }`}
                      >
                        {vm.consoleLog.slice(0, 12).map((entry, idx) => (
                          <div key={`${entry.timestamp}-${idx}`} className="leading-snug">
                            <span className="opacity-50">
                              [{new Date(entry.timestamp).toLocaleTimeString()}]
                            </span>{' '}
                            <span
                              className={
                                entry.level === 'warn'
                                  ? 'text-rose-400'
                                  : entry.level === 'action'
                                  ? 'text-emerald-400'
                                  : 'text-sky-300'
                              }
                            >
                              {entry.level.toUpperCase()}
                            </span>{' '}
                            {entry.message}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
