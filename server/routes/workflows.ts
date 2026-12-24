import { PERSONA_IDS } from '../../src/data/personas.ts';
import express from 'express';
import { z } from 'zod';
import {
  attachWorkflowSseClient,
  cancelRun,
  computeNextCronRuns,
  controlPacerCloudComputer,
  createPacer,
  createRoutine,
  createWaitWatcher,
  createWebhookTrigger,
  deleteRoutine,
  deleteSavedStep,
  deleteWaitWatcher,
  deleteWebhookTrigger,
  duplicateRoutine,
  evaluateWaitWatcherNow,
  executePacerSkillNow,
  getPhoneCallForTwiml,
  getWorkspaceState,
  initiateBusinessPhoneCall,
  markBriefRead,
  processWebhookDelivery,
  replaySavedStep,
  resolveApprovalRequest,
  saveRoutineAsDeterministicSteps,
  sendDirectPacerChat,
  sendRoutinePacerChat,
  startWorkflowBackgroundScheduler,
  triggerRoutineRun,
  updatePacer,
  updatePhoneCallStatusFromTwilio,
  updateRoutine,
  updateWebhookTrigger,
} from '../lib/workflowEngine.ts';
import { requireFirebaseAuth, verifyAppCheck, type AuthenticatedRequest } from '../middleware/auth.ts';
import { buildPaymentSafeTwiml, isValidTwilioRequest } from '../lib/phoneConcierge.ts';
import { parsePlaybookMarkdown } from '../../src/data/workflowTypes.ts';

/** Only valid behind requireFirebaseAuth; never falls back to a caller-named workspace. */
function resolveUserId(req: express.Request): string {
  const uid = (req as AuthenticatedRequest).firebaseUser?.uid;
  if (!uid) throw new Error('resolveUserId called on an unauthenticated request');
  return uid;
}

/**
 * Called by outside services that cannot hold a Firebase session. Each one
 * checks its own credential: a webhook secret or a Twilio signature.
 */
const EXTERNAL_CALLBACK = /^\/(webhooks\/[^/]+\/trigger|calls\/[^/]+\/(twiml|status))\/?$/i;

function requireTwilioSignature(req: express.Request, res: express.Response, next: express.NextFunction) {
  const params = req.method === 'POST' && req.body && typeof req.body === 'object' ? req.body : {};
  if (!isValidTwilioRequest(req.originalUrl, params, req.header('x-twilio-signature'))) {
    return res.status(403).json({ error: 'Invalid Twilio signature.' });
  }
  return next();
}

const BusinessCallCategorySchema = z.enum([
  'restaurant_reservation',
  'hair_salon',
  'spa_wellness',
  'home_auto_service',
  'medical_dental',
  'local_shop',
]);

const CloudComputerRegionSchema = z.enum([
  'us-east5',
  'us-west1',
  'us-central1',
  'europe-west1',
  'asia-northeast1',
]);

const PacerAutonomySchema = z.enum(['draft_only', 'ask_approval', 'autonomous_defined']);
const PacerPlanTierSchema = z.enum(['starter', 'pro', 'enterprise']);
const PacerConnectionPermSchema = z.enum([
  'off',
  'read_only',
  'draft_only',
  'ask_approval',
  'authorized',
]);

const StepSchema = z.object({
  id: z.string().max(80).optional(),
  name: z.string().min(1).max(140),
  type: z.enum([
    'http_check',
    'browser_extract',
    'ai_reasoning',
    'approval_gate',
    'agent_handoff',
    'phone_call',
    'pacer_skill',
    'deliver_brief',
    'webhook_notify',
  ]),
  url: z.string().max(2048).optional(),
  selector: z.string().max(300).optional(),
  matchText: z.string().max(300).optional(),
  prompt: z.string().max(4000).optional(),
  agentId: z.string().max(64).optional(),
  approvalPrompt: z.string().max(1000).optional(),
  riskLevel: z.enum(['low', 'medium', 'high']).optional(),
  businessName: z.string().max(120).optional(),
  phoneNumber: z.string().max(40).optional(),
  callCategory: BusinessCallCategorySchema.optional(),
  callObjective: z.string().max(1200).optional(),
  requiresPaymentHandoff: z.boolean().optional(),
  skillId: z.string().max(80).optional(),
  serviceId: z.string().max(80).optional(),
  actionAutonomyOverride: PacerAutonomySchema.optional(),
  irreversibleAction: z.boolean().optional(),
  recipientOrTarget: z.string().max(200).optional(),
  estimatedAmount: z.string().max(60).optional(),
  continueOnError: z.boolean().optional(),
});

const ScheduleSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('manual') }),
  z.object({ kind: z.literal('once'), runAt: z.string().min(1) }),
  z.object({ kind: z.literal('interval'), everyMinutes: z.number().int().min(1).max(10080) }),
  z.object({
    kind: z.literal('daily'),
    hour: z.number().int().min(0).max(23),
    minute: z.number().int().min(0).max(59),
    timezone: z.string().min(1).max(80),
  }),
  z.object({
    kind: z.literal('cron'),
    expression: z.string().min(5).max(120),
    timezone: z.string().min(1).max(80),
  }),
  z.object({
    kind: z.literal('event'),
    webhookId: z.string().max(80).optional(),
    eventHint: z.string().max(120).optional(),
  }),
]);

const RoutineCreateSchema = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(400).optional().default(''),
  prompt: z.string().max(4000).optional().default(''),
  botId: z.string().max(64).optional().default('carol-anchor'),
  pacerId: z.string().max(80).optional(),
  pacerName: z.string().max(80).optional(),
  pacerVoiceName: z.string().max(64).optional(),
  pacerEmoji3dId: z.string().max(64).optional(),
  botIds: z.array(z.string().max(64)).max(10).optional(),
  target: z.enum(['bot', 'room-goal']).optional().default('bot'),
  access: z.enum(['read-and-draft', 'supervised-approval']).optional().default('read-and-draft'),
  delivery: z.enum(['brief', 'chat']).optional().default('brief'),
  enabled: z.boolean().optional().default(false),
  schedule: ScheduleSchema.optional().default({ kind: 'manual' }),
  preCheck: z
    .object({
      mode: z.enum(['none', 'url_changed']),
      url: z.string().max(2048).optional(),
    })
    .optional(),
  steps: z.array(StepSchema).min(1).max(20),
});

const RoutineUpdateSchema = RoutineCreateSchema.partial();

const PacerCreateSchema = z.object({
  name: z.string().min(1).max(80),
  archetypeId: z.string().max(64).optional(),
  role: z.string().max(120).optional(),
  ownedJob: z.string().max(400).optional(),
  knowledgeNotes: z.string().max(1500).optional(),
  personaInstructions: z.string().max(1500).optional(),
  autonomyMode: PacerAutonomySchema.optional(),
  askBeforeIrreversible: z.boolean().optional(),
  escalateOnAmbiguity: z.boolean().optional(),
  proactiveMode: z.boolean().optional(),
  planTier: PacerPlanTierSchema.optional(),
  skillIds: z.array(z.string().max(80)).max(20).optional(),
  connections: z.record(z.string(), PacerConnectionPermSchema).optional(),
  voiceName: z.string().max(64).optional(),
  voiceStyle: z.string().max(240).optional(),
  emoji3dId: z.string().max(64).optional(),
  region: CloudComputerRegionSchema.optional(),
});

const PacerUpdateSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  role: z.string().max(120).optional(),
  ownedJob: z.string().max(400).optional(),
  knowledgeNotes: z.string().max(1500).optional(),
  personaInstructions: z.string().max(1500).optional(),
  autonomyMode: PacerAutonomySchema.optional(),
  askBeforeIrreversible: z.boolean().optional(),
  escalateOnAmbiguity: z.boolean().optional(),
  proactiveMode: z.boolean().optional(),
  planTier: PacerPlanTierSchema.optional(),
  skillIds: z.array(z.string().max(80)).max(20).optional(),
  connections: z.record(z.string(), PacerConnectionPermSchema).optional(),
  voiceName: z.string().max(64).optional(),
  voiceStyle: z.string().max(240).optional(),
  emoji3dId: z.string().max(64).optional(),
  region: CloudComputerRegionSchema.optional(),
});

const PacerExecuteSkillSchema = z.object({
  skillId: z.string().min(1).max(80),
  serviceId: z.string().max(80).optional(),
  instruction: z.string().min(3).max(2000),
  recipientOrTarget: z.string().max(200).optional(),
  estimatedAmount: z.string().max(60).optional(),
  actionAutonomyOverride: PacerAutonomySchema.optional(),
  irreversibleAction: z.boolean().optional(),
});

const CloudComputerActionSchema = z.object({
  action: z.enum(['boot', 'sleep', 'restart', 'reset_sandbox']),
});

const RoutineChatSchema = z.object({
  message: z.string().min(1).max(4000),
});

const PhoneCallCreateSchema = z.object({
  pacerId: z.string().max(80).optional(),
  pacerName: z.string().max(80).optional(),
  routineId: z.string().max(80).optional(),
  businessName: z.string().min(1).max(120),
  phoneNumber: z.string().min(7).max(40),
  category: BusinessCallCategorySchema.optional().default('restaurant_reservation'),
  objective: z.string().min(4).max(1200),
  partyOrServiceDetails: z.string().max(200).optional(),
  preferredWindow: z.string().max(120).optional(),
  requiresPaymentHandoff: z.boolean().optional().default(false),
  paymentHandoffAmount: z.string().max(60).optional(),
});

const ApprovalResolveSchema = z.object({
  decision: z.enum(['allow', 'deny']),
  answer: z.string().max(1000).optional(),
});

const WebhookCreateSchema = z.object({
  name: z.string().min(1).max(100),
  recipeId: z.string().max(80).optional(),
  source: z.string().max(80).optional(),
  routineId: z.string().min(1).max(80),
  eventTypes: z.array(z.string().min(1).max(120)).min(1).max(20),
  payloadFilter: z.record(z.string(), z.string()).optional().default({}),
  maxPendingRuns: z.number().int().min(1).max(50).optional().default(5),
});

const WaitCreateSchema = z.object({
  label: z.string().min(1).max(140),
  kind: z.enum(['url_contains', 'url_missing', 'run_completed', 'schedule_deadline']),
  url: z.string().max(2048).optional(),
  text: z.string().max(400).optional(),
  targetRoutineId: z.string().max(80).optional(),
  targetRunId: z.string().max(80).optional(),
  deadlineAt: z.string().max(80).optional(),
  thenRoutineId: z.string().max(80).optional(),
  thenPrompt: z.string().max(1000).optional(),
  expiresInHours: z.number().int().min(1).max(168).optional().default(24),
});

const SavedStepCreateSchema = z.object({
  routineId: z.string().min(1).max(80),
  phrase: z.string().min(2).max(120),
  name: z.string().max(120).optional(),
});

export function registerWorkflowRoutes(app: express.Application) {
  startWorkflowBackgroundScheduler();

  // Every workflow route needs a verified sign-in, except the external callbacks.
  app.use('/api/workflows', (req, res, next) => {
    if (EXTERNAL_CALLBACK.test(req.path)) return next();
    return requireFirebaseAuth(req, res, (err?: unknown) =>
      err ? next(err) : void verifyAppCheck(req, res, next),
    );
  });

  // Full state snapshot
  app.get('/api/workflows/state', (req, res) => {
    const userId = resolveUserId(req);
    return res.json({ ok: true, state: getWorkspaceState(userId) });
  });

  // Canonical SSE event stream
  app.get('/api/workflows/events', (req, res) => {
    const userId = resolveUserId(req);
    attachWorkflowSseClient(userId, req, res);
  });

  // Cron expression validator & next 5 runs preview
  app.post('/api/workflows/cron/preview', (req, res) => {
    const body = req.body || {};
    const expression = String(body.expression || '').trim();
    const timezone = String(body.timezone || 'UTC').trim();
    try {
      const nextRuns = computeNextCronRuns(expression, timezone, 5);
      return res.json({ ok: true, valid: true, timezone, nextRuns });
    } catch (err) {
      return res.status(400).json({
        ok: false,
        valid: false,
        error: err instanceof Error ? err.message : 'Invalid cron expression',
      });
    }
  });

  // Routine CRUD & manual run
  app.post('/api/workflows/routines', (req, res) => {
    const parsed = RoutineCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid routine payload', details: parsed.error.flatten() });
    }
    try {
      const routine = createRoutine(resolveUserId(req), parsed.data);
      return res.status(201).json({ ok: true, routine });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create routine' });
    }
  });

  app.patch('/api/workflows/routines/:id', (req, res) => {
    const parsed = RoutineUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid routine update', details: parsed.error.flatten() });
    }
    try {
      const updated = updateRoutine(resolveUserId(req), req.params.id, parsed.data);
      if (!updated) return res.status(404).json({ error: 'Routine not found' });
      return res.json({ ok: true, routine: updated });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update routine' });
    }
  });

  app.delete('/api/workflows/routines/:id', (req, res) => {
    const ok = deleteRoutine(resolveUserId(req), req.params.id);
    if (!ok) return res.status(404).json({ error: 'Routine not found' });
    return res.json({ ok: true });
  });

  app.post('/api/workflows/routines/:id/duplicate', (req, res) => {
    const routine = duplicateRoutine(resolveUserId(req), req.params.id);
    if (!routine) return res.status(404).json({ error: 'Routine not found' });
    return res.status(201).json({ ok: true, routine });
  });

  app.post('/api/workflows/routines/:id/run', async (req, res) => {
    const body = req.body || {};
    const run = await triggerRoutineRun(resolveUserId(req), req.params.id, {
      trigger: 'manual',
      triggerDetail: body.skipPreCheck ? 'Manual run (forced)' : 'Manual run',
      skipPreCheck: Boolean(body.skipPreCheck),
    });
    if (!run) return res.status(404).json({ error: 'Routine not found' });
    return res.status(202).json({ ok: true, run });
  });

  // Run cancellation & Approval Broker resolution
  app.post('/api/workflows/runs/:runId/cancel', (req, res) => {
    const run = cancelRun(resolveUserId(req), req.params.runId);
    if (!run) return res.status(404).json({ error: 'Run not found' });
    return res.json({ ok: true, run });
  });

  app.post('/api/workflows/approvals/:requestId/resolve', async (req, res) => {
    const parsed = ApprovalResolveSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid approval decision', details: parsed.error.flatten() });
    }
    const result = await resolveApprovalRequest(
      resolveUserId(req),
      req.params.requestId,
      parsed.data.decision,
      parsed.data.answer,
    );
    if (!result) return res.status(404).json({ error: 'Approval request not found or already resolved' });
    return res.json({ ok: true, ...result });
  });

  // Webhooks CRUD, live test simulator, and external ingress
  app.post('/api/workflows/webhooks', (req, res) => {
    const parsed = WebhookCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid webhook payload', details: parsed.error.flatten() });
    }
    const webhook = createWebhookTrigger(resolveUserId(req), parsed.data);
    if (!webhook) return res.status(404).json({ error: 'Target routine not found' });
    return res.status(201).json({ ok: true, webhook });
  });

  app.patch('/api/workflows/webhooks/:id', (req, res) => {
    const updated = updateWebhookTrigger(resolveUserId(req), req.params.id, req.body || {});
    if (!updated) return res.status(404).json({ error: 'Webhook not found' });
    return res.json({ ok: true, webhook: updated });
  });

  app.delete('/api/workflows/webhooks/:id', (req, res) => {
    const ok = deleteWebhookTrigger(resolveUserId(req), req.params.id);
    if (!ok) return res.status(404).json({ error: 'Webhook not found' });
    return res.json({ ok: true });
  });

  // In-app live webhook test simulator
  app.post('/api/workflows/webhooks/:id/simulate', async (req, res) => {
    const body = req.body || {};
    const eventType = String(body.eventType || 'custom.event');
    const deliveryId = typeof body.deliveryId === 'string' && body.deliveryId.trim() ? body.deliveryId.trim() : undefined;
    try {
      const result = await processWebhookDelivery({
        webhookId: req.params.id,
        authenticatedUserId: resolveUserId(req),
        isSimulation: true,
        eventType,
        deliveryId,
        payload: body.payload ?? {},
      });
      return res.status(result.httpStatus).json({ ok: result.httpStatus < 400, ...result });
    } catch (err) {
      return res.status(404).json({ error: err instanceof Error ? err.message : 'Webhook not found' });
    }
  });

  // External HTTP webhook ingress (authenticated via timing-safe X-Webhook-Secret or ?token=)
  app.post('/api/workflows/webhooks/:id/trigger', async (req, res) => {
    const secretHeader =
      (typeof req.headers['x-webhook-secret'] === 'string' && req.headers['x-webhook-secret']) ||
      (typeof req.query.token === 'string' && req.query.token) ||
      '';
    const ghEvent = typeof req.headers['x-github-event'] === 'string' ? req.headers['x-github-event'] : '';
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const action = typeof body.action === 'string' ? body.action : '';
    const eventType =
      (typeof req.headers['x-event-type'] === 'string' && req.headers['x-event-type']) ||
      (ghEvent ? (action ? `${ghEvent}.${action}` : ghEvent) : '') ||
      (typeof body.event === 'string' ? body.event : '') ||
      (typeof body.type === 'string' ? body.type : 'custom.event');

    const deliveryId =
      (typeof req.headers['x-delivery-id'] === 'string' && req.headers['x-delivery-id']) ||
      (typeof req.headers['x-github-delivery'] === 'string' && req.headers['x-github-delivery']) ||
      undefined;

    try {
      const result = await processWebhookDelivery({
        webhookId: req.params.id,
        providedSecret: secretHeader,
        eventType,
        deliveryId,
        payload: body,
      });
      return res.status(result.httpStatus).json({ ok: result.httpStatus < 400, ...result });
    } catch (err) {
      return res.status(404).json({ error: err instanceof Error ? err.message : 'Webhook not found' });
    }
  });

  // Zero-AI Waits ("Tell me when…")
  app.post('/api/workflows/waits', (req, res) => {
    const parsed = WaitCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid wait configuration', details: parsed.error.flatten() });
    }
    const wait = createWaitWatcher(resolveUserId(req), parsed.data);
    return res.status(201).json({ ok: true, wait });
  });

  app.post('/api/workflows/waits/:id/check', async (req, res) => {
    const wait = await evaluateWaitWatcherNow(resolveUserId(req), req.params.id);
    if (!wait) return res.status(404).json({ error: 'Wait watcher not found' });
    return res.json({ ok: true, wait });
  });

  app.delete('/api/workflows/waits/:id', (req, res) => {
    const ok = deleteWaitWatcher(resolveUserId(req), req.params.id);
    if (!ok) return res.status(404).json({ error: 'Wait watcher not found' });
    return res.json({ ok: true });
  });

  // Saved Steps (Deterministic 0-AI Replay)
  app.post('/api/workflows/saved-steps', (req, res) => {
    const parsed = SavedStepCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid saved step payload', details: parsed.error.flatten() });
    }
    const savedStep = saveRoutineAsDeterministicSteps(resolveUserId(req), parsed.data);
    if (!savedStep) return res.status(404).json({ error: 'Source routine not found' });
    return res.status(201).json({ ok: true, savedStep });
  });

  app.post('/api/workflows/saved-steps/:id/replay', async (req, res) => {
    const run = await replaySavedStep(resolveUserId(req), req.params.id);
    if (!run) return res.status(404).json({ error: 'Saved step not found' });
    return res.status(202).json({ ok: true, run });
  });

  app.delete('/api/workflows/saved-steps/:id', (req, res) => {
    const ok = deleteSavedStep(resolveUserId(req), req.params.id);
    if (!ok) return res.status(404).json({ error: 'Saved step not found' });
    return res.json({ ok: true });
  });

  // Daily Brief read toggle
  app.post('/api/workflows/briefs/:id/read', (req, res) => {
    const ok = markBriefRead(resolveUserId(req), req.params.id);
    if (!ok) return res.status(404).json({ error: 'Brief item not found' });
    return res.json({ ok: true });
  });

  // Portable .md Playbook Import (always arrives paused)
  app.post('/api/workflows/playbooks/import', (req, res) => {
    const markdown = String(req.body?.markdown || '').trim();
    if (!markdown || markdown.length > 50_000) {
      return res.status(400).json({ error: 'Please provide a valid Markdown playbook (max 50KB).' });
    }
    try {
      const parsed = parsePlaybookMarkdown(markdown);
      const routine = createRoutine(resolveUserId(req), {
        ...parsed,
        enabled: false, // Imported playbooks always arrive paused
      });
      return res.status(201).json({ ok: true, routine });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to import playbook' });
    }
  });

  // ============================================================================
  // Pacers & Per-Pacer Isolated Cloud Computers
  // ============================================================================

  app.post('/api/workflows/pacers', (req, res) => {
    const parsed = PacerCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid Pacer configuration', details: parsed.error.flatten() });
    }
    const pacer = createPacer(resolveUserId(req), parsed.data);
    return res.status(201).json({ ok: true, pacer });
  });

  app.patch('/api/workflows/pacers/:id', (req, res) => {
    const parsed = PacerUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid Pacer update', details: parsed.error.flatten() });
    }
    const pacer = updatePacer(resolveUserId(req), req.params.id, parsed.data);
    if (!pacer) return res.status(404).json({ error: 'Pacer not found' });
    return res.json({ ok: true, pacer });
  });

  app.post('/api/workflows/pacers/:id/computer', (req, res) => {
    const parsed = CloudComputerActionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid Cloud Computer action', details: parsed.error.flatten() });
    }
    const pacer = controlPacerCloudComputer(resolveUserId(req), req.params.id, parsed.data.action);
    if (!pacer) return res.status(404).json({ error: 'Pacer not found' });
    return res.json({ ok: true, pacer });
  });

  app.post('/api/workflows/pacers/:id/execute-skill', async (req, res) => {
    const parsed = PacerExecuteSkillSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid Action Pacer skill request', details: parsed.error.flatten() });
    }
    try {
      const run = await executePacerSkillNow(resolveUserId(req), req.params.id, parsed.data);
      if (!run) return res.status(404).json({ error: 'Pacer not found' });
      return res.status(202).json({ ok: true, run });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to execute Pacer skill' });
    }
  });

  // ============================================================================
  // Direct 1-on-1 Communication with Each Workflow's Named Pacer
  // ============================================================================

  app.post('/api/workflows/routines/:id/chat', async (req, res) => {
    const parsed = RoutineChatSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Message cannot be empty', details: parsed.error.flatten() });
    }
    try {
      const result = await sendRoutinePacerChat(resolveUserId(req), req.params.id, parsed.data.message);
      if (!result) return res.status(404).json({ error: 'Workflow routine not found' });
      return res.json({ ok: true, ...result });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to message Pacer' });
    }
  });

  app.post('/api/workflows/pacers/:id/chat', async (req, res) => {
    const parsed = z
      .object({
        message: z.string().min(1).max(4000),
        source: z.enum(['desktop', 'phone']).optional(),
        persona: z.enum(PERSONA_IDS).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Message cannot be empty', details: parsed.error.flatten() });
    }
    try {
      const result = await sendDirectPacerChat(
        resolveUserId(req),
        req.params.id,
        parsed.data.message,
        parsed.data.source || 'desktop',
        parsed.data.persona,
      );
      if (!result) return res.status(404).json({ error: 'Pacer not found' });
      return res.json({ ok: true, ...result });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to message Pacer' });
    }
  });

  // ============================================================================
  // Outbound Local Business Phone Concierge (0% Payment Access + Handoff Gate)
  // ============================================================================

  app.post('/api/workflows/calls', async (req, res) => {
    const parsed = PhoneCallCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid phone call request', details: parsed.error.flatten() });
    }
    try {
      const call = await initiateBusinessPhoneCall(resolveUserId(req), parsed.data);
      return res.status(201).json({ ok: true, call });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to initiate phone call' });
    }
  });

  const handleTwiml = (req: express.Request, res: express.Response) => {
    const call = getPhoneCallForTwiml(req.params.callId);
    res.setHeader('Content-Type', 'text/xml; charset=utf-8');
    if (!call) {
      return res.send(
        '<?xml version="1.0" encoding="UTF-8"?><Response><Say voice="Polly.Joanna">This call reference is no longer active. Goodbye.</Say><Hangup/></Response>',
      );
    }
    return res.send(
      buildPaymentSafeTwiml({
        pacerName: call.pacerName,
        businessName: call.businessName,
        script: call.script,
      }),
    );
  };

  app.post('/api/workflows/calls/:callId/twiml', express.urlencoded({ extended: false }), requireTwilioSignature, handleTwiml);
  app.get('/api/workflows/calls/:callId/twiml', requireTwilioSignature, handleTwiml);

  app.post('/api/workflows/calls/:callId/status', express.urlencoded({ extended: false }), requireTwilioSignature, (req, res) => {
    const status = String(req.body?.CallStatus || req.body?.status || '').trim();
    if (status) {
      updatePhoneCallStatusFromTwilio(req.params.callId, status);
    }
    return res.status(200).json({ ok: true });
  });
}
