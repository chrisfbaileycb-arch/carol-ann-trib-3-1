import React, { useState } from 'react';
import {
  Webhook, Plus, Copy, Check, Trash2, Play, Power, AlertCircle
} from 'lucide-react';
import {
  WORKFLOW_TRIGGER_RECIPES,
  type TriggerRecipe,
  type WebhookAttempt,
  type WebhookTrigger,
  type WorkflowRoutine,
} from '@/data/workflowTypes';

interface WorkflowWebhooksPanelProps {
  isLight: boolean;
  routines: WorkflowRoutine[];
  webhooks: WebhookTrigger[];
  attempts: WebhookAttempt[];
  onCreateWebhook: (payload: {
    name: string;
    recipeId?: string;
    source?: string;
    routineId: string;
    eventTypes: string[];
    payloadFilter?: Record<string, string>;
    maxPendingRuns?: number;
  }) => Promise<WebhookTrigger>;
  onToggleWebhook: (id: string, enabled: boolean) => Promise<void>;
  onDeleteWebhook: (id: string) => Promise<void>;
  onSimulateWebhook: (
    id: string,
    payload: { eventType: string; deliveryId?: string; payload: unknown },
  ) => Promise<{ attempt: WebhookAttempt; run?: unknown }>;
  onJumpToRuns: () => void;
}

export const WorkflowWebhooksPanel: React.FC<WorkflowWebhooksPanelProps> = ({
  isLight,
  routines,
  webhooks,
  attempts,
  onCreateWebhook,
  onToggleWebhook,
  onDeleteWebhook,
  onSimulateWebhook,
  onJumpToRuns,
}) => {
  const [selectedRoutineId, setSelectedRoutineId] = useState(routines[0]?.id || '');
  const [freshSecretMap, setFreshSecretMap] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Simulator state
  const [simWebhookId, setSimWebhookId] = useState<string | null>(null);
  const [simEventType, setSimEventType] = useState('pull_request.opened');
  const [simDeliveryId, setSimDeliveryId] = useState('');
  const [simPayloadText, setSimPayloadText] = useState('');
  const [simBusy, setSimBusy] = useState(false);
  const [simFeedback, setSimFeedback] = useState<string | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopiedId(key);
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  const handleInstallRecipe = async (recipe: TriggerRecipe) => {
    const targetRoutineId = selectedRoutineId || routines[0]?.id;
    if (!targetRoutineId) return;
    const created = await onCreateWebhook({
      name: `${recipe.source}: ${recipe.title}`,
      recipeId: recipe.id,
      source: recipe.source,
      routineId: targetRoutineId,
      eventTypes: recipe.eventTypes,
      payloadFilter: recipe.defaultPayloadFilter,
      maxPendingRuns: 5,
    });
    if (created.secretToken) {
      setFreshSecretMap((prev) => ({ ...prev, [created.id]: created.secretToken! }));
    }
  };

  const openSimulator = (wh: WebhookTrigger) => {
    const recipe = WORKFLOW_TRIGGER_RECIPES.find((r) => r.id === wh.recipeId) || WORKFLOW_TRIGGER_RECIPES[0];
    setSimWebhookId(wh.id);
    setSimEventType(wh.eventTypes[0] || recipe.sampleEventType);
    setSimDeliveryId(`dlv_${Date.now().toString(36)}`);
    setSimPayloadText(JSON.stringify(recipe.samplePayload, null, 2));
    setSimFeedback(null);
  };

  const runSimulation = async () => {
    if (!simWebhookId) return;
    setSimBusy(true);
    setSimFeedback(null);
    try {
      const parsed = JSON.parse(simPayloadText || '{}');
      const res = await onSimulateWebhook(simWebhookId, {
        eventType: simEventType.trim() || 'custom.event',
        deliveryId: simDeliveryId.trim() || undefined,
        payload: parsed,
      });
      setSimFeedback(`${res.attempt.status.toUpperCase()}: ${res.attempt.reason}`);
      if (res.attempt.status === 'accepted') {
        onJumpToRuns();
      }
    } catch (err) {
      setSimFeedback(err instanceof Error ? err.message : 'Invalid JSON payload');
    } finally {
      setSimBusy(false);
    }
  };

  const cardCls = isLight
    ? 'rounded-xl border border-slate-200/80 bg-white/90 text-slate-900'
    : 'rounded-xl border border-white/10 bg-zinc-900/70 text-white';

  return (
    <div className="space-y-6">
      {/* Trigger Recipes Catalog */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider">Event Trigger Recipes</h3>
            <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-white/55'}`}>
              Wire external webhooks to any routine with event matching, dot-path filters, and replay protection.
            </p>
          </div>
          {routines.length > 0 && (
            <div className="flex items-center gap-2">
              <span className={`text-[11px] font-medium ${isLight ? 'text-slate-500' : 'text-white/55'}`}>
                Target routine:
              </span>
              <select
                value={selectedRoutineId || routines[0]?.id || ''}
                onChange={(e) => setSelectedRoutineId(e.target.value)}
                className={`rounded-lg border px-2.5 py-1.5 text-xs ${
                  isLight
                    ? 'border-slate-200 bg-white text-slate-800'
                    : 'border-white/15 bg-zinc-900 text-white'
                }`}
              >
                {routines.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {WORKFLOW_TRIGGER_RECIPES.map((recipe) => (
            <div key={recipe.id} className={`${cardCls} p-4 flex flex-col justify-between gap-3`}>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-mono uppercase tracking-wider text-[var(--m-accent)] font-semibold">
                    {recipe.source}
                  </span>
                  <span className={`text-[10px] font-mono ${isLight ? 'text-slate-400' : 'text-white/40'}`}>
                    {recipe.eventTypes[0]}
                  </span>
                </div>
                <p className="mt-1 text-xs font-semibold">{recipe.title}</p>
                <p className={`mt-1 text-[11.5px] leading-relaxed ${isLight ? 'text-slate-600' : 'text-white/60'}`}>
                  {recipe.description}
                </p>
              </div>
              <button
                type="button"
                disabled={routines.length === 0}
                onClick={() => void handleInstallRecipe(recipe)}
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  isLight
                    ? 'border-slate-200 bg-slate-50 text-slate-800 hover:border-[var(--m-accent)] hover:bg-white'
                    : 'border-white/12 bg-white/[0.04] text-white/85 hover:border-white/30 hover:bg-white/10'
                }`}
              >
                <Plus className="h-3.5 w-3.5" /> Add Webhook Trigger
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Active Webhooks */}
      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider">
          Configured Webhook Endpoints ({webhooks.length})
        </h3>

        {webhooks.length === 0 ? (
          <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-white/50'}`}>
            No webhooks configured yet. Pick any recipe above to generate a signed endpoint.
          </p>
        ) : (
          <div className="space-y-3">
            {webhooks.map((wh) => {
              const endpointUrl = `${origin}/api/workflows/webhooks/${wh.id}/trigger`;
              const freshSecret = freshSecretMap[wh.id];
              const isSimOpen = simWebhookId === wh.id;

              return (
                <div key={wh.id} className={`${cardCls} p-4 space-y-3`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <Webhook className="h-4 w-4 text-[var(--m-accent)]" />
                        <span className="text-xs font-semibold">{wh.name}</span>
                        <span
                          className={`text-[10.5px] font-mono ${
                            wh.enabled ? 'text-emerald-500' : 'text-slate-400'
                          }`}
                        >
                          · {wh.enabled ? 'Listening' : 'Paused'}
                        </span>
                      </div>
                      <p className={`mt-1 text-[11px] ${isLight ? 'text-slate-500' : 'text-white/55'}`}>
                        Triggers <strong className="font-semibold">{wh.routineName}</strong> on{' '}
                        <span className="font-mono">{wh.eventTypes.join(', ')}</span> · {wh.deliveryCount}{' '}
                        deliveries · Max pending: {wh.maxPendingRuns}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => (isSimOpen ? setSimWebhookId(null) : openSimulator(wh))}
                        className="flex items-center gap-1 rounded-lg m-gradient-bg px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-95"
                      >
                        <Play className="h-3 w-3" /> Test Delivery
                      </button>
                      <button
                        type="button"
                        onClick={() => void onToggleWebhook(wh.id, !wh.enabled)}
                        className={`rounded-lg border p-1.5 transition ${
                          isLight
                            ? 'border-slate-200 text-slate-600 hover:bg-slate-100'
                            : 'border-white/12 text-white/70 hover:bg-white/10'
                        }`}
                        title={wh.enabled ? 'Pause webhook' : 'Resume webhook'}
                      >
                        <Power className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteWebhook(wh.id)}
                        className="rounded-lg border border-rose-500/30 p-1.5 text-rose-500 hover:bg-rose-500/10"
                        title="Delete webhook"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Endpoint & Secret */}
                  <div
                    className={`grid grid-cols-1 gap-2 rounded-lg border p-2.5 text-[11px] font-mono sm:grid-cols-2 ${
                      isLight ? 'border-slate-100 bg-slate-50 text-slate-700' : 'border-white/8 bg-black/30 text-white/75'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <span className="truncate">POST {endpointUrl}</span>
                      <button
                        type="button"
                        onClick={() => copyText(`url_${wh.id}`, endpointUrl)}
                        className="shrink-0 opacity-70 hover:opacity-100"
                        title="Copy endpoint URL"
                      >
                        {copiedId === `url_${wh.id}` ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <span className="truncate">
                        X-Webhook-Secret: {freshSecret || wh.secretMasked}
                      </span>
                      {freshSecret && (
                        <button
                          type="button"
                          onClick={() => copyText(`sec_${wh.id}`, freshSecret)}
                          className="shrink-0 opacity-70 hover:opacity-100"
                          title="Copy secret token"
                        >
                          {copiedId === `sec_${wh.id}` ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                        </button>
                      )}
                    </div>
                  </div>

                  {Object.keys(wh.payloadFilter || {}).length > 0 && (
                    <div className={`text-[11px] font-mono ${isLight ? 'text-slate-600' : 'text-white/60'}`}>
                      Payload filter:{' '}
                      {Object.entries(wh.payloadFilter)
                        .map(([k, v]) => `${k} == "${v}"`)
                        .join(' AND ')}
                    </div>
                  )}

                  {/* Inline Live Payload Simulator */}
                  {isSimOpen && (
                    <div
                      className={`rounded-lg border p-3.5 space-y-3 ${
                        isLight ? 'border-rose-200 bg-rose-50/40' : 'border-[var(--m-accent)]/35 bg-white/[0.03]'
                      }`}
                    >
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <div>
                          <label className="block text-[10.5px] font-semibold uppercase tracking-wider opacity-65 mb-1">
                            Event Type
                          </label>
                          <input
                            type="text"
                            value={simEventType}
                            onChange={(e) => setSimEventType(e.target.value)}
                            className={`w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono ${
                              isLight ? 'border-slate-200 bg-white text-slate-900' : 'border-white/15 bg-black/40 text-white'
                            }`}
                          />
                        </div>
                        <div>
                          <label className="block text-[10.5px] font-semibold uppercase tracking-wider opacity-65 mb-1">
                            Delivery ID (test replay dedup by reusing)
                          </label>
                          <input
                            type="text"
                            value={simDeliveryId}
                            onChange={(e) => setSimDeliveryId(e.target.value)}
                            className={`w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono ${
                              isLight ? 'border-slate-200 bg-white text-slate-900' : 'border-white/15 bg-black/40 text-white'
                            }`}
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold uppercase tracking-wider opacity-65 mb-1">
                          JSON Payload
                        </label>
                        <textarea
                          rows={5}
                          value={simPayloadText}
                          onChange={(e) => setSimPayloadText(e.target.value)}
                          className={`w-full rounded-lg border px-2.5 py-2 text-xs font-mono ${
                            isLight ? 'border-slate-200 bg-white text-slate-900' : 'border-white/15 bg-black/40 text-white'
                          }`}
                        />
                      </div>
                      {simFeedback && (
                        <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--m-accent)]">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          <span>{simFeedback}</span>
                        </p>
                      )}
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setSimWebhookId(null)}
                          className="rounded-lg px-3 py-1.5 text-xs opacity-70 hover:opacity-100"
                        >
                          Close
                        </button>
                        <button
                          type="button"
                          disabled={simBusy}
                          onClick={() => void runSimulation()}
                          className="rounded-lg m-gradient-bg px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          {simBusy ? 'Sending…' : 'Send Test Webhook'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Recent Delivery Attempt Log */}
      {attempts.length > 0 && (
        <section className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider">
            Delivery Attempt Audit Log ({attempts.length})
          </h3>
          <div className="space-y-1.5">
            {attempts.slice(0, 15).map((att) => (
              <div
                key={att.id}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2 text-xs ${
                  isLight ? 'border-slate-200/80 bg-white/80' : 'border-white/8 bg-white/[0.02]'
                }`}
              >
                <div className="min-w-0">
                  <span className="font-semibold">{att.webhookName}</span>
                  <span className="mx-2 font-mono text-[11px] opacity-65">{att.eventType}</span>
                  <span
                    className={`font-mono text-[10.5px] uppercase font-semibold ${
                      att.status === 'accepted'
                        ? 'text-emerald-500'
                        : att.status === 'duplicate' || att.status === 'ignored'
                        ? 'text-amber-500'
                        : 'text-rose-500'
                    }`}
                  >
                    {att.status}
                  </span>
                  <p className={`text-[11px] truncate ${isLight ? 'text-slate-500' : 'text-white/55'}`}>
                    {att.reason}
                  </p>
                </div>
                <span className="text-[10.5px] font-mono opacity-55 shrink-0">
                  {new Date(att.receivedAt).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
