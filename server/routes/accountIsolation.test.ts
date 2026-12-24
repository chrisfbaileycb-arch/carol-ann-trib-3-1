import { describe, it, expect, vi, beforeEach, afterEach, afterAll } from 'vitest';
import crypto from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import request from 'supertest';
import { WebSocket } from 'ws';

const verifyIdToken = vi.fn();
const launch = vi.fn();

vi.mock('../lib/firebaseAdmin.ts', () => ({
  getAdminBackend: () => ({ auth: { verifyIdToken }, app: {}, db: null }),
}));
vi.mock('playwright', () => ({ chromium: { launch: (...args: unknown[]) => launch(...args) } }));
vi.mock('../lib/inference.ts', () => ({
  CHAT_MODEL: 'chat-model',
  getGenAI: () => null,
  readPhoto: vi.fn(),
  runAnchorChat: vi.fn().mockResolvedValue({ reply: 'hello' }),
}));

import { runAnchorChat } from '../lib/inference.ts';
import { registerInferenceRoutes } from './inference.ts';
import { registerWorkflowExecutionRoutes } from './workflowExecution.ts';
import { registerWorkflowRoutes } from './workflows.ts';
import { attachCompanionWebSocket } from './companionWs.ts';

const app = express();
app.use(express.json());
registerInferenceRoutes(app);
registerWorkflowRoutes(app);
registerWorkflowExecutionRoutes(app);

const as = (user: string) => ({ Authorization: `Bearer ${user}` });

beforeEach(() => {
  vi.clearAllMocks();
  // A token "alice" belongs to uid "alice"; "bad" is rejected.
  verifyIdToken.mockImplementation(async (token: string) => {
    if (token === 'bad') throw new Error('invalid');
    return { uid: token, exp: Math.floor(Date.now() / 1000) + 3600 };
  });
});

afterEach(() => vi.unstubAllEnvs());

describe('signed-out callers', () => {
  it.each([
    ['post', '/api/gemini/chat'],
    ['post', '/api/photo/read'],
    ['post', '/api/workflow/execute'],
    ['post', '/api/workflow/copilot/step'],
    ['post', '/api/workflow/sweep'],
    ['get', '/api/workflow/history?userId=alice'],
    ['post', '/api/bridge/dispatch'],
    ['get', '/api/workflows/state?workspace=alice'],
    ['get', '/api/workflows/events?workspace=alice'],
    ['post', '/api/workflows/calls'],
    ['post', '/api/WORKFLOWS/calls'],
    ['post', '/api/workflows/approvals/x/resolve'],
    ['post', '/api/workflows/webhooks/x/simulate'],
  ] as const)('%s %s is refused', async (method, path) => {
    const res = await request(app)[method](path).set('x-carol-workspace', 'alice').send({ userId: 'alice', message: 'hi' });
    expect(res.status).toBe(401);
    expect(runAnchorChat).not.toHaveBeenCalled();
  });
});

describe('one account cannot reach another', () => {
  it('refuses to execute, sweep or read history for someone else', async () => {
    const body = { userId: 'alice', category: 'errand' };
    expect((await request(app).post('/api/workflow/execute').set(as('mallory')).send(body)).status).toBe(403);
    expect((await request(app).post('/api/workflow/sweep').set(as('mallory')).send(body)).status).toBe(403);
    expect((await request(app).get('/api/workflow/history?userId=alice').set(as('mallory'))).status).toBe(403);
  });

  it('ignores a workspace named in a header or query', async () => {
    const created = await request(app).post('/api/workflows/pacers').set(as('alice')).send({ name: 'Private pacer' });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const own = await request(app).get('/api/workflows/state').set(as('alice'));
    expect(JSON.stringify(own.body)).toContain('Private pacer');

    const res = await request(app)
      .get('/api/workflows/state?workspace=alice')
      .set({ ...as('mallory'), 'x-carol-workspace': 'alice' });
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toContain('Private pacer');
  });
});

describe('honest receipts', () => {
  it.each(['errand', 'calendar_booking', 'profile_intake'])('%s is reported as simulated', async (category) => {
    const res = await request(app)
      .post('/api/workflow/execute')
      .set(as('alice'))
      .send({ category, actionName: 'Whole Foods order', formPayload: { title: 'Milk' } });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'simulated', isMock: true, badge: 'DEMO' });
    expect(res.body.receiptId).toMatch(/^SIM-/);
    if (res.body.errand) expect(res.body.errand.status).toBe('draft');
  });
});

describe('co-pilot browser step', () => {
  it.each(['http://127.0.0.1:3000/', 'http://169.254.169.254/latest/meta-data', 'http://localhost/', 'file:///etc/passwd'])(
    'refuses %s without launching a browser',
    async (url) => {
      const res = await request(app).post('/api/workflow/copilot/step').set(as('alice')).send({ url });
      expect(res.status).toBe(400);
      expect(launch).not.toHaveBeenCalled();
    },
  );
});

describe('external callbacks', () => {
  const path = '/api/workflows/calls/call_1/status';
  const sign = (url: string, params: Record<string, string>) =>
    crypto
      .createHmac('sha1', 'twilio-secret')
      .update(Object.keys(params).sort().reduce((s, k) => s + k + params[k], url))
      .digest('base64');

  it('accepts a correctly signed Twilio callback and rejects forged ones', async () => {
    vi.stubEnv('TWILIO_AUTH_TOKEN', 'twilio-secret');
    vi.stubEnv('PUBLIC_BASE_URL', 'https://carol.example/');
    const params = { CallStatus: 'completed', CallSid: 'CA1' };
    const signature = sign(`https://carol.example${path}`, params);
    const send = (sig: string, body: Record<string, string>) =>
      request(app).post(path).type('form').set('X-Twilio-Signature', sig).send(body);

    expect((await send(signature, params)).status).toBe(200);
    expect((await send(signature, { ...params, CallStatus: 'failed' })).status).toBe(403);
    expect((await send('', params)).status).toBe(403);
  });

  it('refuses call scripts when Twilio is not configured', async () => {
    vi.stubEnv('TWILIO_AUTH_TOKEN', '');
    expect((await request(app).get('/api/workflows/calls/call_1/twiml')).status).toBe(403);
  });

  it('still lets webhooks through to their own secret check', async () => {
    const state = await request(app).get('/api/workflows/state').set(as('alice'));
    const routineId = state.body.state.routines[0].id;
    const created = await request(app)
      .post('/api/workflows/webhooks')
      .set(as('alice'))
      .send({ name: 'Hook', source: 'custom', routineId, eventTypes: ['custom.event'] });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const res = await request(app).post(`/api/workflows/webhooks/${created.body.webhook.id}/trigger`).send({});
    expect(res.status).toBe(401);
    expect(res.body.attempt.reason).toMatch(/secret/i);
  });
});

describe('companion channel', () => {
  const server = http.createServer();
  attachCompanionWebSocket(server);
  const ready = new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const open: WebSocket[] = [];
  afterAll(() => {
    open.forEach((ws) => ws.terminate());
    server.close();
  });

  async function connect(firstMessage: object) {
    await ready;
    const { port } = server.address() as AddressInfo;
    const ws = new WebSocket(`ws://127.0.0.1:${port}/api/ws/companion?role=phone`);
    open.push(ws);
    const received: string[] = [];
    ws.on('message', (raw) => received.push(raw.toString()));
    const closed = new Promise<number>((resolve) => ws.on('close', resolve));
    await new Promise((resolve) => ws.on('open', resolve));
    ws.send(JSON.stringify(firstMessage));
    return { ws, received, closed };
  }
  const signIn = async (user: string) => {
    const client = await connect({ type: 'companion:auth', token: user });
    await vi.waitFor(() => expect(client.received.join()).toContain('companion:init'));
    return client;
  };

  it('closes sockets that do not sign in, without sending them anything', async () => {
    for (const first of [{ type: 'companion:auth', token: 'bad' }, { type: 'companion:voice_command', text: 'hi' }]) {
      const client = await connect(first);
      expect(await client.closed).toBe(4401);
      expect(client.received).toEqual([]);
    }
  });

  it("shares a command with the same person's devices and nobody else", async () => {
    const phone = await signIn('alice');
    const desktop = await signIn('alice');
    const stranger = await signIn('mallory');

    phone.ws.send(JSON.stringify({ type: 'companion:voice_command', text: 'book my doctor visit' }));
    await vi.waitFor(() => expect(desktop.received.join()).toContain('doctor visit'));
    // Round-trip on the stranger's socket, so anything wrongly sent has arrived.
    stranger.ws.send(JSON.stringify({ type: 'companion:ping' }));
    await vi.waitFor(() => expect(stranger.received.join()).toContain('companion:pong'));
    expect(stranger.received.join()).not.toContain('doctor visit');

    const lateStranger = await signIn('eve');
    expect(lateStranger.received.join()).not.toContain('doctor visit');
  });
});
