import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getWorkspaceState,
  createPacer,
  updatePacer,
  triggerRoutineRun,
  resolveApprovalRequest,
  createWebhookTrigger,
  processWebhookDelivery,
  saveRoutineAsDeterministicSteps,
  replaySavedStep,
  sendDirectPacerChat,
  createRoutine,
} from './workflowEngine.ts';
import {
  WORKFLOW_AGENT_OPTIONS,
  exportRoutineToMarkdown,
  parsePlaybookMarkdown,
  type WorkflowRun,
} from '../../src/data/workflowTypes.ts';
import { CORE_AGENT_PRESETS } from '../../src/data/agents.ts';
import {
  VALID_GEMINI_VOICE_NAMES,
  resolveAgentPersonaIdentity,
  resolvePacerPersonaIdentity,
} from '../../src/lib/personaIdentity.ts';

async function waitForRunSettled(
  userId: string,
  runId: string,
  timeoutMs = 8000,
): Promise<WorkflowRun> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const state = getWorkspaceState(userId);
    const run = state.runs.find((r) => r.runId === runId);
    if (run && run.status !== 'running' && run.status !== 'queued') {
      return run;
    }
    await new Promise((r) => setTimeout(r, 40));
  }
  const latest = getWorkspaceState(userId).runs.find((r) => r.runId === runId);
  throw new Error(`Run ${runId} did not settle within ${timeoutMs}ms (status=${latest?.status})`);
}

const STALE_NICKNAMES = ['Clara', 'Devon', 'Soren', 'Nora', 'Toby', 'Elena', 'Maya', 'Liam'];

test('canonical Pacer names, voices, and 3D emojis are consistent across Agents, Pacers, and all 8 starter workflows', () => {
  const userId = `test-naming-${Date.now()}`;
  const state = getWorkspaceState(userId);

  assert.equal(state.pacers.length, 5, 'Expected 5 default Pacers');
  assert.equal(state.routines.length, 8, 'Expected 8 starter workflows');

  // Verify Carol Ann matches across CORE_AGENT_PRESETS, WORKFLOW_AGENT_OPTIONS, and default Pacers
  const coreCarol = CORE_AGENT_PRESETS.find((a) => a.id === 'carol-anchor');
  const workflowCarol = WORKFLOW_AGENT_OPTIONS.find((a) => a.id === 'carol-anchor');
  const pacerCarol = state.pacers.find((p) => p.archetypeId === 'carol-anchor');
  assert.ok(coreCarol && workflowCarol && pacerCarol);

  const coreCarolId = resolveAgentPersonaIdentity({
    id: coreCarol.id,
    name: coreCarol.name,
    category: coreCarol.category,
    geminiVoice: coreCarol.geminiVoice,
  });
  const pacerCarolId = resolvePacerPersonaIdentity({
    id: pacerCarol.id,
    agentId: pacerCarol.archetypeId,
    name: pacerCarol.name,
    emoji3dId: pacerCarol.emoji3dId,
    voiceName: pacerCarol.voiceName,
  });

  assert.equal(coreCarol.name, 'Carol Ann');
  assert.equal(workflowCarol.name, 'Carol Ann');
  assert.equal(pacerCarol.name, 'Carol Ann');
  assert.equal(coreCarolId.emoji3d.id, 'radiant-star');
  assert.equal(pacerCarolId.emoji3d.id, 'radiant-star');
  assert.equal(workflowCarol.emoji3dId, 'radiant-star');
  assert.equal(coreCarolId.voice.name, 'Aoede');
  assert.equal(pacerCarolId.voice.name, 'Aoede');

  // Verify every default Pacer has unique name, valid voice, valid 3D emoji, and isolated Cloud VM
  const pacerById = new Map(state.pacers.map((p) => [p.id, p]));
  const vmIds = new Set<string>();
  const pacerNames = new Set<string>();

  for (const pacer of state.pacers) {
    assert.ok(!pacerNames.has(pacer.name), `Duplicate Pacer name ${pacer.name}`);
    pacerNames.add(pacer.name);
    assert.ok(!vmIds.has(pacer.cloudComputer.instanceId), `Duplicate VM ID ${pacer.cloudComputer.instanceId}`);
    vmIds.add(pacer.cloudComputer.instanceId);
    assert.equal(pacer.cloudComputer.paymentAccessBlocked, true, 'Pacer must have zero payment access');
    assert.ok(pacer.voiceName && VALID_GEMINI_VOICE_NAMES.has(pacer.voiceName));
    assert.ok(pacer.emoji3dId && pacer.emoji3dId.length > 0);
  }

  // Every starter workflow must link cleanly to a real Pacer with matching canonical name/voice/emoji
  for (const routine of state.routines) {
    assert.ok(routine.pacerId, `Routine "${routine.name}" missing pacerId`);
    const linked = pacerById.get(routine.pacerId!);
    assert.ok(linked, `Routine "${routine.name}" links to unknown pacerId ${routine.pacerId}`);
    assert.equal(routine.pacerName, linked.name, `Routine "${routine.name}" pacerName mismatch`);
    assert.equal(routine.pacerVoiceName, linked.voiceName, `Routine "${routine.name}" pacerVoiceName mismatch`);
    assert.equal(routine.pacerEmoji3dId, linked.emoji3dId, `Routine "${routine.name}" pacerEmoji3dId mismatch`);

    for (const stale of STALE_NICKNAMES) {
      assert.ok(
        !routine.pacerName?.includes(stale),
        `Routine "${routine.name}" still contains stale nickname "${stale}"`,
      );
    }
  }
});

test('renaming or updating a Pacer automatically propagates name, voice, and 3D emoji to linked routines', () => {
  const userId = `test-sync-${Date.now()}`;
  const stateBefore = getWorkspaceState(userId);
  const keeper = stateBefore.pacers.find((p) => p.archetypeId === 'keeper');
  assert.ok(keeper);

  const updated = updatePacer(userId, keeper.id, {
    name: 'Keeper Prime',
    voiceName: 'Gacrux',
    emoji3dId: 'mythic-spark',
  });
  assert.ok(updated);
  assert.equal(updated.name, 'Keeper Prime');

  const stateAfter = getWorkspaceState(userId);
  const keeperRoutines = stateAfter.routines.filter((r) => r.pacerId === keeper.id);
  assert.ok(keeperRoutines.length >= 2, 'Expected Keeper to own multiple starter workflows');
  for (const rt of keeperRoutines) {
    assert.equal(rt.pacerName, 'Keeper Prime');
    assert.equal(rt.pacerVoiceName, 'Gacrux');
    assert.equal(rt.pacerEmoji3dId, 'mythic-spark');
  }
});

test('every single starter workflow executes end-to-end without crashing, including approval allow/deny gates', async () => {
  const userId = `test-exec-all-${Date.now()}`;
  const initialState = getWorkspaceState(userId);

  for (const routine of initialState.routines) {
    const started = await triggerRoutineRun(userId, routine.id, {
      trigger: 'manual',
      skipPreCheck: true,
    });
    assert.ok(started, `Failed to start routine "${routine.name}"`);
    assert.equal(started.pacerId, routine.pacerId);
    assert.equal(started.pacerName, routine.pacerName);
    assert.ok(started.cloudComputerInstanceId, `Run for "${routine.name}" missing cloudComputerInstanceId`);

    let settled = await waitForRunSettled(userId, started.runId);

    // If the routine pauses at an approval or payment handoff gate, approve and verify clean completion
    let guard = 0;
    while (settled.status === 'waiting' && guard < 4) {
      guard += 1;
      const pending = getWorkspaceState(userId).approvals.find(
        (a) => a.runId === settled.runId && a.status === 'pending',
      );
      assert.ok(pending, `Run "${routine.name}" waiting without pending approval record`);
      await resolveApprovalRequest(userId, pending.requestId, 'allow', 'Verified by automated workflow test');
      settled = await waitForRunSettled(userId, started.runId);
    }

    assert.equal(
      settled.status,
      'completed',
      `Routine "${routine.name}" ended with status=${settled.status} (error=${settled.error || 'none'})`,
    );
    assert.ok(
      settled.stepResults.every((s) => s.status === 'completed' || s.status === 'skipped'),
      `Routine "${routine.name}" had incomplete steps`,
    );
  }

  // Also test approval DENY resets the Pacer VM cleanly back to standby
  const gatedRoutine = initialState.routines.find((r) =>
    r.steps.some((s) => s.type === 'approval_gate'),
  );
  assert.ok(gatedRoutine, 'Expected a routine with approval_gate');
  const denyRun = await triggerRoutineRun(userId, gatedRoutine.id, { trigger: 'manual', skipPreCheck: true });
  assert.ok(denyRun);
  const paused = await waitForRunSettled(userId, denyRun.runId);
  assert.equal(paused.status, 'waiting');

  const pendingDeny = getWorkspaceState(userId).approvals.find(
    (a) => a.runId === paused.runId && a.status === 'pending',
  );
  assert.ok(pendingDeny);
  await resolveApprovalRequest(userId, pendingDeny.requestId, 'deny', 'Not authorized');
  const afterDenyState = getWorkspaceState(userId);
  const deniedRun = afterDenyState.runs.find((r) => r.runId === paused.runId);
  assert.equal(deniedRun?.status, 'cancelled');
  const gatedPacer = afterDenyState.pacers.find((p) => p.id === gatedRoutine.pacerId);
  assert.equal(gatedPacer?.cloudComputer.status, 'standby');
  assert.equal(gatedPacer?.cloudComputer.activeTask, undefined);
});

test('webhooks, idempotency deduplication, deterministic saved-step replay, and Markdown playbook round-trip work consistently', async () => {
  const userId = `test-hooks-md-${Date.now()}`;
  const state = getWorkspaceState(userId);
  const zeroAiRoutine = state.routines.find((r) => r.name.includes('Zero-AI'));
  const actionRoutine = state.routines.find((r) => r.steps.some((s) => s.type === 'pacer_skill'));
  assert.ok(zeroAiRoutine && actionRoutine);

  // Webhook trigger + idempotency deduplication
  const wh = createWebhookTrigger(userId, {
    name: 'CI Status Hook',
    source: 'GitHub',
    routineId: zeroAiRoutine.id,
    eventTypes: ['deployment.ready'],
  });
  assert.ok(wh);
  const delivery1 = await processWebhookDelivery({
    webhookId: wh.id,
    authenticatedUserId: userId,
    isSimulation: true,
    eventType: 'deployment.ready',
    deliveryId: 'deliv-1001',
    payload: { sha: 'abc123' },
  });
  assert.equal(delivery1.httpStatus, 202);
  assert.equal(delivery1.attempt.status, 'accepted');
  assert.ok(delivery1.run);
  await waitForRunSettled(userId, delivery1.run.runId);

  const delivery2 = await processWebhookDelivery({
    webhookId: wh.id,
    authenticatedUserId: userId,
    isSimulation: true,
    eventType: 'deployment.ready',
    deliveryId: 'deliv-1001',
    payload: { sha: 'abc123' },
  });
  assert.equal(delivery2.attempt.status, 'duplicate');

  // Saved deterministic step replay populates pacerId, pacerName, and cloudComputerInstanceId
  const saved = saveRoutineAsDeterministicSteps(userId, {
    routineId: zeroAiRoutine.id,
    phrase: 'check site deterministically',
  });
  assert.ok(saved);
  const replay = await replaySavedStep(userId, saved.id);
  assert.ok(replay);
  assert.equal(replay.deterministicReplay, true);
  assert.equal(replay.pacerId, zeroAiRoutine.pacerId);
  assert.equal(replay.pacerName, zeroAiRoutine.pacerName);
  assert.ok(replay.cloudComputerInstanceId);
  const settledReplay = await waitForRunSettled(userId, replay.runId);
  assert.equal(settledReplay.status, 'completed');
  assert.equal(settledReplay.aiCallsCount, 0);

  // Markdown export & re-import round-trip preserves Pacer identity + pacer_skill metadata
  const markdown = exportRoutineToMarkdown(actionRoutine);
  const parsed = parsePlaybookMarkdown(markdown);
  assert.equal(parsed.name, actionRoutine.name);
  assert.equal(parsed.pacerId, actionRoutine.pacerId);
  assert.equal(parsed.pacerName, actionRoutine.pacerName);
  assert.equal(parsed.pacerVoiceName, actionRoutine.pacerVoiceName);
  assert.equal(parsed.pacerEmoji3dId, actionRoutine.pacerEmoji3dId);
  assert.equal(parsed.steps?.length, actionRoutine.steps.length);

  const imported = createRoutine(userId, { ...parsed, enabled: false });
  assert.equal(imported.pacerName, actionRoutine.pacerName);
  const importedSkillStep = imported.steps.find((s) => s.type === 'pacer_skill');
  const origSkillStep = actionRoutine.steps.find((s) => s.type === 'pacer_skill');
  assert.equal(importedSkillStep?.skillId, origSkillStep?.skillId);
  assert.equal(importedSkillStep?.serviceId, origSkillStep?.serviceId);
});

test('every individual Pacer (all 5 defaults + custom Pacer) can be directly communicated with from Phone Remote with payment redaction', async () => {
  const userId = `test-phone-direct-${Date.now()}`;
  const customPacer = createPacer(userId, {
    name: 'Atlas',
    role: 'Travel & Dispatch Concierge',
    archetypeId: 'keeper',
    voiceName: 'Zubenelgenubi',
    emoji3dId: 'mythic-spark',
    region: 'us-west1',
  });

  const state = getWorkspaceState(userId);
  assert.equal(state.pacers.length, 6, 'Expected 5 default Pacers + 1 custom Pacer');

  for (const pacer of state.pacers) {
    const result = await sendDirectPacerChat(
      userId,
      pacer.id,
      `Hey ${pacer.name}, quick status check from my Phone Remote. Never store card 4111-2222-3333-4444.`,
      'phone',
    );
    assert.ok(result, `Direct chat failed for Pacer ${pacer.name}`);
    assert.equal(result.userMessage.source, 'phone');
    assert.equal(result.pacerReply.source, 'phone');
    assert.equal(result.pacerReply.pacerId, pacer.id);
    assert.equal(result.pacerReply.pacerName, pacer.name);
    assert.equal(result.pacerReply.pacerVoiceName, pacer.voiceName);
    assert.equal(result.pacerReply.pacerEmoji3dId, pacer.emoji3dId);
    assert.ok(result.pacerReply.content.length > 10);
    assert.ok(
      !result.userMessage.content.includes('4111-2222-3333-4444'),
      'Payment card digits must be redacted in stored direct Pacer messages',
    );
    assert.ok(result.userMessage.content.includes('[PAYMENT-BLOCKED-HANDOFF-REQUIRED]'));
  }

  // Verify persisted pacerChats map contains threads for every single Pacer
  const finalState = getWorkspaceState(userId);
  assert.ok(finalState.pacerChats[customPacer.id]?.length === 2);
  for (const pacer of finalState.pacers) {
    const thread = finalState.pacerChats[pacer.id];
    assert.equal(thread?.length, 2, `Expected 2 messages in pacerChats for ${pacer.name}`);
  }
});
