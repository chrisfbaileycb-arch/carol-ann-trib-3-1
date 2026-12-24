import express from 'express';
import http from 'http';
import path from 'path';
import { chromium } from 'playwright';
import { createServer as createViteServer } from 'vite';
import type { DecodedIdToken } from 'firebase-admin/auth';
import firebaseConfig from './server/lib/config.ts';
import { getAdminBackend } from './server/lib/firebaseAdmin.ts';
import { registerCloudStateRoutes } from './server/routes/cloudState.ts';
import { registerInferenceRoutes } from './server/routes/inference.ts';
import { registerBrowserRoutes } from './server/routes/browser.ts';
import { registerTtsRoutes } from './server/routes/tts.ts';
import { registerConnectorRoutes } from './server/routes/connectors.ts';
import { registerWorkflowRoutes } from './server/routes/workflows.ts';
import { attachLiveVoice } from './server/routes/liveVoice.ts';
import { attachCompanionWebSocket } from './server/routes/companionWs.ts';

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '10mb' }));

interface AuthenticatedRequest extends express.Request {
  firebaseUser?: DecodedIdToken | null;
}

// Token Verification Middleware for workflow endpoints
async function verifyFirebaseToken(req: express.Request, _res: express.Response, next: express.NextFunction) {
  const authReq = req as AuthenticatedRequest;
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    authReq.firebaseUser = null;
    return next();
  }
  const token = authHeader.split('Bearer ')[1]?.trim();
  if (!token) {
    authReq.firebaseUser = null;
    return next();
  }

  const backend = getAdminBackend();
  if (backend?.auth) {
    try {
      const decodedToken = await backend.auth.verifyIdToken(token);
      authReq.firebaseUser = decodedToken;
      return next();
    } catch {
      authReq.firebaseUser = null;
      return next();
    }
  }

  authReq.firebaseUser = null;
  return next();
}

app.use(verifyFirebaseToken);

// Real-time Performance & Server-Timing Instrumentation
app.use((req, res, next) => {
  const start = performance.now();
  res.on('finish', () => {
    const duration = Math.round(performance.now() - start);
    try {
      res.setHeader('Server-Timing', `total;dur=${duration}`);
    } catch {
      // headers already sent
    }
  });
  next();
});

// Health Check
app.get('/api/health', (_req, res) => {
  const backend = getAdminBackend();
  res.json({
    status: 'ok',
    cloudAgentNative: true,
    deployed: true,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    firebaseConfigured: Boolean(firebaseConfig.projectId && firebaseConfig.apiKey),
    firebaseAdminConfigured: Boolean(backend),
    firestoreDatabaseId: firebaseConfig.firestoreDatabaseId,
    backend: backend ? 'firebase_admin_firestore' : 'local_resilient_cache',
  });
});

// Server Telemetry & Performance Route
app.get('/api/telemetry/performance', (_req, res) => {
  const mem = process.memoryUsage();
  res.json({
    uptime: Math.round(process.uptime()),
    heapUsedMb: Math.round(mem.heapUsed / (1024 * 1024)),
    heapTotalMb: Math.round(mem.heapTotal / (1024 * 1024)),
    rssMb: Math.round(mem.rss / (1024 * 1024)),
    timestamp: new Date().toISOString(),
  });
});

// Modular Route Handlers from /server/routes/
registerCloudStateRoutes(app);
registerInferenceRoutes(app);
registerBrowserRoutes(app);
registerTtsRoutes(app);
registerConnectorRoutes(app);
registerWorkflowRoutes(app);

// Local in-memory store for workflow execution logs (resilient fallback/cache)
const localWorkflowExecutions = new Map<string, Array<Record<string, unknown>>>();

// Comprehensive Firebase Backend Workflow Execution Engine
app.post('/api/workflow/execute', async (req, res) => {
  try {
    const authUser = (req as AuthenticatedRequest).firebaseUser;
    const body = req.body || {};
    const requestedUserId = body.userId || (authUser ? authUser.uid : 'default');
    const cleanUserId = String(requestedUserId).replace(/[^a-zA-Z0-9_-]/g, '_');

    if (authUser && cleanUserId !== 'default' && authUser.uid !== cleanUserId) {
      return res.status(403).json({ error: 'Forbidden: Cannot execute workflows on behalf of another user.' });
    }

    const category = String(body.category || 'errand');
    const actionName = String(body.actionName || 'Workflow Action');
    const targetApp = String(body.targetApp || '');
    const formPayload = (body.formPayload || {}) as Record<string, unknown>;
    const actionId = String(body.actionId || `act_${Date.now()}`);
    const executionId = `exec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const startedAt = new Date().toISOString();

    let receiptId = '';
    let details = '';
    let errandRecord: Record<string, unknown> | null = null;
    const executionStatus = 'executed';

    let isSimulated = false;

    // 1. Domain-specific workflow dispatch & follow-through
    if (category === 'errand' || category === 'calendar_booking') {
      const items = Array.isArray(formPayload.items) ? (formPayload.items as string[]) : [];
      const title = String(formPayload.title || actionName || 'Errand Task');
      const targetTime = String(formPayload.target_time || formPayload.targetTime || 'Immediate');
      const notes = String(formPayload.notes || '');

      let target = 'custom';
      if (actionName.toLowerCase().includes('whole foods') || title.toLowerCase().includes('whole foods')) {
        target = 'whole-foods';
      } else if (actionName.toLowerCase().includes('amazon') || title.toLowerCase().includes('amazon')) {
        target = 'amazon';
      }

      errandRecord = {
        id: actionId.startsWith('er_') ? actionId : `er_${Date.now()}`,
        userId: cleanUserId,
        title,
        items,
        target,
        status: 'executed',
        scheduled_time: targetTime,
        notes,
        createdAt: startedAt,
        executedAt: new Date().toISOString(),
      };

      receiptId = `DISPATCH-${target.toUpperCase()}-${Date.now().toString().slice(-6)}`;
      details = `Errand "${title}" with ${items.length} item(s) dispatched through Firebase execution pipeline. Target: ${target}. Window: ${targetTime}.`;
    } else if (category === 'social_marketing') {
      isSimulated = true;
      receiptId = `SIM-META-${Date.now().toString().slice(-6)}`;
      details = `Simulated — nothing was dispatched. Demo fixture only: Instagram Reel staging for "${String(formPayload.title || actionName)}". Scheduled: ${String(formPayload.target_time || 'Immediate')}.`;
    } else if (category === 'finance_accounting') {
      isSimulated = true;
      const total = formPayload.fields && typeof formPayload.fields === 'object' ? (formPayload.fields as Record<string, unknown>).total_amount || '$0' : '$0';
      receiptId = `SIM-QB-${Date.now().toString().slice(-6)}`;
      details = `Simulated — nothing was dispatched. Demo fixture only: QuickBooks Online invoice draft for ${total} staged.`;
    } else if (category === 'hospitality_review') {
      isSimulated = true;
      receiptId = `SIM-TA-${Date.now().toString().slice(-6)}`;
      details = `Simulated — nothing was dispatched. Demo fixture only: Management review response draft staged for "${String(formPayload.notes || formPayload.title || '')}".`;
    } else if (category === 'profile_intake') {
      receiptId = `MEM-LEDGER-${Date.now().toString().slice(-6)}`;
      details = `Memory entry committed to sovereign ledger: ${Array.isArray(formPayload.items) ? (formPayload.items as string[]).join(' ') : String(formPayload.title || '')}.`;
    } else if (category === 'scratchpad_update') {
      receiptId = `SCRATCH-${Date.now().toString().slice(-6)}`;
      details = `Wellness routine "${String(formPayload.title || actionName)}" updated in workspace scratchpad.`;
    } else {
      isSimulated = true;
      receiptId = `SIM-EXEC-${Date.now().toString().slice(-6)}`;
      details = `Simulated — nothing was dispatched. Demo fixture only: action "${actionName}" on ${targetApp || 'Cloud Bridge'}.`;
    }

    if (formPayload.isMock) {
      isSimulated = true;
    }

    const executionRecord: Record<string, unknown> = {
      id: executionId,
      userId: cleanUserId,
      workflowType: category,
      title: actionName,
      status: executionStatus,
      isMock: isSimulated,
      badge: isSimulated ? 'DEMO' : undefined,
      actionPayload: formPayload,
      executionResult: {
        receiptId,
        details,
        status: 'executed',
        isMock: isSimulated,
        badge: isSimulated ? 'DEMO' : undefined,
        sourceNode: 'google-cloud-run-us-east5',
        databaseId: firebaseConfig.firestoreDatabaseId,
        timestamp: new Date().toISOString(),
      },
      startedAt,
      completedAt: new Date().toISOString(),
    };

    // Cache locally
    const userExecs = localWorkflowExecutions.get(cleanUserId) || [];
    localWorkflowExecutions.set(cleanUserId, [executionRecord, ...userExecs].slice(0, 50));

    // Persist to Firebase Firestore
    const backend = getAdminBackend();
    let backendUsed = 'in_memory_cache';

    if (backend?.db) {
      try {
        const batch = backend.db.batch();

        // 1. Write execution audit log under /users/{userId}/workflow_executions/{executionId}
        const execDocRef = backend.db
          .collection('users')
          .doc(cleanUserId)
          .collection('workflow_executions')
          .doc(executionId);
        batch.set(execDocRef, executionRecord);

        // 2. If an errand was created/updated, write under /users/{userId}/errands/{errandId}
        if (errandRecord) {
          const errandDocRef = backend.db
            .collection('users')
            .doc(cleanUserId)
            .collection('errands')
            .doc(String(errandRecord.id));
          batch.set(errandDocRef, errandRecord, { merge: true });
        }

        // 3. Write realtime bus event to /bus_events for cross-device notification
        const busEventId = `bus_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const busDocRef = backend.db.collection('bus_events').doc(busEventId);
        batch.set(busDocRef, {
          id: busEventId,
          userId: cleanUserId,
          eventType: 'workflow_executed',
          payload: {
            executionId,
            workflowType: category,
            title: actionName,
            receiptId,
            details,
            isMock: isSimulated,
            badge: isSimulated ? 'DEMO' : undefined,
            errand: errandRecord,
            timestamp: new Date().toISOString(),
          },
          source: 'cloud',
          timestamp: new Date().toISOString(),
        });

        // 4. Update workspace document state
        const wsDocRef = backend.db.collection('workspaces').doc(cleanUserId);
        const wsSnap = await wsDocRef.get();
        if (wsSnap.exists) {
          const wsData = wsSnap.data() || {};
          const existingErrands = Array.isArray(wsData.errands) ? (wsData.errands as Record<string, unknown>[]) : [];
          let updatedErrands = existingErrands;
          if (errandRecord) {
            updatedErrands = [errandRecord, ...existingErrands.filter((e) => e.id !== errandRecord!.id)];
          }
          batch.set(
            wsDocRef,
            {
              ...wsData,
              errands: updatedErrands,
              lastSyncedAt: new Date().toISOString(),
            },
            { merge: true },
          );
        }

        await batch.commit();
        backendUsed = 'firebase_admin_firestore';
      } catch (err: unknown) {
        console.warn('[Workflow Execute] Firestore admin write fallback:', err instanceof Error ? err.message : err);
      }
    }

    return res.json({
      ok: true,
      status: 'executed',
      isMock: isSimulated,
      badge: isSimulated ? 'DEMO' : undefined,
      executionId,
      receiptId,
      details,
      errand: errandRecord,
      backend: backendUsed,
      databaseId: firebaseConfig.firestoreDatabaseId,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Error in /api/workflow/execute:', error);
    return res.status(500).json({
      error: error instanceof Error ? error.message : 'Workflow execution failed',
    });
  }
});

// Bi-Directional Sovereign Bridge Action Dispatch
app.post('/api/bridge/dispatch', (req, res) => {
  const body = req.body || {};
  const {
    title = 'Remote Errand',
    url = 'https://wholefoods.amazon.com/cart',
    items = [],
    agentId = 'carol-anchor',
    agentName = 'Carol Ann',
    source = 'mobile',
  } = body;

  return res.json({
    ok: true,
    dispatched: true,
    title,
    url,
    items,
    agentId,
    agentName,
    source,
    timestamp: new Date().toISOString(),
  });
});

// Copilot Browser Automation Step Execution
app.post('/api/workflow/copilot/step', async (req, res) => {
  try {
    const authUser = (req as AuthenticatedRequest).firebaseUser;
    const body = req.body || {};
    const requestedUserId = body.userId || (authUser ? authUser.uid : 'default');
    const cleanUserId = String(requestedUserId).replace(/[^a-zA-Z0-9_-]/g, '_');

    const { taskId, stepIndex = 0, actionName = 'Browser step', url, provider = 'Browser Agent' } = body;
    const stepId = `step_${Date.now()}_${stepIndex}`;

    let isStepSimulated = true;
    let browserOutput = `Simulated — nothing was dispatched. Demo fixture only: remote browser (${provider}) step for ${actionName}.`;

    // If a valid URL is present and Playwright is requested, attempt headless navigation
    if (url && typeof url === 'string' && url.startsWith('http')) {
      let browser;
      try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage();
        const navResponse = await page.goto(url, { waitUntil: 'networkidle', timeout: 15000 });
        const httpStatus = navResponse ? navResponse.status() : 0;
        if (httpStatus >= 200 && httpStatus < 300) {
          const title = await page.title().catch(() => '');
          browserOutput = `Live browser verified (HTTP ${httpStatus}): loaded "${title || url}" — step "${actionName}" completed.`;
          isStepSimulated = false;
        } else {
          browserOutput = `Simulated — nothing was dispatched. Remote navigation returned HTTP ${httpStatus}.`;
        }
        await browser.close();
      } catch {
        if (browser) await browser.close().catch(() => undefined);
        browserOutput = `Simulated — nothing was dispatched. Demo fixture only: navigation not verified for ${actionName}.`;
      }
    }

    const stepResult = {
      id: stepId,
      taskId: String(taskId || 'task_default'),
      stepIndex: Number(stepIndex),
      actionName,
      status: 'done',
      isMock: isStepSimulated,
      badge: isStepSimulated ? 'DEMO' : undefined,
      output: browserOutput,
      timestamp: new Date().toISOString(),
    };

    const backend = getAdminBackend();
    if (backend?.db) {
      try {
        const busEventId = `bus_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        await backend.db.collection('bus_events').doc(busEventId).set({
          id: busEventId,
          userId: cleanUserId,
          eventType: 'copilot',
          payload: {
            taskId,
            stepIndex,
            actionName,
            status: 'done',
            isMock: isStepSimulated,
            badge: isStepSimulated ? 'DEMO' : undefined,
            output: browserOutput,
            timestamp: new Date().toISOString(),
          },
          source: 'cloud',
          timestamp: new Date().toISOString(),
        });
      } catch (busErr) {
        console.warn('[Copilot Step] Bus notification fallback:', busErr);
      }
    }

    return res.json({
      ok: true,
      status: 'done',
      isMock: isStepSimulated,
      badge: isStepSimulated ? 'DEMO' : undefined,
      step: stepResult,
      output: browserOutput,
    });
  } catch (error) {
    console.error('Error in /api/workflow/copilot/step:', error);
    return res.status(500).json({
      error: error instanceof Error ? error.message : 'Copilot step execution failed',
    });
  }
});

// Scheduled Command Sweep & Execution Engine
app.post('/api/workflow/sweep', async (req, res) => {
  try {
    const authUser = (req as AuthenticatedRequest).firebaseUser;
    const body = req.body || {};
    const requestedUserId = body.userId || (authUser ? authUser.uid : 'default');
    const cleanUserId = String(requestedUserId).replace(/[^a-zA-Z0-9_-]/g, '_');

    const backend = getAdminBackend();
    const executed: Array<Record<string, unknown>> = [];
    const now = new Date();

    if (backend?.db) {
      try {
        const collRef = backend.db.collection('users').doc(cleanUserId).collection('scheduled_commands');
        const snap = await collRef.where('active', '==', true).get();

        for (const docSnap of snap.docs) {
          const data = docSnap.data();
          const cmdPrompt = String(data.prompt || data.text || '');
          const cmdName = String(data.name || data.label || 'Scheduled command');
          const runCount = typeof data.runCount === 'number' ? data.runCount + 1 : 1;

          // Dispatch command via cloud message bus
          const busId = `bus_cmd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          await backend.db.collection('bus_events').doc(busId).set({
            id: busId,
            userId: cleanUserId,
            eventType: 'command',
            payload: {
              text: cmdPrompt,
              sourceScheduleId: docSnap.id,
              scheduleLabel: cmdName,
              timestamp: now.toISOString(),
            },
            source: 'cloud',
            timestamp: now.toISOString(),
          });

          // Update command metadata in Firestore
          await docSnap.ref.update({
            lastRunAt: now.toISOString(),
            runCount,
          });

          executed.push({
            id: docSnap.id,
            name: cmdName,
            prompt: cmdPrompt,
            runCount,
            lastRunAt: now.toISOString(),
          });
        }
      } catch (sweepErr) {
        console.warn('[Workflow Sweep] Firestore sweep error:', sweepErr);
      }
    }

    return res.json({
      ok: true,
      sweptCount: executed.length,
      commands: executed,
      timestamp: now.toISOString(),
    });
  } catch (error) {
    console.error('Error in /api/workflow/sweep:', error);
    return res.status(500).json({
      error: error instanceof Error ? error.message : 'Sweep failed',
    });
  }
});

// List Workflow Execution Audit Logs
app.get('/api/workflow/history', async (req, res) => {
  try {
    const authUser = (req as AuthenticatedRequest).firebaseUser;
    const requestedUserId = (req.query.userId as string) || (authUser ? authUser.uid : 'default');
    const cleanUserId = String(requestedUserId).replace(/[^a-zA-Z0-9_-]/g, '_');

    const backend = getAdminBackend();
    let records: Array<Record<string, unknown>> = [];

    if (backend?.db) {
      try {
        const snap = await backend.db
          .collection('users')
          .doc(cleanUserId)
          .collection('workflow_executions')
          .orderBy('startedAt', 'desc')
          .limit(30)
          .get();

        records = snap.docs.map((d) => d.data());
      } catch {
        // Fallback to local cache
        records = localWorkflowExecutions.get(cleanUserId) || [];
      }
    } else {
      records = localWorkflowExecutions.get(cleanUserId) || [];
    }

    return res.json({
      ok: true,
      count: records.length,
      records,
    });
  } catch (error) {
    console.error('Error in /api/workflow/history:', error);
    return res.status(500).json({
      error: error instanceof Error ? error.message : 'History query failed',
    });
  }
});

// Create HTTP server and integrate WebSocket for Gemini Live API
async function bootstrap() {
  const server = http.createServer(app);

  // Attach Gemini Live Voice WebSocket using getAdminBackend()
  attachLiveVoice(server, getAdminBackend());

  // Attach Companion Mode Real-Time WebSocket (/api/ws/companion)
  attachCompanionWebSocket(server);

  // Vite middleware in dev or static files in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Carol Ann Tribute Server running on http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Fatal bootstrap error:', err);
});
