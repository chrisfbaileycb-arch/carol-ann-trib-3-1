import { apiFetch } from './apiClient';
import type {
  BusinessCallCategory,
  BusinessPhoneCallRecord,
  CloudComputerRegion,
  PacerAutonomyMode,
  PacerChatMessage,
  PacerConnectionPermission,
  PacerPlanTier,
  PacerProfile,
  SavedStepRecipe,
  WaitWatcher,
  WebhookAttempt,
  WebhookTrigger,
  WorkflowApprovalRequest,
  WorkflowRoutine,
  WorkflowRun,
  WorkflowSSEEvent,
  WorkflowWorkspaceState,
} from '@/data/workflowTypes';

const WORKSPACE_STORAGE_KEY = 'carol_workflows_workspace_id';

export function getLocalWorkspaceId(): string {
  try {
    let id = localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!id) {
      id = `ws_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem(WORKSPACE_STORAGE_KEY, id);
    }
    return id;
  } catch {
    return 'default';
  }
}

async function workflowRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers || {});
  headers.set('x-carol-workspace', getLocalWorkspaceId());
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const resp = await apiFetch(path, { ...init, headers, requireAuth: false });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data.error || `Request failed (${resp.status})`);
  }
  return data as T;
}

export async function fetchWorkflowState(): Promise<WorkflowWorkspaceState> {
  const res = await workflowRequest<{ ok: boolean; state: WorkflowWorkspaceState }>('/api/workflows/state');
  return res.state;
}

export async function previewCronSchedule(
  expression: string,
  timezone: string,
): Promise<{ valid: boolean; nextRuns?: string[]; error?: string }> {
  try {
    const res = await workflowRequest<{ ok: boolean; valid: boolean; nextRuns: string[] }>(
      '/api/workflows/cron/preview',
      {
        method: 'POST',
        body: JSON.stringify({ expression, timezone }),
      },
    );
    return { valid: true, nextRuns: res.nextRuns };
  } catch (err) {
    return { valid: false, error: err instanceof Error ? err.message : 'Invalid cron expression' };
  }
}

export async function createWorkflowRoutine(payload: Partial<WorkflowRoutine>): Promise<WorkflowRoutine> {
  const res = await workflowRequest<{ ok: boolean; routine: WorkflowRoutine }>('/api/workflows/routines', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.routine;
}

export async function updateWorkflowRoutine(
  id: string,
  patch: Partial<WorkflowRoutine>,
): Promise<WorkflowRoutine> {
  const res = await workflowRequest<{ ok: boolean; routine: WorkflowRoutine }>(
    `/api/workflows/routines/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    },
  );
  return res.routine;
}

export async function deleteWorkflowRoutine(id: string): Promise<void> {
  await workflowRequest(`/api/workflows/routines/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function duplicateWorkflowRoutine(id: string): Promise<WorkflowRoutine> {
  const res = await workflowRequest<{ ok: boolean; routine: WorkflowRoutine }>(
    `/api/workflows/routines/${encodeURIComponent(id)}/duplicate`,
    { method: 'POST' },
  );
  return res.routine;
}

export async function runWorkflowRoutineNow(id: string, skipPreCheck = false): Promise<WorkflowRun> {
  const res = await workflowRequest<{ ok: boolean; run: WorkflowRun }>(
    `/api/workflows/routines/${encodeURIComponent(id)}/run`,
    {
      method: 'POST',
      body: JSON.stringify({ skipPreCheck }),
    },
  );
  return res.run;
}

export async function cancelWorkflowRun(runId: string): Promise<WorkflowRun> {
  const res = await workflowRequest<{ ok: boolean; run: WorkflowRun }>(
    `/api/workflows/runs/${encodeURIComponent(runId)}/cancel`,
    { method: 'POST' },
  );
  return res.run;
}

export async function resolveWorkflowApproval(
  requestId: string,
  decision: 'allow' | 'deny',
  answer?: string,
): Promise<{ approval: WorkflowApprovalRequest; run?: WorkflowRun; call?: BusinessPhoneCallRecord }> {
  return workflowRequest(`/api/workflows/approvals/${encodeURIComponent(requestId)}/resolve`, {
    method: 'POST',
    body: JSON.stringify({ decision, answer }),
  });
}

export async function createWorkflowWebhook(payload: {
  name: string;
  recipeId?: string;
  source?: string;
  routineId: string;
  eventTypes: string[];
  payloadFilter?: Record<string, string>;
  maxPendingRuns?: number;
}): Promise<WebhookTrigger> {
  const res = await workflowRequest<{ ok: boolean; webhook: WebhookTrigger }>('/api/workflows/webhooks', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.webhook;
}

export async function updateWorkflowWebhook(
  id: string,
  patch: Partial<WebhookTrigger>,
): Promise<WebhookTrigger> {
  const res = await workflowRequest<{ ok: boolean; webhook: WebhookTrigger }>(
    `/api/workflows/webhooks/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    },
  );
  return res.webhook;
}

export async function deleteWorkflowWebhook(id: string): Promise<void> {
  await workflowRequest(`/api/workflows/webhooks/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function simulateWorkflowWebhook(
  id: string,
  payload: { eventType: string; deliveryId?: string; payload: unknown },
): Promise<{ ok: boolean; attempt: WebhookAttempt; run?: WorkflowRun }> {
  const headers = new Headers({
    'Content-Type': 'application/json',
    'x-carol-workspace': getLocalWorkspaceId(),
  });
  const resp = await apiFetch(`/api/workflows/webhooks/${encodeURIComponent(id)}/simulate`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    requireAuth: false,
  });
  const data = await resp.json().catch(() => ({}));
  if (!data.attempt && !resp.ok) {
    throw new Error(data.error || `Simulation failed (${resp.status})`);
  }
  return data;
}

export async function createWorkflowWait(payload: {
  label: string;
  kind: WaitWatcher['kind'];
  url?: string;
  text?: string;
  targetRoutineId?: string;
  deadlineAt?: string;
  thenRoutineId?: string;
  thenPrompt?: string;
  expiresInHours?: number;
}): Promise<WaitWatcher> {
  const res = await workflowRequest<{ ok: boolean; wait: WaitWatcher }>('/api/workflows/waits', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.wait;
}

export async function checkWorkflowWaitNow(id: string): Promise<WaitWatcher> {
  const res = await workflowRequest<{ ok: boolean; wait: WaitWatcher }>(
    `/api/workflows/waits/${encodeURIComponent(id)}/check`,
    { method: 'POST' },
  );
  return res.wait;
}

export async function deleteWorkflowWait(id: string): Promise<void> {
  await workflowRequest(`/api/workflows/waits/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function createWorkflowSavedStep(payload: {
  routineId: string;
  phrase: string;
  name?: string;
}): Promise<SavedStepRecipe> {
  const res = await workflowRequest<{ ok: boolean; savedStep: SavedStepRecipe }>(
    '/api/workflows/saved-steps',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
  return res.savedStep;
}

export async function replayWorkflowSavedStep(id: string): Promise<WorkflowRun> {
  const res = await workflowRequest<{ ok: boolean; run: WorkflowRun }>(
    `/api/workflows/saved-steps/${encodeURIComponent(id)}/replay`,
    { method: 'POST' },
  );
  return res.run;
}

export async function deleteWorkflowSavedStep(id: string): Promise<void> {
  await workflowRequest(`/api/workflows/saved-steps/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function markWorkflowBriefRead(id: string): Promise<void> {
  await workflowRequest(`/api/workflows/briefs/${encodeURIComponent(id)}/read`, { method: 'POST' });
}

export async function importPlaybookMarkdown(markdown: string): Promise<WorkflowRoutine> {
  const res = await workflowRequest<{ ok: boolean; routine: WorkflowRoutine }>(
    '/api/workflows/playbooks/import',
    {
      method: 'POST',
      body: JSON.stringify({ markdown }),
    },
  );
  return res.routine;
}

export async function createWorkflowPacer(payload: {
  name: string;
  archetypeId?: string;
  role?: string;
  ownedJob?: string;
  knowledgeNotes?: string;
  personaInstructions?: string;
  autonomyMode?: PacerAutonomyMode;
  askBeforeIrreversible?: boolean;
  escalateOnAmbiguity?: boolean;
  proactiveMode?: boolean;
  planTier?: PacerPlanTier;
  skillIds?: string[];
  connections?: Record<string, PacerConnectionPermission>;
  voiceName?: string;
  voiceStyle?: string;
  emoji3dId?: string;
  region?: CloudComputerRegion;
}): Promise<PacerProfile> {
  const res = await workflowRequest<{ ok: boolean; pacer: PacerProfile }>('/api/workflows/pacers', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.pacer;
}

export async function updateWorkflowPacer(
  id: string,
  patch: {
    name?: string;
    role?: string;
    ownedJob?: string;
    knowledgeNotes?: string;
    personaInstructions?: string;
    autonomyMode?: PacerAutonomyMode;
    askBeforeIrreversible?: boolean;
    escalateOnAmbiguity?: boolean;
    proactiveMode?: boolean;
    planTier?: PacerPlanTier;
    skillIds?: string[];
    connections?: Record<string, PacerConnectionPermission>;
    voiceName?: string;
    voiceStyle?: string;
    emoji3dId?: string;
    region?: CloudComputerRegion;
  },
): Promise<PacerProfile> {
  const res = await workflowRequest<{ ok: boolean; pacer: PacerProfile }>(
    `/api/workflows/pacers/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    },
  );
  return res.pacer;
}

export async function executePacerSkill(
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
): Promise<WorkflowRun> {
  const res = await workflowRequest<{ ok: boolean; run: WorkflowRun }>(
    `/api/workflows/pacers/${encodeURIComponent(pacerId)}/execute-skill`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
  return res.run;
}

export async function controlPacerComputer(
  id: string,
  action: 'boot' | 'sleep' | 'restart' | 'reset_sandbox',
): Promise<PacerProfile> {
  const res = await workflowRequest<{ ok: boolean; pacer: PacerProfile }>(
    `/api/workflows/pacers/${encodeURIComponent(id)}/computer`,
    {
      method: 'POST',
      body: JSON.stringify({ action }),
    },
  );
  return res.pacer;
}

export async function sendRoutinePacerMessage(
  routineId: string,
  message: string,
): Promise<{ userMessage: PacerChatMessage; pacerReply: PacerChatMessage }> {
  return workflowRequest(`/api/workflows/routines/${encodeURIComponent(routineId)}/chat`, {
    method: 'POST',
    body: JSON.stringify({ message }),
  });
}

export async function sendDirectPacerMessage(
  pacerId: string,
  message: string,
  source: 'desktop' | 'phone' = 'desktop',
): Promise<{ userMessage: PacerChatMessage; pacerReply: PacerChatMessage }> {
  return workflowRequest(`/api/workflows/pacers/${encodeURIComponent(pacerId)}/chat`, {
    method: 'POST',
    body: JSON.stringify({ message, source }),
  });
}

export async function initiateBusinessCall(payload: {
  pacerId?: string;
  pacerName?: string;
  routineId?: string;
  businessName: string;
  phoneNumber: string;
  category: BusinessCallCategory;
  objective: string;
  partyOrServiceDetails?: string;
  preferredWindow?: string;
  requiresPaymentHandoff?: boolean;
  paymentHandoffAmount?: string;
}): Promise<BusinessPhoneCallRecord> {
  const res = await workflowRequest<{ ok: boolean; call: BusinessPhoneCallRecord }>(
    '/api/workflows/calls',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
  return res.call;
}

/**
 * Connects to `/api/workflows/events` using authenticated fetch streaming so
 * Authorization Bearer & x-carol-workspace headers are always included.
 */
export function subscribeWorkflowEvents(
  onEvent: (event: WorkflowSSEEvent) => void,
  onConnectionChange?: (connected: boolean) => void,
): () => void {
  let disposed = false;
  let controller: AbortController | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;

  const connect = async () => {
    if (disposed) return;
    controller = new AbortController();
    try {
      const headers = new Headers({
        Accept: 'text/event-stream',
        'x-carol-workspace': getLocalWorkspaceId(),
      });
      const resp = await apiFetch('/api/workflows/events', {
        method: 'GET',
        headers,
        signal: controller.signal,
        requireAuth: false,
      });
      if (!resp.ok || !resp.body) {
        throw new Error(`SSE HTTP ${resp.status}`);
      }
      onConnectionChange?.(true);

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (!disposed) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split('\n\n');
        buffer = frames.pop() || '';
        for (const frame of frames) {
          const dataLines = frame
            .split('\n')
            .filter((line) => line.startsWith('data:'))
            .map((line) => line.slice(5).trim());
          if (!dataLines.length) continue;
          try {
            const parsed = JSON.parse(dataLines.join('\n')) as WorkflowSSEEvent;
            onEvent(parsed);
          } catch {
            // ignore malformed frame
          }
        }
      }
    } catch {
      // reconnect below unless disposed
    } finally {
      onConnectionChange?.(false);
      if (!disposed) {
        retryTimer = setTimeout(connect, 3500);
      }
    }
  };

  void connect();

  return () => {
    disposed = true;
    if (retryTimer) clearTimeout(retryTimer);
    controller?.abort();
  };
}
