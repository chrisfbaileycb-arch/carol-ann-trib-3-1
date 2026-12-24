import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  ShieldCheck,
  ShieldOff,
  Cpu,
  Play,
  Check,
  Lock,
  Loader2,
  Sliders,
  Link2,
  Briefcase,
  AlertTriangle,
  Volume2,
} from 'lucide-react';
import {
  PACER_ACTION_SKILLS,
  PACER_SERVICE_CONNECTIONS,
  type PacerAutonomyMode,
  type PacerConnectionPermission,
  type PacerPlanTier,
  type PacerProfile,
} from '@/data/workflowTypes';
import { resolvePacerPersonaIdentity } from '@/lib/personaIdentity';
import { speakAsPersona, useVoicePlayback } from '@/lib/voiceSpeaker';
import { Emoji3DAvatar } from '@/components/common/Emoji3DAvatar';

interface WorkflowPacerSkillsPanelProps {
  isLight: boolean;
  pacers: PacerProfile[];
  initialPacerId?: string | null;
  onUpdatePacer: (
    id: string,
    patch: {
      ownedJob?: string;
      knowledgeNotes?: string;
      autonomyMode?: PacerAutonomyMode;
      askBeforeIrreversible?: boolean;
      escalateOnAmbiguity?: boolean;
      proactiveMode?: boolean;
      planTier?: PacerPlanTier;
      skillIds?: string[];
      connections?: Record<string, PacerConnectionPermission>;
    },
  ) => Promise<void>;
  onExecuteSkill: (
    pacerId: string,
    payload: {
      skillId: string;
      serviceId?: string;
      instruction: string;
      recipientOrTarget?: string;
      estimatedAmount?: string;
      actionAutonomyOverride?: PacerAutonomyMode;
      irreversibleAction?: boolean;
    },
  ) => Promise<void>;
}

const PLAN_RANK: Record<PacerPlanTier, number> = {
  starter: 1,
  pro: 2,
  enterprise: 3,
};

const AUTONOMY_MODES: Array<{
  id: PacerAutonomyMode;
  label: string;
  desc: string;
}> = [
  {
    id: 'draft_only',
    label: 'Draft-Only',
    desc: 'Prepares drafts, memos, and proposals in the Pacer workspace without sending or mutating external systems.',
  },
  {
    id: 'ask_approval',
    label: 'Ask Before Acting',
    desc: 'Pauses at an inline Approval Card before sending messages, modifying records, or completing bookings.',
  },
  {
    id: 'autonomous_defined',
    label: 'Autonomous (Defined Work)',
    desc: 'Independently handles defined reversible tasks, while still asking before hard-to-reverse actions or escalations.',
  },
];

const PERMISSION_OPTIONS: Array<{ id: PacerConnectionPermission; label: string }> = [
  { id: 'off', label: 'Off' },
  { id: 'read_only', label: 'Read Only' },
  { id: 'draft_only', label: 'Draft Only' },
  { id: 'ask_approval', label: 'Ask Approval' },
  { id: 'authorized', label: 'Authorized' },
];

export const WorkflowPacerSkillsPanel: React.FC<WorkflowPacerSkillsPanelProps> = ({
  isLight,
  pacers,
  initialPacerId,
  onUpdatePacer,
  onExecuteSkill,
}) => {
  const [selectedId, setSelectedId] = useState<string>(initialPacerId || pacers[0]?.id || '');
  const selectedPacer = pacers.find((p) => p.id === selectedId) || pacers[0] || null;
  const playback = useVoicePlayback();

  const [ownedJob, setOwnedJob] = useState('');
  const [knowledgeNotes, setKnowledgeNotes] = useState('');
  const [savingIdentity, setSavingIdentity] = useState(false);

  const [activeSkillId, setActiveSkillId] = useState<string | null>(null);
  const [runServiceId, setRunServiceId] = useState('');
  const [runTarget, setRunTarget] = useState('');
  const [runAmount, setRunAmount] = useState('');
  const [runInstruction, setRunInstruction] = useState('');
  const [runningSkill, setRunningSkill] = useState(false);

  useEffect(() => {
    if (initialPacerId && pacers.some((p) => p.id === initialPacerId)) {
      setSelectedId(initialPacerId);
    }
  }, [initialPacerId, pacers]);

  useEffect(() => {
    if (!selectedPacer) return;
    setOwnedJob(selectedPacer.ownedJob || '');
    setKnowledgeNotes(selectedPacer.knowledgeNotes || '');
  }, [selectedPacer]);

  if (!selectedPacer) return null;

  const planRank = PLAN_RANK[selectedPacer.planTier || 'starter'];

  const cardCls = isLight
    ? 'rounded-xl border border-slate-200/85 bg-white/95 text-slate-900 shadow-xs'
    : 'rounded-xl border border-white/10 bg-zinc-900/75 text-white';

  const fieldCls = isLight
    ? 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[var(--m-accent)] focus:outline-none'
    : 'w-full rounded-lg border border-white/12 bg-zinc-950/80 px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-[var(--m-accent-soft)] focus:outline-none';

  const toggleSkill = async (skillId: string) => {
    const current = new Set(selectedPacer.skillIds || []);
    if (current.has(skillId)) {
      current.delete(skillId);
    } else {
      current.add(skillId);
    }
    await onUpdatePacer(selectedPacer.id, { skillIds: Array.from(current) });
  };

  const setConnectionPermission = async (
    serviceId: string,
    permission: PacerConnectionPermission,
  ) => {
    await onUpdatePacer(selectedPacer.id, {
      connections: {
        ...selectedPacer.connections,
        [serviceId]: permission,
      },
    });
  };

  const handleSaveIdentity = async () => {
    setSavingIdentity(true);
    try {
      await onUpdatePacer(selectedPacer.id, {
        ownedJob,
        knowledgeNotes,
      });
    } finally {
      setSavingIdentity(false);
    }
  };

  const openSkillLauncher = (skillId: string) => {
    if (activeSkillId === skillId) {
      setActiveSkillId(null);
      return;
    }
    const def = PACER_ACTION_SKILLS.find((s) => s.id === skillId);
    setActiveSkillId(skillId);
    setRunServiceId(def?.requiredServices[0] || 'web-browser');
    setRunTarget('');
    setRunAmount(def?.requiresPaymentHandoff ? '$120.00' : '');
    setRunInstruction(def?.sampleInstruction || '');
  };

  const handleLaunchSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSkillId || !runInstruction.trim()) return;
    setRunningSkill(true);
    try {
      await onExecuteSkill(selectedPacer.id, {
        skillId: activeSkillId,
        serviceId: runServiceId || undefined,
        instruction: runInstruction.trim(),
        recipientOrTarget: runTarget.trim() || undefined,
        estimatedAmount: runAmount.trim() || undefined,
      });
      setActiveSkillId(null);
    } finally {
      setRunningSkill(false);
    }
  };

  const serviceGroups: Array<{
    id: 'google' | 'core' | 'custom_systems';
    title: string;
    subtitle: string;
  }> = [
    {
      id: 'google',
      title: 'Google Services',
      subtitle: 'Gmail, Google Calendar, and Google Drive with granular per-Pacer permissions',
    },
    {
      id: 'core',
      title: 'Core Channels & Web',
      subtitle: 'Email, Slack, isolated Web Browser, and Phone / SMS concierge',
    },
    {
      id: 'custom_systems',
      title: 'Custom Pacer Systems',
      subtitle: 'CRMs, cloud storage, forms, gated payments, and internal tools — availability varies by Pacer & plan',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Action Pacer Header & Selector */}
      <div className={`${cardCls} p-5 space-y-4`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl space-y-1">
            <div className="flex items-center gap-2">
              <Briefcase className="h-4 w-4 text-[var(--m-accent)]" />
              <h2 className="text-sm font-semibold">
                Action Pacer Skills, Autonomy &amp; Permissioned Connections
              </h2>
            </div>
            <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-600' : 'text-white/65'}`}>
              An Action Pacer is an AI worker built to own a job and deliver a real outcome — combining your instructions, knowledge, memory, and connected tools, then bringing people in whenever judgment or approval is needed.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {(() => {
              const iden = resolvePacerPersonaIdentity({
                id: selectedPacer.id,
                agentId: selectedPacer.archetypeId,
                name: selectedPacer.name,
                emoji3dId: selectedPacer.emoji3dId,
                voiceName: selectedPacer.voiceName,
              });
              const spkId = `skills-pacer:${selectedPacer.id}`;
              const isSpk = playback.speakerId === spkId && playback.status !== 'idle';
              const speakNow = () =>
                void speakAsPersona({
                  speakerId: spkId,
                  text: `Hi, I am ${selectedPacer.name}. ${iden.voice.previewLine}`,
                  voiceName: iden.voice.name,
                  voiceStyle: selectedPacer.voiceStyle || iden.voice.stylePrompt,
                  toggle: true,
                });
              return (
                <>
                  <Emoji3DAvatar
                    preset={iden.emoji3d}
                    size={38}
                    speaking={isSpk}
                    onClick={speakNow}
                    title={`Hear ${selectedPacer.name} (${iden.voice.name})`}
                  />
                  <button
                    type="button"
                    onClick={speakNow}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-mono ${
                      isSpk
                        ? 'border-amber-500 bg-amber-500 text-white'
                        : isLight
                          ? 'border-amber-200 bg-amber-50 text-amber-800'
                          : 'border-amber-400/30 bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    <Volume2 className="h-3 w-3" />
                    <span>{iden.voice.name}</span>
                  </button>
                </>
              );
            })()}
            <select
              value={selectedPacer.id}
              onChange={(e) => setSelectedId(e.target.value)}
              aria-label="Select Pacer to configure"
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                isLight
                  ? 'border-slate-200 bg-white text-slate-900'
                  : 'border-white/15 bg-zinc-950 text-white'
              }`}
            >
              {pacers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {p.role}
                </option>
              ))}
            </select>
            <select
              value={selectedPacer.planTier || 'starter'}
              onChange={(e) =>
                void onUpdatePacer(selectedPacer.id, {
                  planTier: e.target.value as PacerPlanTier,
                })
              }
              aria-label="Pacer plan tier"
              className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs uppercase ${
                isLight
                  ? 'border-slate-200 bg-slate-50 text-slate-800'
                  : 'border-white/15 bg-white/[0.05] text-white/90'
              }`}
            >
              <option value="starter">Plan: Starter</option>
              <option value="pro">Plan: Pro</option>
              <option value="enterprise">Plan: Enterprise</option>
            </select>
          </div>
        </div>

        {/* Owned Job & Persistent Knowledge / Memory */}
        <div
          className={`grid grid-cols-1 gap-3 border-t pt-4 md:grid-cols-2 ${
            isLight ? 'border-slate-100' : 'border-white/10'
          }`}
        >
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider opacity-60 mb-1">
              Owned Job &amp; Outcome Mandate
            </label>
            <textarea
              rows={2}
              value={ownedJob}
              onChange={(e) => setOwnedJob(e.target.value)}
              placeholder="What concrete job and outcome does this Action Pacer own?"
              className={fieldCls}
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider opacity-60 mb-1">
              Knowledge, SOPs &amp; Memory Context
            </label>
            <textarea
              rows={2}
              value={knowledgeNotes}
              onChange={(e) => setKnowledgeNotes(e.target.value)}
              placeholder="Operating preferences, tone, escalation criteria, vendor rules…"
              className={fieldCls}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-[11px] font-mono opacity-65">
            <Cpu className="h-3.5 w-3.5 text-[var(--m-accent)]" />
            Isolated Cloud Computer: {selectedPacer.cloudComputer.instanceId} ({selectedPacer.cloudComputer.region})
          </span>
          <button
            type="button"
            disabled={savingIdentity}
            onClick={() => void handleSaveIdentity()}
            className="rounded-lg m-gradient-bg px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            {savingIdentity ? 'Saving…' : 'Save Job & Memory'}
          </button>
        </div>
      </div>

      {/* Section 2: Autonomy Mode & Escalation Safeguards */}
      <div className={`${cardCls} p-5 space-y-4`}>
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-[var(--m-accent)]" />
          <h3 className="text-xs font-semibold uppercase tracking-wider">
            Autonomy Mode &amp; Human-in-the-Loop Safeguards
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {AUTONOMY_MODES.map((mode) => {
            const active = selectedPacer.autonomyMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => void onUpdatePacer(selectedPacer.id, { autonomyMode: mode.id })}
                className={`rounded-xl border p-3.5 text-left transition ${
                  active
                    ? 'border-[var(--m-accent)] bg-[var(--m-accent)]/10'
                    : isLight
                    ? 'border-slate-200 bg-white hover:bg-slate-50'
                    : 'border-white/10 bg-white/[0.02] hover:bg-white/[0.05]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">{mode.label}</span>
                  {active && <Check className="h-3.5 w-3.5 text-[var(--m-accent)]" />}
                </div>
                <p className={`mt-1 text-[11.5px] leading-relaxed ${isLight ? 'text-slate-600' : 'text-white/60'}`}>
                  {mode.desc}
                </p>
              </button>
            );
          })}
        </div>

        <div
          className={`grid grid-cols-1 gap-3 border-t pt-3.5 sm:grid-cols-3 ${
            isLight ? 'border-slate-100' : 'border-white/10'
          }`}
        >
          <label className="flex items-start gap-2.5 cursor-pointer text-xs">
            <input
              type="checkbox"
              checked={Boolean(selectedPacer.askBeforeIrreversible)}
              onChange={(e) =>
                void onUpdatePacer(selectedPacer.id, { askBeforeIrreversible: e.target.checked })
              }
              className="mt-0.5 h-4 w-4 accent-[var(--m-accent)] rounded"
            />
            <span>
              <strong className="block font-semibold">Ask before hard-to-reverse actions</strong>
              <span className="text-[11px] opacity-65">
                External sends, vendor commitments, record deletions, and purchases always pause for sign-off.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer text-xs">
            <input
              type="checkbox"
              checked={Boolean(selectedPacer.escalateOnAmbiguity)}
              onChange={(e) =>
                void onUpdatePacer(selectedPacer.id, { escalateOnAmbiguity: e.target.checked })
              }
              className="mt-0.5 h-4 w-4 accent-[var(--m-accent)] rounded"
            />
            <span>
              <strong className="block font-semibold">Escalate for context or judgment</strong>
              <span className="text-[11px] opacity-65">
                Raises a Human Judgment Escalation card when information is missing or nuanced.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer text-xs">
            <input
              type="checkbox"
              checked={Boolean(selectedPacer.proactiveMode)}
              onChange={(e) =>
                void onUpdatePacer(selectedPacer.id, { proactiveMode: e.target.checked })
              }
              className="mt-0.5 h-4 w-4 accent-[var(--m-accent)] rounded"
            />
            <span>
              <strong className="block font-semibold">Proactive Action Pacer</strong>
              <span className="text-[11px] opacity-65">
                Proactively surfaces risks, follow-ups, and concrete next steps rather than waiting passively.
              </span>
            </span>
          </label>
        </div>
      </div>

      {/* Section 3: Action Pacer Skills Catalog + Direct Execution */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider">
              <Sparkles className="h-3.5 w-3.5 text-[var(--m-accent)]" />
              Action Pacer Skills ({selectedPacer.skillIds?.length || 0} of {PACER_ACTION_SKILLS.length} enabled for {selectedPacer.name})
            </h3>
            <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-white/55'}`}>
              Enable capabilities for {selectedPacer.name} or launch any skill directly to run inside {selectedPacer.cloudComputer.instanceId}.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {PACER_ACTION_SKILLS.map((skill) => {
            const unlocked = PLAN_RANK[skill.minPlan] <= planRank;
            const enabled = (selectedPacer.skillIds || []).includes(skill.id);
            const launching = activeSkillId === skill.id;
            return (
              <div key={skill.id} className={`${cardCls} p-4 space-y-3`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-xs font-semibold">{skill.name}</h4>
                      <span className="font-mono text-[10px] uppercase opacity-55">
                        · {skill.minPlan}
                      </span>
                      {skill.requiresPaymentHandoff && (
                        <span className="flex items-center gap-1 font-mono text-[10px] text-amber-600 dark:text-amber-300">
                          <ShieldOff className="h-3 w-3" /> Payment Gate
                        </span>
                      )}
                    </div>
                    <p className={`mt-1 text-[11.5px] leading-relaxed ${isLight ? 'text-slate-600' : 'text-white/65'}`}>
                      {skill.summary}
                    </p>
                    <p className={`mt-1.5 text-[10.5px] font-mono ${isLight ? 'text-slate-500' : 'text-white/50'}`}>
                      Deliverable: {skill.outcomeDeliverable}
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    {unlocked ? (
                      <button
                        type="button"
                        onClick={() => void toggleSkill(skill.id)}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                          enabled
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                            : isLight
                            ? 'border-slate-200 text-slate-500 hover:bg-slate-50'
                            : 'border-white/12 text-white/60 hover:bg-white/10'
                        }`}
                      >
                        {enabled ? 'Enabled' : 'Enable'}
                      </button>
                    ) : (
                      <span className="flex items-center gap-1 text-[10.5px] font-mono opacity-55">
                        <Lock className="h-3 w-3" /> {skill.minPlan}+
                      </span>
                    )}
                    {unlocked && enabled && (
                      <button
                        type="button"
                        onClick={() => openSkillLauncher(skill.id)}
                        className="flex items-center gap-1 text-[11px] font-semibold text-[var(--m-accent)] hover:underline"
                      >
                        <Play className="h-3 w-3" /> {launching ? 'Close' : 'Run Skill'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Direct Skill Execution Form */}
                {launching && (
                  <form
                    onSubmit={handleLaunchSkill}
                    className={`rounded-lg border p-3 space-y-2.5 ${
                      isLight ? 'border-slate-200 bg-slate-50/75' : 'border-white/10 bg-black/30'
                    }`}
                  >
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div>
                        <label className="block text-[10px] font-semibold uppercase tracking-wider opacity-60 mb-1">
                          Connected Service
                        </label>
                        <select
                          value={runServiceId}
                          onChange={(e) => setRunServiceId(e.target.value)}
                          className={fieldCls}
                        >
                          {PACER_SERVICE_CONNECTIONS.filter(
                            (svc) => (selectedPacer.connections?.[svc.id] || 'off') !== 'off',
                          ).map((svc) => (
                            <option key={svc.id} value={svc.id}>
                              {svc.name} ({selectedPacer.connections[svc.id]})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold uppercase tracking-wider opacity-60 mb-1">
                          Recipient / Record / Vendor Target
                        </label>
                        <input
                          type="text"
                          value={runTarget}
                          onChange={(e) => setRunTarget(e.target.value)}
                          placeholder="e.g., vendor@example.com or Deal #42"
                          className={fieldCls}
                        />
                      </div>
                    </div>

                    {skill.requiresPaymentHandoff && (
                      <div>
                        <label className="block text-[10px] font-semibold uppercase tracking-wider opacity-60 mb-1">
                          Estimated Amount (Always Routed to Payment Handoff Gate)
                        </label>
                        <input
                          type="text"
                          value={runAmount}
                          onChange={(e) => setRunAmount(e.target.value)}
                          placeholder="$120.00"
                          className={fieldCls}
                        />
                      </div>
                    )}

                    <div>
                      <label className="block text-[10px] font-semibold uppercase tracking-wider opacity-60 mb-1">
                        Outcome Instruction for {selectedPacer.name}
                      </label>
                      <textarea
                        rows={2}
                        required
                        value={runInstruction}
                        onChange={(e) => setRunInstruction(e.target.value)}
                        className={fieldCls}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-mono opacity-65">
                        Mode: {selectedPacer.autonomyMode.replace('_', ' ')}
                      </span>
                      <button
                        type="submit"
                        disabled={runningSkill}
                        className="flex items-center gap-1.5 rounded-lg m-gradient-bg px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                      >
                        {runningSkill ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Play className="h-3 w-3" />
                        )}
                        <span>Execute on {selectedPacer.cloudComputer.instanceId}</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Section 4: Permissioned Service Connections */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider">
              <Link2 className="h-3.5 w-3.5 text-[var(--m-accent)]" />
              Permissioned Connected Services for {selectedPacer.name}
            </h3>
            <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-white/55'}`}>
              Every connection is permissioned per Pacer. Switch plan tier above to inspect Starter, Pro, and Enterprise custom system availability.
            </p>
          </div>
          <span className="flex items-center gap-1 text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
            <ShieldCheck className="h-3.5 w-3.5" /> Scoped Least-Privilege Access
          </span>
        </div>

        {serviceGroups.map((group) => {
          const items = PACER_SERVICE_CONNECTIONS.filter((s) => s.group === group.id);
          return (
            <div key={group.id} className={`${cardCls} p-4 space-y-3`}>
              <div>
                <h4 className="text-xs font-semibold">{group.title}</h4>
                <p className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-white/55'}`}>
                  {group.subtitle}
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {items.map((svc) => {
                  const unlocked = PLAN_RANK[svc.minPlan] <= planRank;
                  const currentPerm: PacerConnectionPermission = unlocked
                    ? selectedPacer.connections?.[svc.id] || 'off'
                    : 'off';
                  return (
                    <div
                      key={svc.id}
                      className={`flex items-start justify-between gap-3 rounded-lg border p-3 ${
                        isLight ? 'border-slate-200/80 bg-slate-50/60' : 'border-white/10 bg-black/25'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold">{svc.name}</span>
                          <span className="font-mono text-[10px] uppercase opacity-55">
                            · {svc.minPlan}
                          </span>
                          {svc.requiresHumanPaymentGate && (
                            <span className="flex items-center gap-0.5 text-[10px] font-mono text-amber-600 dark:text-amber-300">
                              <AlertTriangle className="h-2.5 w-2.5" /> Human Gate Only
                            </span>
                          )}
                        </div>
                        <p className={`mt-0.5 text-[11px] leading-snug ${isLight ? 'text-slate-600' : 'text-white/60'}`}>
                          {svc.description}
                        </p>
                      </div>

                      <div className="shrink-0">
                        {unlocked ? (
                          <select
                            value={currentPerm}
                            onChange={(e) =>
                              void setConnectionPermission(
                                svc.id,
                                e.target.value as PacerConnectionPermission,
                              )
                            }
                            aria-label={`Permission for ${svc.name}`}
                            className={`rounded-md border px-2 py-1 text-[11px] font-mono ${
                              currentPerm === 'off'
                                ? isLight
                                  ? 'border-slate-200 bg-white text-slate-400'
                                  : 'border-white/10 bg-zinc-900 text-white/40'
                                : isLight
                                ? 'border-emerald-300 bg-white text-slate-900 font-semibold'
                                : 'border-emerald-500/35 bg-zinc-900 text-emerald-300 font-semibold'
                            }`}
                          >
                            {PERMISSION_OPTIONS.filter(
                              (opt) => !(svc.requiresHumanPaymentGate && opt.id === 'authorized'),
                            ).map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-md border border-dashed border-slate-400/40 px-2 py-1 font-mono text-[10.5px] opacity-60">
                            <Lock className="h-3 w-3" /> {svc.minPlan} plan
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
