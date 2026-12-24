import express from 'express';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import firebaseConfig from './server/lib/config.ts';
import { getAdminBackend } from './server/lib/firebaseAdmin.ts';
import { registerCloudStateRoutes } from './server/routes/cloudState.ts';
import { registerInferenceRoutes } from './server/routes/inference.ts';
import { registerBrowserRoutes } from './server/routes/browser.ts';
import { registerTtsRoutes } from './server/routes/tts.ts';
import { registerConnectorRoutes } from './server/routes/connectors.ts';
import { registerWorkflowRoutes } from './server/routes/workflows.ts';
import { registerWorkflowExecutionRoutes } from './server/routes/workflowExecution.ts';
import { attachLiveVoice } from './server/routes/liveVoice.ts';
import { attachCompanionWebSocket } from './server/routes/companionWs.ts';

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '10mb' }));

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
registerWorkflowExecutionRoutes(app);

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
