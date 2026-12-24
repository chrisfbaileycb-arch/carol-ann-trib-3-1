import React, { useState } from 'react';
import {
  PhoneCall,
  ShieldOff,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Loader2,
  Cpu,
  Utensils,
  Scissors,
  Sparkles,
  Wrench,
  Stethoscope,
  Store,
  Volume2,
} from 'lucide-react';
import type {
  BusinessCallCategory,
  BusinessPhoneCallRecord,
  PacerProfile,
} from '@/data/workflowTypes';
import { resolvePacerPersonaIdentity } from '@/lib/personaIdentity';
import { speakAsPersona, useVoicePlayback } from '@/lib/voiceSpeaker';
import { Emoji3DAvatar } from '@/components/common/Emoji3DAvatar';

interface WorkflowPhoneConciergePanelProps {
  isLight: boolean;
  pacers: PacerProfile[];
  phoneCalls: BusinessPhoneCallRecord[];
  telephonyConfigured: boolean;
  onPlaceCall: (payload: {
    pacerId?: string;
    pacerName?: string;
    businessName: string;
    phoneNumber: string;
    category: BusinessCallCategory;
    objective: string;
    preferredWindow?: string;
    requiresPaymentHandoff?: boolean;
    paymentHandoffAmount?: string;
  }) => Promise<void>;
  onResolveApproval: (
    requestId: string,
    decision: 'allow' | 'deny',
    answer?: string,
  ) => Promise<void>;
}

const CALL_CATEGORIES: Array<{
  id: BusinessCallCategory;
  label: string;
  icon: React.ElementType;
  sampleBusiness: string;
  sampleObjective: string;
  sampleWindow: string;
}> = [
  {
    id: 'restaurant_reservation',
    label: 'Restaurant Reservation',
    icon: Utensils,
    sampleBusiness: 'Osteria Verbena',
    sampleObjective: 'Check dinner table availability for 2 guests (patio preferred) and confirm whether a card hold is needed.',
    sampleWindow: 'Tonight, 7:00 PM – 8:00 PM',
  },
  {
    id: 'hair_salon',
    label: 'Hair Salon',
    icon: Scissors,
    sampleBusiness: 'Atelier Lumière Salon',
    sampleObjective: 'Check stylist availability for a haircut & blowout and ask if a booking deposit is required.',
    sampleWindow: 'Tomorrow afternoon, 1:00 PM – 4:30 PM',
  },
  {
    id: 'spa_wellness',
    label: 'Spa & Wellness',
    icon: Sparkles,
    sampleBusiness: 'Cedar Bathhouse & Spa',
    sampleObjective: 'Ask for 60-minute deep tissue massage openings this weekend.',
    sampleWindow: 'Saturday morning',
  },
  {
    id: 'home_auto_service',
    label: 'Home / Auto Service',
    icon: Wrench,
    sampleBusiness: 'Harborview Auto Works',
    sampleObjective: 'Check earliest drop-off slot for brake inspection and tire rotation.',
    sampleWindow: 'This week, mornings',
  },
  {
    id: 'medical_dental',
    label: 'Medical / Dental',
    icon: Stethoscope,
    sampleBusiness: 'Pacific Grove Dental',
    sampleObjective: 'Check next routine hygiene cleaning opening.',
    sampleWindow: 'Next Tuesday or Thursday',
  },
  {
    id: 'local_shop',
    label: 'Local Shop / Order',
    icon: Store,
    sampleBusiness: 'Bramble & Oak Florist',
    sampleObjective: 'Ask if seasonal native wildflowers are in stock for pickup and get the total quote (trigger payment handoff before any charge).',
    sampleWindow: 'Today before 5:00 PM',
  },
];

export const WorkflowPhoneConciergePanel: React.FC<WorkflowPhoneConciergePanelProps> = ({
  isLight,
  pacers,
  phoneCalls,
  telephonyConfigured,
  onPlaceCall,
  onResolveApproval,
}) => {
  const defaultPacer = pacers.find((p) => p.archetypeId === 'keeper') || pacers[0];

  const [pacerId, setPacerId] = useState(defaultPacer?.id || '');
  const [customCallerName, setCustomCallerName] = useState('');
  const [category, setCategory] = useState<BusinessCallCategory>('restaurant_reservation');
  const [businessName, setBusinessName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [preferredWindow, setPreferredWindow] = useState('');
  const [objective, setObjective] = useState('');
  const [requiresPaymentHandoff, setRequiresPaymentHandoff] = useState(true);
  const [paymentHandoffAmount, setPaymentHandoffAmount] = useState('');
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [handoffNotes, setHandoffNotes] = useState<Record<string, string>>({});
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  const selectedPacer = pacers.find((p) => p.id === pacerId) || defaultPacer;
  const playback = useVoicePlayback();

  const applyPreset = (catId: BusinessCallCategory) => {
    setCategory(catId);
    const preset = CALL_CATEGORIES.find((c) => c.id === catId);
    if (!preset) return;
    if (!businessName.trim()) setBusinessName(preset.sampleBusiness);
    if (!preferredWindow.trim()) setPreferredWindow(preset.sampleWindow);
    if (!objective.trim()) setObjective(preset.sampleObjective);
    if (!phoneNumber.trim()) setPhoneNumber('+14155550199');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!businessName.trim() || !phoneNumber.trim() || !objective.trim()) {
      setError('Enter the business name, phone number, and what your Pacer should ask.');
      return;
    }
    setPlacing(true);
    try {
      await onPlaceCall({
        pacerId: selectedPacer?.id,
        pacerName: customCallerName.trim() || selectedPacer?.name,
        businessName: businessName.trim(),
        phoneNumber: phoneNumber.trim(),
        category,
        objective: objective.trim(),
        preferredWindow: preferredWindow.trim() || undefined,
        requiresPaymentHandoff,
        paymentHandoffAmount: paymentHandoffAmount.trim() || undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start call.');
    } finally {
      setPlacing(false);
    }
  };

  const handleResolveHandoff = async (requestId: string, decision: 'allow' | 'deny') => {
    setResolvingId(requestId);
    try {
      await onResolveApproval(requestId, decision, handoffNotes[requestId]);
    } finally {
      setResolvingId(null);
    }
  };

  const cardCls = isLight
    ? 'rounded-xl border border-slate-200/85 bg-white/95 text-slate-900 shadow-xs'
    : 'rounded-xl border border-white/10 bg-zinc-900/75 text-white';

  const fieldCls = isLight
    ? 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[var(--m-accent)] focus:outline-none'
    : 'w-full rounded-lg border border-white/12 bg-zinc-950/80 px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-[var(--m-accent-soft)] focus:outline-none';

  return (
    <div className="space-y-6">
      {/* Hard Payment Exclusion & Telephony Mode Strip */}
      <div
        className={`rounded-xl border p-4 flex flex-wrap items-start justify-between gap-3 ${
          isLight
            ? 'border-amber-300/90 bg-amber-50/75 text-slate-900'
            : 'border-amber-400/35 bg-amber-500/10 text-white'
        }`}
      >
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <ShieldOff className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="text-xs font-semibold">
              Strict Zero-Payment Policy — Mandatory Payment Handoff Gate
            </p>
            <p className={`text-[11.5px] leading-relaxed ${isLight ? 'text-slate-700' : 'text-white/75'}`}>
              Pacers call local businesses to check real-time availability (restaurants, hair salons, spas, services, shops) and NEVER have access to cards, wallets, or payments. If a business asks for a card hold, deposit, or phone-order payment, the Pacer pauses immediately for your direct approval handoff.
            </p>
          </div>
        </div>
        <div className="shrink-0 text-right font-mono text-[11px]">
          <span
            className={`font-semibold ${
              telephonyConfigured ? 'text-emerald-500' : 'text-amber-600 dark:text-amber-300'
            }`}
          >
            {telephonyConfigured ? '● Live Twilio Voice Ready' : '○ Rehearsal Preview Mode'}
          </span>
          {!telephonyConfigured && (
            <p className={`mt-0.5 text-[10px] ${isLight ? 'text-slate-500' : 'text-white/50'}`}>
              Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER for live calls
            </p>
          )}
        </div>
      </div>

      {/* Outbound Business Call Composer */}
      <form onSubmit={handleSubmit} className={`${cardCls} p-5 space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider">
              Dispatch a Pacer to Call a Local Business
            </h2>
            <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-white/55'}`}>
              Pick a category preset or enter any local business number. Calls execute from your selected Pacer&apos;s isolated Cloud Computer.
            </p>
          </div>
          {selectedPacer && (() => {
            const iden = resolvePacerPersonaIdentity({
              id: selectedPacer.id,
              agentId: selectedPacer.archetypeId,
              name: selectedPacer.name,
              emoji3dId: selectedPacer.emoji3dId,
              voiceName: selectedPacer.voiceName,
            });
            const spkId = `phone-pacer:${selectedPacer.id}`;
            const isSpk = playback.speakerId === spkId && playback.status !== 'idle';
            const speakNow = () =>
              void speakAsPersona({
                speakerId: spkId,
                text: `Hello, this is ${customCallerName.trim() || selectedPacer.name} calling on your behalf. ${iden.voice.previewLine}`,
                voiceName: iden.voice.name,
                voiceStyle: selectedPacer.voiceStyle || iden.voice.stylePrompt,
                toggle: true,
              });
            return (
              <div className="flex items-center gap-2">
                <Emoji3DAvatar
                  preset={iden.emoji3d}
                  size={34}
                  speaking={isSpk}
                  onClick={speakNow}
                  title={`Hear ${selectedPacer.name}'s caller voice (${iden.voice.name})`}
                />
                <button
                  type="button"
                  onClick={speakNow}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-mono ${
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
                <span className="flex items-center gap-1 text-[11px] font-mono opacity-70">
                  <Cpu className="h-3.5 w-3.5 text-[var(--m-accent)]" />
                  {selectedPacer.cloudComputer.instanceId}
                </span>
              </div>
            );
          })()}
        </div>

        {/* Category Quick Presets */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {CALL_CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => applyPreset(cat.id)}
                className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-left text-[11.5px] font-medium transition ${
                  active
                    ? 'border-[var(--m-accent)] bg-[var(--m-accent)]/12 text-[var(--m-accent)] font-semibold'
                    : isLight
                    ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    : 'border-white/10 bg-white/[0.03] text-white/75 hover:bg-white/10'
                }`}
              >
                <cat.icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{cat.label}</span>
              </button>
            );
          })}
        </div>

        {error && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider opacity-60 mb-1">
              Assign Pacer
            </label>
            <select
              value={pacerId}
              onChange={(e) => setPacerId(e.target.value)}
              className={fieldCls}
            >
              {pacers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.cloudComputer.instanceId})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider opacity-60 mb-1">
              Custom Pacer Name (Optional)
            </label>
            <input
              type="text"
              value={customCallerName}
              onChange={(e) => setCustomCallerName(e.target.value)}
              placeholder={selectedPacer?.name || 'e.g., Elena'}
              className={fieldCls}
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider opacity-60 mb-1">
              Local Business Name
            </label>
            <input
              type="text"
              required
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="e.g., Osteria Verbena or Salon Atelier"
              className={fieldCls}
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider opacity-60 mb-1">
              Business Phone Number
            </label>
            <input
              type="tel"
              required
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              placeholder="+1 (415) 555-0199"
              className={`${fieldCls} font-mono`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider opacity-60 mb-1">
              What Should Your Pacer Ask or Check?
            </label>
            <textarea
              rows={2}
              required
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              placeholder="e.g., Ask for table availability for 2 tonight between 7:00 and 8:00 PM, or check tomorrow's haircut openings…"
              className={fieldCls}
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider opacity-60 mb-1">
              Preferred Time Window
            </label>
            <input
              type="text"
              value={preferredWindow}
              onChange={(e) => setPreferredWindow(e.target.value)}
              placeholder="e.g., Tonight 7–8 PM"
              className={fieldCls}
            />
          </div>
        </div>

        {/* Payment Handoff Gate Configuration */}
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 ${
            isLight ? 'border-slate-200 bg-slate-50/70' : 'border-white/10 bg-black/25'
          }`}
        >
          <label className="flex items-center gap-2 cursor-pointer text-xs">
            <input
              type="checkbox"
              checked={requiresPaymentHandoff}
              onChange={(e) => setRequiresPaymentHandoff(e.target.checked)}
              className="h-4 w-4 accent-[var(--m-accent)] rounded"
            />
            <span className="font-medium">
              Pause at Payment Handoff Approval Gate if business requires a card hold, deposit, or phone-order payment
            </span>
          </label>
          {requiresPaymentHandoff && (
            <input
              type="text"
              value={paymentHandoffAmount}
              onChange={(e) => setPaymentHandoffAmount(e.target.value)}
              placeholder="Est. deposit (optional, e.g., $25)"
              className={`w-56 rounded-lg border px-2.5 py-1.5 text-xs ${
                isLight
                  ? 'border-slate-200 bg-white text-slate-900'
                  : 'border-white/12 bg-zinc-900 text-white'
              }`}
            />
          )}
        </div>

        <div className="flex items-center justify-end">
          <button
            type="submit"
            disabled={placing}
            className="flex items-center gap-1.5 rounded-lg m-gradient-bg px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:opacity-95 disabled:opacity-50"
          >
            {placing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PhoneCall className="h-3.5 w-3.5" />}
            <span>
              {placing
                ? 'Drafting script & initiating…'
                : telephonyConfigured
                ? 'Place Live Business Call'
                : 'Start Call Rehearsal Preview'}
            </span>
          </button>
        </div>
      </form>

      {/* Call Log & Active Payment Handoffs */}
      <div className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider">
          Recent Outbound Business Calls ({phoneCalls.length})
        </h3>

        {phoneCalls.length === 0 ? (
          <div
            className={`rounded-xl border border-dashed p-10 text-center ${
              isLight ? 'border-slate-300 bg-white/50 text-slate-500' : 'border-white/15 bg-white/[0.02] text-white/50'
            }`}
          >
            <p className="text-sm font-medium">No local business calls placed yet.</p>
            <p className="mt-1 text-xs opacity-80">
              Select a category above (such as Restaurant Reservation or Hair Salon) and dispatch a Pacer to check availability.
            </p>
          </div>
        ) : (
          phoneCalls.map((call) => {
            const awaitingHandoff = call.status === 'awaiting_payment_handoff';
            const statusTone =
              call.status === 'completed'
                ? 'text-emerald-500'
                : awaitingHandoff
                ? 'text-amber-500'
                : call.status === 'failed' || call.status === 'handoff_declined'
                ? 'text-rose-500'
                : 'text-sky-500';

            return (
              <div key={call.callId} className={`${cardCls} p-5 space-y-3.5`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-semibold">{call.businessName}</h4>
                      <span className="font-mono text-xs opacity-70">{call.phoneNumber}</span>
                      <span className={`font-mono text-[11px] uppercase font-semibold ${statusTone}`}>
                        · {call.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className={`mt-0.5 text-[11px] font-mono ${isLight ? 'text-slate-500' : 'text-white/55'}`}>
                      Pacer: {call.pacerName} · VM: {call.cloudComputerInstanceId} ·{' '}
                      {call.mode === 'live_twilio'
                        ? `Live Twilio (${call.twilioCallSid || 'dispatched'})`
                        : 'Rehearsal Preview'}{' '}
                      · Payment Access: Blocked
                    </p>
                  </div>
                  <span className="text-[11px] font-mono opacity-55">
                    {new Date(call.createdAt).toLocaleTimeString()}
                  </span>
                </div>

                {/* Inline Mandatory Payment Handoff Gate */}
                {awaitingHandoff && call.paymentApprovalRequestId && (
                  <div
                    className={`rounded-lg border p-3.5 space-y-2.5 ${
                      isLight
                        ? 'border-amber-300 bg-amber-50 text-slate-900'
                        : 'border-amber-400/40 bg-amber-500/15 text-white'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <ShieldAlert className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                      <div className="text-xs space-y-0.5">
                        <p className="font-semibold">
                          Payment Handoff Approval Gate — {call.paymentHandoffAmount || 'Card hold / deposit requested'}
                        </p>
                        <p className="opacity-80">
                          {call.paymentHandoffReason ||
                            `${call.businessName} requires payment or a card hold. Pacer "${call.pacerName}" has zero access to payment credentials. Accept handoff to pay ${call.businessName} (${call.phoneNumber}) directly, or decline.`}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <input
                        type="text"
                        value={handoffNotes[call.paymentApprovalRequestId] || ''}
                        onChange={(e) =>
                          setHandoffNotes((prev) => ({
                            ...prev,
                            [call.paymentApprovalRequestId!]: e.target.value,
                          }))
                        }
                        placeholder="Optional handoff note (never enter card digits here)…"
                        className={`flex-1 rounded-lg border px-3 py-1.5 text-xs ${
                          isLight
                            ? 'border-amber-300 bg-white text-slate-900'
                            : 'border-white/15 bg-black/40 text-white'
                        }`}
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={resolvingId === call.paymentApprovalRequestId}
                          onClick={() =>
                            void handleResolveHandoff(call.paymentApprovalRequestId!, 'allow')
                          }
                          className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Accept Payment Handoff
                        </button>
                        <button
                          type="button"
                          disabled={resolvingId === call.paymentApprovalRequestId}
                          onClick={() =>
                            void handleResolveHandoff(call.paymentApprovalRequestId!, 'deny')
                          }
                          className="flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-300 hover:bg-rose-500/25 disabled:opacity-50"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Decline
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {call.outcomeSummary && (
                  <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-700' : 'text-white/80'}`}>
                    {call.outcomeSummary}
                  </p>
                )}

                {/* Call Transcript */}
                <div
                  className={`rounded-lg border p-3 space-y-2 text-xs ${
                    isLight ? 'border-slate-200/80 bg-slate-50/70' : 'border-white/10 bg-black/30'
                  }`}
                >
                  {call.transcript.map((entry, idx) => (
                    <div key={`${entry.timestamp}-${idx}`} className="leading-relaxed">
                      <span
                        className={`font-mono text-[10.5px] uppercase font-semibold mr-2 ${
                          entry.speaker === 'pacer'
                            ? 'text-[var(--m-accent)]'
                            : entry.speaker === 'business'
                            ? 'text-emerald-500'
                            : 'opacity-55'
                        }`}
                      >
                        {entry.speaker === 'pacer' ? call.pacerName : entry.speaker}:
                      </span>
                      <span className={isLight ? 'text-slate-700' : 'text-white/80'}>
                        {entry.text}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
