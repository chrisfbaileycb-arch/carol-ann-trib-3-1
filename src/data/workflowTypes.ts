export type WorkflowStepType =
  | 'http_check'
  | 'browser_extract'
  | 'ai_reasoning'
  | 'approval_gate'
  | 'agent_handoff'
  | 'phone_call'
  | 'pacer_skill'
  | 'deliver_brief'
  | 'webhook_notify';

export type WorkflowAccessMode = 'read-and-draft' | 'supervised-approval';
export type WorkflowDeliveryMode = 'brief' | 'chat';
export type WorkflowTargetMode = 'bot' | 'room-goal';
export type WorkflowPreCheckMode = 'none' | 'url_changed';

export type CloudComputerStatus = 'standby' | 'booting' | 'running' | 'sleeping';
export type CloudComputerRegion = 'us-east5' | 'us-west1' | 'us-central1' | 'europe-west1' | 'asia-northeast1';

export interface PacerCloudComputer {
  instanceId: string;
  region: CloudComputerRegion;
  vcpu: number;
  memoryGb: number;
  status: CloudComputerStatus;
  isolatedContextId: string;
  browserSessionIsolated: boolean;
  paymentAccessBlocked: true;
  activeTask?: string;
  bootedAt?: string;
  lastActivityAt?: string;
  workspaceFiles: Array<{ name: string; updatedAt: string; preview: string }>;
  consoleLog: Array<{ timestamp: string; level: 'info' | 'warn' | 'action'; message: string }>;
}

export type PacerAutonomyMode = 'draft_only' | 'ask_approval' | 'autonomous_defined';
export type PacerPlanTier = 'starter' | 'pro' | 'enterprise';
export type PacerConnectionPermission =
  | 'off'
  | 'read_only'
  | 'draft_only'
  | 'ask_approval'
  | 'authorized';

export interface PacerServiceDefinition {
  id: string;
  name: string;
  group: 'core' | 'google' | 'custom_systems';
  description: string;
  minPlan: PacerPlanTier;
  /** Payments & checkout always require explicit human approval / handoff gate */
  requiresHumanPaymentGate?: boolean;
  defaultPermission: PacerConnectionPermission;
}

export interface PacerSkillDefinition {
  id: string;
  name: string;
  category:
    | 'research'
    | 'communication'
    | 'scheduling'
    | 'operations'
    | 'documents'
    | 'records'
    | 'commerce';
  summary: string;
  outcomeDeliverable: string;
  requiredServices: string[];
  minPlan: PacerPlanTier;
  hardToReverse?: boolean;
  requiresPaymentHandoff?: boolean;
  sampleInstruction: string;
}

export interface PacerProfile {
  id: string;
  /** Custom user-assigned Pacer name (global default, overridable per workflow) */
  name: string;
  /** Underlying specialist archetype */
  archetypeId: string;
  role: string;
  /** Action Pacer job ownership & concrete outcome mandate */
  ownedJob: string;
  /** Persistent domain knowledge, SOPs & memory injected into this Pacer */
  knowledgeNotes: string;
  personaInstructions: string;
  /** Autonomy boundary: draft-only, ask before acting, or handle defined work independently */
  autonomyMode: PacerAutonomyMode;
  /** Always pause before hard-to-reverse actions (external sends, deletions, bookings, charges) */
  askBeforeIrreversible: boolean;
  /** Escalate to operator when missing context or needing human judgment */
  escalateOnAmbiguity: boolean;
  /** Proactively surface next steps, risks, and follow-ups */
  proactiveMode: boolean;
  /** Plan tier controlling connection & skill availability */
  planTier: PacerPlanTier;
  /** Enabled Pacer Action Skill IDs */
  skillIds: string[];
  /** Per-service permissioned connections */
  connections: Record<string, PacerConnectionPermission>;
  /** Assigned Gemini voice name for direct voice communication */
  voiceName?: string;
  /** Optional speaking style guidance for Gemini TTS */
  voiceStyle?: string;
  /** Sculpted 3D Emoji avatar preset ID */
  emoji3dId?: string;
  cloudComputer: PacerCloudComputer;
  createdAt: string;
  updatedAt: string;
}

export interface PacerChatMessage {
  id: string;
  routineId: string;
  pacerId: string;
  pacerName: string;
  pacerVoiceName?: string;
  pacerEmoji3dId?: string;
  role: 'user' | 'pacer';
  content: string;
  createdAt: string;
  cloudComputerInstanceId?: string;
  source?: 'desktop' | 'phone';
}

export type BusinessCallCategory =
  | 'restaurant_reservation'
  | 'hair_salon'
  | 'spa_wellness'
  | 'home_auto_service'
  | 'medical_dental'
  | 'local_shop';

export interface BusinessPhoneCallRecord {
  callId: string;
  routineId?: string;
  runId?: string;
  pacerId: string;
  pacerName: string;
  cloudComputerInstanceId: string;
  category: BusinessCallCategory;
  businessName: string;
  phoneNumber: string;
  objective: string;
  partyOrServiceDetails?: string;
  preferredWindow?: string;
  /** Strictly enforced: Pacers NEVER have access to payment methods or cards */
  paymentAccessBlocked: true;
  /** When the business requests a deposit, card hold, or payment, call pauses for human handoff */
  requiresPaymentHandoff: boolean;
  paymentHandoffAmount?: string;
  paymentHandoffReason?: string;
  paymentApprovalRequestId?: string;
  mode: 'live_twilio' | 'rehearsal_preview';
  twilioCallSid?: string;
  status:
    | 'dialing'
    | 'in_progress'
    | 'awaiting_payment_handoff'
    | 'completed'
    | 'handoff_declined'
    | 'failed';
  script: string;
  transcript: Array<{ speaker: 'pacer' | 'business' | 'system'; text: string; timestamp: string }>;
  outcomeSummary?: string;
  createdAt: string;
  updatedAt: string;
}

export type WorkflowSchedule =
  | { kind: 'manual' }
  | { kind: 'once'; runAt: string }
  | { kind: 'interval'; everyMinutes: number }
  | { kind: 'daily'; hour: number; minute: number; timezone: string }
  | { kind: 'cron'; expression: string; timezone: string }
  | { kind: 'event'; webhookId?: string; eventHint?: string };

export interface WorkflowStep {
  id: string;
  name: string;
  type: WorkflowStepType;
  /** Target URL for http_check, browser_extract, or webhook_notify */
  url?: string;
  /** Optional CSS selector for browser_extract */
  selector?: string;
  /** Optional substring to check in http_check */
  matchText?: string;
  /** Prompt / instruction for ai_reasoning, agent_handoff, or deliver_brief */
  prompt?: string;
  /** Target Pacer ID for agent_handoff */
  agentId?: string;
  /** Question or confirmation prompt for approval_gate */
  approvalPrompt?: string;
  /** Risk classification for approval_gate */
  riskLevel?: 'low' | 'medium' | 'high';
  /** Fields for phone_call step */
  businessName?: string;
  phoneNumber?: string;
  callCategory?: BusinessCallCategory;
  callObjective?: string;
  requiresPaymentHandoff?: boolean;
  /** Fields for pacer_skill (Action Pacer skill execution) step */
  skillId?: string;
  serviceId?: string;
  actionAutonomyOverride?: PacerAutonomyMode;
  irreversibleAction?: boolean;
  recipientOrTarget?: string;
  estimatedAmount?: string;
  /** If true, failure in this step does not abort subsequent steps */
  continueOnError?: boolean;
}

export interface WorkflowRoutine {
  id: string;
  name: string;
  description: string;
  prompt: string;
  /** Pacer archetype / ID assigned to execute this workflow */
  botId: string;
  /** Specific custom name given to the Pacer inside this workflow */
  pacerName?: string;
  /** Optional workflow-specific Pacer voice override */
  pacerVoiceName?: string;
  /** Optional workflow-specific Pacer 3D Emoji override */
  pacerEmoji3dId?: string;
  /** Linked Pacer ID whose isolated Cloud Computer executes this workflow */
  pacerId?: string;
  botIds: string[];
  target: WorkflowTargetMode;
  access: WorkflowAccessMode;
  delivery: WorkflowDeliveryMode;
  enabled: boolean;
  schedule: WorkflowSchedule;
  preCheck: {
    mode: WorkflowPreCheckMode;
    url?: string;
    lastHash?: string;
  };
  steps: WorkflowStep[];
  createdAt: string;
  updatedAt: string;
  lastRunAt?: string;
  nextRunAt?: string;
  lastOutcome?: WorkflowRunStatus;
}

export type WorkflowRunTrigger = 'manual' | 'schedule' | 'webhook' | 'wait' | 'saved_step';

export type WorkflowRunStatus =
  | 'queued'
  | 'running'
  | 'waiting'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'quiet';

export interface WorkflowStepResult {
  stepId: string;
  stepName: string;
  type: WorkflowStepType;
  status: 'pending' | 'running' | 'waiting' | 'completed' | 'failed' | 'skipped';
  startedAt?: string;
  completedAt?: string;
  durationMs?: number;
  usedAi?: boolean;
  cloudComputerInstanceId?: string;
  output?: string;
  error?: string;
  meta?: Record<string, unknown>;
}

export interface WorkflowApprovalRequest {
  requestId: string;
  runId: string;
  routineId: string;
  routineName: string;
  stepId: string;
  /** Distinguishes standard approval gates, mandatory payment handoffs, and human judgment escalations */
  kind?: 'standard' | 'payment_handoff' | 'escalation';
  callId?: string;
  businessName?: string;
  phoneNumber?: string;
  requestedAmount?: string;
  title: string;
  subtitle: string;
  toolLabel: string;
  riskLevel: 'low' | 'medium' | 'high';
  options: Array<{ id: string; label: string }>;
  status: 'pending' | 'approved' | 'denied';
  answer?: string;
  requestedAt: string;
  resolvedAt?: string;
}

export interface WorkflowRun {
  runId: string;
  routineId: string;
  routineName: string;
  botId: string;
  pacerId?: string;
  pacerName?: string;
  cloudComputerInstanceId?: string;
  trigger: WorkflowRunTrigger;
  triggerDetail?: string;
  status: WorkflowRunStatus;
  deterministicReplay?: boolean;
  aiCallsCount: number;
  startedAt: string;
  completedAt?: string;
  stepResults: WorkflowStepResult[];
  pendingApproval?: WorkflowApprovalRequest;
  summary?: string;
  error?: string;
  briefEntryId?: string;
}

export interface WebhookTrigger {
  id: string;
  name: string;
  recipeId?: string;
  source: string;
  routineId: string;
  routineName: string;
  eventTypes: string[];
  /** Nested dot-path exact/substring filters, e.g. { "pull_request.base.ref": "main" } */
  payloadFilter: Record<string, string>;
  maxPendingRuns: number;
  enabled: boolean;
  secretMasked: string;
  /** Full secret only exposed once upon creation or via explicit reveal in UI */
  secretToken?: string;
  deliveryCount: number;
  lastDeliveredAt?: string;
  verificationSample?: {
    receivedAt: string;
    eventType: string;
    payloadPreview: string;
  };
  createdAt: string;
}

export interface WebhookAttempt {
  id: string;
  webhookId: string;
  webhookName: string;
  eventType: string;
  deliveryId?: string;
  status: 'accepted' | 'ignored' | 'duplicate' | 'rejected' | 'rate_limited';
  reason: string;
  runId?: string;
  payloadPreview: string;
  receivedAt: string;
}

export type WaitWatcherKind = 'url_contains' | 'url_missing' | 'run_completed' | 'schedule_deadline';

export interface WaitWatcher {
  id: string;
  label: string;
  kind: WaitWatcherKind;
  url?: string;
  text?: string;
  targetRoutineId?: string;
  targetRunId?: string;
  deadlineAt?: string;
  thenRoutineId?: string;
  thenPrompt?: string;
  status: 'active' | 'fired' | 'expired' | 'cancelled';
  checksCount: number;
  lastCheckedAt?: string;
  nextCheckAt?: string;
  expiresAt: string;
  firedAt?: string;
  lastDetail?: string;
  createdAt: string;
}

export interface SavedStepRecipe {
  id: string;
  phrase: string;
  name: string;
  sourceRoutineId: string;
  botId: string;
  steps: WorkflowStep[];
  runCount: number;
  lastReplayedAt?: string;
  createdAt: string;
}

export interface BriefItem {
  id: string;
  runId: string;
  routineId: string;
  routineName: string;
  botId: string;
  pacerName?: string;
  trigger: WorkflowRunTrigger;
  summary: string;
  createdAt: string;
  read: boolean;
}

export interface TriggerRecipe {
  id: string;
  source: string;
  title: string;
  description: string;
  eventTypes: string[];
  defaultPayloadFilter: Record<string, string>;
  sampleEventType: string;
  samplePayload: Record<string, unknown>;
  suggestedPrompt: string;
}

export interface WorkflowWorkspaceState {
  pacers: PacerProfile[];
  routines: WorkflowRoutine[];
  runs: WorkflowRun[];
  approvals: WorkflowApprovalRequest[];
  webhooks: WebhookTrigger[];
  webhookAttempts: WebhookAttempt[];
  waits: WaitWatcher[];
  savedSteps: SavedStepRecipe[];
  briefs: BriefItem[];
  phoneCalls: BusinessPhoneCallRecord[];
  routineChats: Record<string, PacerChatMessage[]>;
  pacerChats: Record<string, PacerChatMessage[]>;
  geminiConfigured: boolean;
  telephonyConfigured: boolean;
}

export type WorkflowSSEEvent =
  | { type: 'snapshot'; state: WorkflowWorkspaceState }
  | { type: 'run.updated'; run: WorkflowRun }
  | { type: 'approval.requested'; approval: WorkflowApprovalRequest }
  | { type: 'approval.resolved'; approval: WorkflowApprovalRequest }
  | { type: 'wait.updated'; wait: WaitWatcher }
  | { type: 'webhook.attempt'; attempt: WebhookAttempt }
  | { type: 'brief.added'; brief: BriefItem }
  | { type: 'pacer.updated'; pacer: PacerProfile }
  | { type: 'call.updated'; call: BusinessPhoneCallRecord }
  | { type: 'chat.message'; message: PacerChatMessage }
  | { type: 'pacer.chat.message'; message: PacerChatMessage }
  | { type: 'state.changed'; reason: string }
  | { type: 'heartbeat'; timestamp: string };

export const WORKFLOW_AGENT_OPTIONS = [
  { id: 'carol-anchor', name: 'Carol Ann', role: 'Executive Action Pacer', voiceName: 'Aoede', emoji3dId: 'radiant-star' },
  { id: 'archivist', name: 'Archivist', role: 'Research & Knowledge Pacer', voiceName: 'Kore', emoji3dId: 'owl-archivist' },
  { id: 'muse', name: 'Muse', role: 'Communications & Document Pacer', voiceName: 'Puck', emoji3dId: 'muse-palette' },
  { id: 'keeper', name: 'Keeper', role: 'Vendor, Schedule & Ops Pacer', voiceName: 'Charon', emoji3dId: 'keeper-shield' },
  { id: 'coach', name: 'Coach', role: 'Proactive Accountability Pacer', voiceName: 'Fenrir', emoji3dId: 'coach-bolt' },
  { id: 'scout', name: 'Scout', role: 'Local Finds & Website Pacer', voiceName: 'Zephyr', emoji3dId: 'compass-scout' },
] as const;

export const PACER_SERVICE_CONNECTIONS: PacerServiceDefinition[] = [
  {
    id: 'gmail',
    name: 'Gmail',
    group: 'google',
    description: 'Read threads, retrieve attachments, draft replies, and send permissioned emails.',
    minPlan: 'starter',
    defaultPermission: 'draft_only',
  },
  {
    id: 'google-calendar',
    name: 'Google Calendar',
    group: 'google',
    description: 'Inspect availability, resolve conflicts, hold slots, and manage schedule invites.',
    minPlan: 'starter',
    defaultPermission: 'ask_approval',
  },
  {
    id: 'google-drive',
    name: 'Google Drive',
    group: 'google',
    description: 'Retrieve documents, organize folders, and author briefs, specs, and proposals.',
    minPlan: 'starter',
    defaultPermission: 'authorized',
  },
  {
    id: 'email-generic',
    name: 'Email (IMAP / SMTP)',
    group: 'core',
    description: 'Cross-provider email inbox triage, vendor threads, and structured follow-ups.',
    minPlan: 'starter',
    defaultPermission: 'draft_only',
  },
  {
    id: 'slack',
    name: 'Slack',
    group: 'core',
    description: 'Monitor channels, draft team updates, and escalate decisions to people.',
    minPlan: 'starter',
    defaultPermission: 'ask_approval',
  },
  {
    id: 'web-browser',
    name: 'Web & Cloud Browser',
    group: 'core',
    description: 'Isolated Playwright browser research, portal checks, and structured extraction.',
    minPlan: 'starter',
    defaultPermission: 'authorized',
  },
  {
    id: 'phone-sms',
    name: 'Phone & SMS',
    group: 'core',
    description: 'Outbound local business calls and text updates with zero direct payment access.',
    minPlan: 'starter',
    defaultPermission: 'ask_approval',
  },
  {
    id: 'crm',
    name: 'CRM (HubSpot / Salesforce)',
    group: 'custom_systems',
    description: 'Update contacts, log call notes, advance deal stages, and track customer tasks.',
    minPlan: 'pro',
    defaultPermission: 'ask_approval',
  },
  {
    id: 'cloud-storage',
    name: 'Cloud Storage (Drive / S3 / Dropbox)',
    group: 'custom_systems',
    description: 'Archive receipts, vendor quotes, contracts, and generated deliverables.',
    minPlan: 'pro',
    defaultPermission: 'authorized',
  },
  {
    id: 'forms',
    name: 'Forms & Intake (Typeform / Tally)',
    group: 'custom_systems',
    description: 'Process form submissions, pre-fill intake records, and trigger follow-up workflows.',
    minPlan: 'pro',
    defaultPermission: 'authorized',
  },
  {
    id: 'payments',
    name: 'Payments & Authorized Checkout',
    group: 'custom_systems',
    description: 'Prepare bookings, invoices, or purchases with mandatory human Payment Handoff approval before any charge.',
    minPlan: 'pro',
    requiresHumanPaymentGate: true,
    defaultPermission: 'ask_approval',
  },
  {
    id: 'internal-tools',
    name: 'Internal Tools & Custom APIs / MCP',
    group: 'custom_systems',
    description: 'Connect custom Pacers to internal back-office APIs, databases, and private MCP servers.',
    minPlan: 'enterprise',
    defaultPermission: 'ask_approval',
  },
];

export const PACER_ACTION_SKILLS: PacerSkillDefinition[] = [
  {
    id: 'pacer-research-retrieval',
    name: 'Research & Information Retrieval',
    category: 'research',
    summary: 'Gather, verify, and synthesize facts across the web, Google Drive, email history, and connected knowledge bases.',
    outcomeDeliverable: 'Cited research dossier saved to the Pacer Cloud Computer & Daily Brief',
    requiredServices: ['web-browser', 'google-drive'],
    minPlan: 'starter',
    hardToReverse: false,
    sampleInstruction: 'Research 3 independent local vendors, compare turnaround and pricing, and summarize trade-offs.',
  },
  {
    id: 'pacer-email-text-comms',
    name: 'Email, Text & Slack Communication',
    category: 'communication',
    summary: 'Draft or send tailored emails (Gmail/SMTP), text updates (SMS), and Slack escalations using your voice and memory.',
    outcomeDeliverable: 'Ready-to-send draft or approved outbound message log',
    requiredServices: ['gmail', 'slack', 'phone-sms'],
    minPlan: 'starter',
    hardToReverse: true,
    sampleInstruction: 'Draft a warm, concise follow-up email to the client confirming timeline and open questions.',
  },
  {
    id: 'pacer-phone-concierge',
    name: 'Outbound Phone & Vendor Calling',
    category: 'communication',
    summary: 'Call restaurants, hair salons, clinics, or local shops to check availability—always pausing at a Payment Handoff Gate if payment is requested.',
    outcomeDeliverable: 'Verified availability summary & call transcript',
    requiredServices: ['phone-sms'],
    minPlan: 'starter',
    hardToReverse: true,
    requiresPaymentHandoff: true,
    sampleInstruction: 'Call the local business to verify open appointment slots and report back before committing.',
  },
  {
    id: 'pacer-schedule-calendar',
    name: 'Schedule & Calendar Management',
    category: 'scheduling',
    summary: 'Find conflict-free windows across Google Calendar, propose holds, reschedule meetings, and protect focus blocks.',
    outcomeDeliverable: 'Conflict-free calendar proposal or updated schedule block',
    requiredServices: ['google-calendar'],
    minPlan: 'starter',
    hardToReverse: false,
    sampleInstruction: 'Find two 45-minute open windows next week that avoid school pickup and deep-work blocks.',
  },
  {
    id: 'pacer-vendor-coordination',
    name: 'Vendor & Partner Coordination',
    category: 'operations',
    summary: 'Coordinate quotes, delivery windows, follow-ups, and multi-party schedules across email, phone, and Slack.',
    outcomeDeliverable: 'Side-by-side vendor status matrix with recommended next action',
    requiredServices: ['gmail', 'phone-sms', 'slack'],
    minPlan: 'starter',
    hardToReverse: true,
    sampleInstruction: 'Compare contractor availability and quotes, flag missing insurance/lead-time info, and draft confirmation.',
  },
  {
    id: 'pacer-document-authoring',
    name: 'Document & Deliverable Creation',
    category: 'documents',
    summary: 'Create structured memos, proposals, SOPs, and meeting briefs in Google Drive and isolated Pacer storage.',
    outcomeDeliverable: 'Formatted Markdown/Drive deliverable artifact',
    requiredServices: ['google-drive', 'cloud-storage'],
    minPlan: 'starter',
    hardToReverse: false,
    sampleInstruction: 'Author a crisp 1-page vendor onboarding checklist and executive summary document.',
  },
  {
    id: 'pacer-record-updates',
    name: 'CRM, Forms & Record Updates',
    category: 'records',
    summary: 'Update CRM deals/contacts, reconcile intake form submissions, and sync structured fields to internal tools.',
    outcomeDeliverable: 'Structured record diff & synced update receipt',
    requiredServices: ['crm', 'forms', 'internal-tools'],
    minPlan: 'pro',
    hardToReverse: true,
    sampleInstruction: 'Prepare CRM contact and stage updates from the latest intake form and pause for sign-off.',
  },
  {
    id: 'pacer-authorized-booking',
    name: 'Authorized Bookings & Purchases',
    category: 'commerce',
    summary: 'Stage bookings, reservations, or vendor orders end-to-end and route final payment authorization through a mandatory Payment Handoff Approval Gate.',
    outcomeDeliverable: 'Verified booking/purchase packet awaiting explicit human authorization',
    requiredServices: ['payments', 'web-browser'],
    minPlan: 'pro',
    hardToReverse: true,
    requiresPaymentHandoff: true,
    sampleInstruction: 'Verify item specs, total price, and cancellation policy, then pause at the Payment Handoff Gate for authorization.',
  },
];

export const WORKFLOW_TRIGGER_RECIPES: TriggerRecipe[] = [
  {
    id: 'github-pr-opened',
    source: 'GitHub',
    title: 'Pull Request Opened or Updated',
    description: 'Triggers when a PR is opened or synced on a watched repository, ready for AI risk review and approval.',
    eventTypes: ['pull_request.opened', 'pull_request.synchronize'],
    defaultPayloadFilter: { 'pull_request.base.ref': 'main' },
    sampleEventType: 'pull_request.opened',
    samplePayload: {
      action: 'opened',
      repository: { full_name: 'sovereign-studio/carol-ann-os' },
      pull_request: {
        number: 142,
        title: 'Add webhook signature verification and rate-limit queue',
        user: { login: 'alex-dev' },
        base: { ref: 'main' },
        head: { ref: 'feat/webhook-hardening' },
        changed_files: 6,
      },
    },
    suggestedPrompt: 'Review this pull request payload for security regressions, breaking API contracts, and test coverage gaps. Produce a concise brief.',
  },
  {
    id: 'github-pr-merged',
    source: 'GitHub',
    title: 'Pull Request Merged',
    description: 'Fires when a PR merges into production to draft release notes and update your executive brief.',
    eventTypes: ['pull_request.closed'],
    defaultPayloadFilter: { 'pull_request.merged': 'true' },
    sampleEventType: 'pull_request.closed',
    samplePayload: {
      action: 'closed',
      repository: { full_name: 'sovereign-studio/carol-ann-os' },
      pull_request: {
        number: 142,
        merged: true,
        title: 'Release Q4 automation workflows',
        user: { login: 'alex-dev' },
        base: { ref: 'main' },
      },
    },
    suggestedPrompt: 'Draft plain-language release highlights and verify whether any downstream stakeholder brief is needed.',
  },
  {
    id: 'github-issue-triage',
    source: 'GitHub',
    title: 'Issue Triage',
    description: 'Classifies newly filed GitHub issues by urgency, proposes next steps, and flags blockers.',
    eventTypes: ['issues.opened'],
    defaultPayloadFilter: {},
    sampleEventType: 'issues.opened',
    samplePayload: {
      action: 'opened',
      repository: { full_name: 'sovereign-studio/carol-ann-os' },
      issue: {
        number: 89,
        title: 'Mobile Safari reconnects slowly after sleep',
        user: { login: 'maya-ops' },
        labels: [{ name: 'bug' }],
      },
    },
    suggestedPrompt: 'Triage this incoming issue, assess severity, and suggest an owner and reproduction checklist.',
  },
  {
    id: 'slack-mention',
    source: 'Slack',
    title: 'Slack Mention & Escalation',
    description: 'Captures team mentions from Slack webhooks and turns them into tracked executive drafts.',
    eventTypes: ['app_mention', 'message.channels'],
    defaultPayloadFilter: {},
    sampleEventType: 'app_mention',
    samplePayload: {
      type: 'app_mention',
      channel: '#ops-desk',
      user: 'jordan',
      text: '@carol-ann Can we summarize the artisan supplier quotes before 3pm?',
    },
    suggestedPrompt: 'Summarize the Slack mention, extract concrete deliverables, and draft a crisp reply for review.',
  },
  {
    id: 'commerce-order',
    source: 'Commerce',
    title: 'Order / Invoice Event',
    description: 'Monitors storefront orders or payment webhooks and routes high-value events through an approval gate.',
    eventTypes: ['order.created', 'invoice.paid'],
    defaultPayloadFilter: {},
    sampleEventType: 'order.created',
    samplePayload: {
      event: 'order.created',
      order_id: 'ORD-4092',
      merchant: 'Anatolian Leather Guild',
      amount_usd: 185,
      customer_tier: 'VIP',
      items: ['Full-grain hand-stitched belt', 'Brass buckle kit'],
    },
    suggestedPrompt: 'Inspect the order event, verify fulfillment priority, and draft an executive status note.',
  },
  {
    id: 'custom-webhook',
    source: 'Custom HTTP',
    title: 'Custom JSON Webhook',
    description: 'Accepts any authenticated JSON POST event with dot-path filtering and replay protection.',
    eventTypes: ['custom.event'],
    defaultPayloadFilter: {},
    sampleEventType: 'custom.event',
    samplePayload: {
      event: 'custom.event',
      source: 'external-monitor',
      severity: 'info',
      summary: 'Weekly inventory feed refreshed with 14 independent artisans.',
    },
    suggestedPrompt: 'Analyze the incoming JSON event and add the key takeaway to the Daily Brief.',
  },
];

export interface WorkflowTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  routine: Omit<WorkflowRoutine, 'id' | 'createdAt' | 'updatedAt'>;
}

export const WORKFLOW_STARTER_TEMPLATES: WorkflowTemplate[] = [
  {
    id: 'tpl-morning-web-watch',
    name: 'Morning Web & Status Brief',
    category: 'Scheduled Intelligence',
    description: 'Deterministic HTTP pre-check skips AI on quiet days; when content changes, extracts page text, synthesizes with Gemini, and posts to your Daily Brief.',
    routine: {
      name: 'Morning Web & Status Brief',
      description: 'Checks a public status/news page on weekdays, skips AI if unchanged, and summarizes updates into the Daily Brief.',
      prompt: 'Summarize the key changes and highlights from the fetched page in 3 calm, actionable bullet points.',
      botId: 'carol-anchor',
      pacerId: 'carol-anchor',
      pacerName: 'Carol Ann',
      botIds: ['carol-anchor'],
      target: 'bot',
      access: 'read-and-draft',
      delivery: 'brief',
      enabled: false,
      schedule: { kind: 'cron', expression: '0 8 * * 1-5', timezone: 'America/Los_Angeles' },
      preCheck: { mode: 'url_changed', url: 'https://example.com' },
      steps: [
        {
          id: 'step_http_1',
          name: 'Fetch Target Page (0-AI Pre-Check)',
          type: 'http_check',
          url: 'https://example.com',
        },
        {
          id: 'step_ai_1',
          name: 'Synthesize Executive Highlights',
          type: 'ai_reasoning',
          prompt: 'Summarize the fetched page content into a calm 3-bullet executive update highlighting what matters today.',
        },
        {
          id: 'step_brief_1',
          name: 'Deliver to Daily Brief',
          type: 'deliver_brief',
        },
      ],
    },
  },
  {
    id: 'tpl-pr-security-gate',
    name: 'Webhook PR Risk Review + Approval Gate',
    category: 'Event-Driven + Supervised',
    description: 'Triggered by GitHub PR webhooks. Archivist evaluates risk with AI, pauses at a Permission Broker Approval Card for your Allow/Deny sign-off, then files the brief.',
    routine: {
      name: 'Webhook PR Risk Review + Approval Gate',
      description: 'Reviews incoming webhook payloads, pauses for your inline sign-off, and records the approved brief.',
      prompt: 'Audit the incoming webhook payload for security, operational risk, and concrete follow-up actions.',
      botId: 'archivist',
      pacerId: 'archivist',
      pacerName: 'Archivist',
      botIds: ['archivist'],
      target: 'bot',
      access: 'supervised-approval',
      delivery: 'brief',
      enabled: true,
      schedule: { kind: 'event', eventHint: 'pull_request.opened' },
      preCheck: { mode: 'none' },
      steps: [
        {
          id: 'step_pr_ai',
          name: 'Analyze Webhook Payload',
          type: 'ai_reasoning',
          prompt: 'Inspect the webhook payload for security risks, scope impact, and recommended next action. Keep it crisp.',
        },
        {
          id: 'step_pr_gate',
          name: 'Operator Approval Gate',
          type: 'approval_gate',
          approvalPrompt: 'Review the risk assessment above. Approve posting the final sign-off note to your Daily Brief?',
          riskLevel: 'medium',
        },
        {
          id: 'step_pr_brief',
          name: 'Publish Approved Brief',
          type: 'deliver_brief',
        },
      ],
    },
  },
  {
    id: 'tpl-multi-agent-room',
    name: 'Multi-Pacer Research & Editorial Handoff',
    category: 'Room Coordination',
    description: 'Coordinates a shared goal led by Muse across Archivist (research synthesis) and Muse (executive prose) before delivering a polished brief.',
    routine: {
      name: 'Multi-Pacer Research & Editorial Handoff',
      description: 'Shared multi-Pacer handoff: Archivist gathers structured insights and Muse refines executive copy before delivering the brief.',
      prompt: 'Prepare a sovereign independent-merchant spotlight brief comparing craft quality, durability, and direct-to-maker value.',
      botId: 'muse',
      pacerId: 'muse',
      pacerName: 'Muse',
      botIds: ['muse', 'archivist', 'carol-anchor'],
      target: 'room-goal',
      access: 'read-and-draft',
      delivery: 'brief',
      enabled: false,
      schedule: { kind: 'manual' },
      preCheck: { mode: 'none' },
      steps: [
        {
          id: 'step_room_archivist',
          name: 'Archivist Research Pass',
          type: 'agent_handoff',
          agentId: 'archivist',
          prompt: 'Outline the 3 strongest objective evaluation criteria for selecting an independent artisan workshop over mass-market retail.',
        },
        {
          id: 'step_room_muse',
          name: 'Muse Editorial Polish',
          type: 'agent_handoff',
          agentId: 'muse',
          prompt: 'Refine the Archivist notes into an executive-ready brief paragraph with warm, grounded clarity.',
        },
        {
          id: 'step_room_brief',
          name: 'Post to Daily Brief',
          type: 'deliver_brief',
        },
      ],
    },
  },
  {
    id: 'tpl-browser-dom-extract',
    name: 'Headless Browser DOM Capture & Digest',
    category: 'Cloud Browser Automation',
    description: 'Launches the SSRF-guarded server Playwright runner on Archivist’s Cloud Computer to capture rendered page text and produce a concise executive digest.',
    routine: {
      name: 'Headless Browser DOM Capture & Digest',
      description: 'Uses cloud Playwright extraction with host pinning to read a rendered webpage and summarize it.',
      prompt: 'Extract the main announcement or headline from the rendered page and note any action items.',
      botId: 'archivist',
      pacerId: 'archivist',
      pacerName: 'Archivist',
      botIds: ['archivist'],
      target: 'bot',
      access: 'read-and-draft',
      delivery: 'brief',
      enabled: false,
      schedule: { kind: 'daily', hour: 9, minute: 0, timezone: 'America/Los_Angeles' },
      preCheck: { mode: 'none' },
      steps: [
        {
          id: 'step_browser_1',
          name: 'Cloud Browser Extract',
          type: 'browser_extract',
          url: 'https://example.com',
          selector: 'body',
        },
        {
          id: 'step_browser_ai',
          name: 'Digest Captured DOM',
          type: 'ai_reasoning',
          prompt: 'Summarize the captured browser text concisely and identify any deadlines or items requiring attention.',
        },
        {
          id: 'step_browser_brief',
          name: 'Save to Daily Brief',
          type: 'deliver_brief',
        },
      ],
    },
  },
  {
    id: 'tpl-zero-ai-health',
    name: 'Zero-AI Deterministic Site Check',
    category: 'Saved Steps / 0-AI',
    description: 'Pure deterministic HTTP check run by Coach with keyword verification and zero AI token cost. Great for converting into a one-click Saved Step.',
    routine: {
      name: 'Zero-AI Deterministic Site Check',
      description: 'Verifies an HTTPS endpoint responds 200 OK and contains expected text with zero AI calls.',
      prompt: 'Deterministic endpoint health verification.',
      botId: 'coach',
      pacerId: 'coach',
      pacerName: 'Coach',
      botIds: ['coach'],
      target: 'bot',
      access: 'read-and-draft',
      delivery: 'brief',
      enabled: false,
      schedule: { kind: 'interval', everyMinutes: 60 },
      preCheck: { mode: 'none' },
      steps: [
        {
          id: 'step_zero_http',
          name: 'Verify Endpoint Availability',
          type: 'http_check',
          url: 'https://example.com',
          matchText: 'Example Domain',
        },
        {
          id: 'step_zero_brief',
          name: 'Log Verification Receipt',
          type: 'deliver_brief',
        },
      ],
    },
  },
  {
    id: 'tpl-local-business-caller',
    name: 'Local Business Availability & Reservation Caller',
    category: 'Phone Concierge (No Payment Access)',
    description: 'Keeper calls a restaurant or hair salon on your behalf to check real-time availability. Pacers have zero payment access—any card hold or deposit pauses at a mandatory Payment Handoff Gate.',
    routine: {
      name: 'Local Business Availability & Reservation Caller',
      description: 'Calls local restaurants or salons for open slots; routes any deposit or payment request to you via a Payment Handoff Approval Gate.',
      prompt: 'Call the business politely on the user behalf to verify reservation or appointment openings. Never access or share payment info—trigger payment handoff if a card is required.',
      botId: 'keeper',
      pacerId: 'keeper',
      pacerName: 'Keeper',
      botIds: ['keeper'],
      target: 'bot',
      access: 'supervised-approval',
      delivery: 'brief',
      enabled: false,
      schedule: { kind: 'manual' },
      preCheck: { mode: 'none' },
      steps: [
        {
          id: 'step_call_biz',
          name: 'Call Restaurant for Table Availability',
          type: 'phone_call',
          callCategory: 'restaurant_reservation',
          businessName: 'Osteria Verbena',
          phoneNumber: '+14155550199',
          callObjective: 'Check dinner table availability for 2 guests tonight between 7:00 PM and 8:00 PM (patio preferred). Do not provide any payment details—request a human handoff if a card hold is needed.',
          requiresPaymentHandoff: true,
        },
        {
          id: 'step_call_brief',
          name: 'Deliver Availability Summary to Brief',
          type: 'deliver_brief',
        },
      ],
    },
  },
  {
    id: 'tpl-action-pacer-vendor-ops',
    name: 'Action Pacer: Vendor Coordination & Proposal Pack',
    category: 'Action Pacer Outcome',
    description: 'Keeper researches options, drafts vendor outreach across Gmail/Slack, creates a structured comparison doc, and asks for approval before sending.',
    routine: {
      name: 'Action Pacer: Vendor Coordination & Proposal Pack',
      description: 'End-to-end vendor coordination combining research, document creation, and supervised email outreach.',
      prompt: 'Own the vendor coordination job: research options, create a clean comparison document, and draft permissioned vendor outreach.',
      botId: 'keeper',
      pacerId: 'keeper',
      pacerName: 'Keeper',
      botIds: ['keeper'],
      target: 'bot',
      access: 'supervised-approval',
      delivery: 'brief',
      enabled: false,
      schedule: { kind: 'manual' },
      preCheck: { mode: 'none' },
      steps: [
        {
          id: 'step_ap_research',
          name: 'Research & Retrieve Vendor Context',
          type: 'pacer_skill',
          skillId: 'pacer-research-retrieval',
          serviceId: 'web-browser',
          prompt: 'Research independent craft and local service options, pricing tiers, and turnaround windows.',
          irreversibleAction: false,
        },
        {
          id: 'step_ap_doc',
          name: 'Create Vendor Comparison Document',
          type: 'pacer_skill',
          skillId: 'pacer-document-authoring',
          serviceId: 'google-drive',
          prompt: 'Produce a crisp vendor comparison memo with pros, cons, estimated cost, and recommended choice.',
          irreversibleAction: false,
        },
        {
          id: 'step_ap_email',
          name: 'Draft & Approve Vendor Email Outreach',
          type: 'pacer_skill',
          skillId: 'pacer-email-text-comms',
          serviceId: 'gmail',
          recipientOrTarget: 'vendor-desk@example.com',
          prompt: 'Draft a clear inquiry confirming timeline, availability, and quote details. Ask for operator approval before sending.',
          irreversibleAction: true,
        },
        {
          id: 'step_ap_brief',
          name: 'Deliver Outcome to Daily Brief',
          type: 'deliver_brief',
        },
      ],
    },
  },
  {
    id: 'tpl-action-pacer-booking-crm',
    name: 'Action Pacer: Schedule, CRM Update & Authorized Booking',
    category: 'Action Pacer Outcome',
    description: 'Carol Ann checks calendar windows, prepares CRM record updates, and stages a booking/purchase behind a mandatory Payment Handoff Authorization Gate.',
    routine: {
      name: 'Action Pacer: Schedule, CRM Update & Authorized Booking',
      description: 'Coordinates Google Calendar availability, updates CRM records, and pauses for human payment authorization.',
      prompt: 'Coordinate calendar slot, stage CRM update, and prepare authorized booking packet with mandatory payment handoff.',
      botId: 'carol-anchor',
      pacerId: 'carol-anchor',
      pacerName: 'Carol Ann',
      botIds: ['carol-anchor'],
      target: 'bot',
      access: 'supervised-approval',
      delivery: 'brief',
      enabled: false,
      schedule: { kind: 'manual' },
      preCheck: { mode: 'none' },
      steps: [
        {
          id: 'step_bk_cal',
          name: 'Check Calendar & Propose Windows',
          type: 'pacer_skill',
          skillId: 'pacer-schedule-calendar',
          serviceId: 'google-calendar',
          prompt: 'Propose 2 conflict-free time windows respecting deep-work blocks and travel buffers.',
          irreversibleAction: false,
        },
        {
          id: 'step_bk_crm',
          name: 'Prepare CRM & Intake Record Update',
          type: 'pacer_skill',
          skillId: 'pacer-record-updates',
          serviceId: 'crm',
          recipientOrTarget: 'CRM Deal / Client Record',
          prompt: 'Prepare structured field updates for the client record and flag any missing context.',
          irreversibleAction: true,
        },
        {
          id: 'step_bk_pay',
          name: 'Stage Authorized Booking (Payment Handoff)',
          type: 'pacer_skill',
          skillId: 'pacer-authorized-booking',
          serviceId: 'payments',
          recipientOrTarget: 'Verified Vendor Checkout',
          estimatedAmount: '$145.00',
          prompt: 'Prepare final booking details, cancellation policy, and total quote for human authorization.',
          irreversibleAction: true,
          requiresPaymentHandoff: true,
        },
        {
          id: 'step_bk_brief',
          name: 'File Outcome Brief',
          type: 'deliver_brief',
        },
      ],
    },
  },
];

/**
 * Portable .md Playbook Export (OpenMausBot format):
 * YAML frontmatter + Markdown instructions & steps.
 * Strictly strips credentials, secrets, webhook tokens, and runtime transcripts.
 */
export function exportRoutineToMarkdown(routine: WorkflowRoutine): string {
  const scheduleSummary =
    routine.schedule.kind === 'cron'
      ? `cron: "${routine.schedule.expression}"\ntimezone: "${routine.schedule.timezone}"`
      : routine.schedule.kind === 'daily'
      ? `daily: "${String(routine.schedule.hour).padStart(2, '0')}:${String(routine.schedule.minute).padStart(2, '0')}"\ntimezone: "${routine.schedule.timezone}"`
      : routine.schedule.kind === 'interval'
      ? `interval_minutes: ${routine.schedule.everyMinutes}`
      : routine.schedule.kind === 'event'
      ? `event: "${routine.schedule.eventHint || 'webhook'}"`
      : `manual: true`;

  const stepLines = routine.steps
    .map((s, idx) => {
      const details: string[] = [];
      if (s.url) details.push(`url: ${s.url}`);
      if (s.selector) details.push(`selector: ${s.selector}`);
      if (s.matchText) details.push(`match: ${s.matchText}`);
      if (s.agentId) details.push(`agent: ${s.agentId}`);
      if (s.riskLevel) details.push(`risk: ${s.riskLevel}`);
      if (s.approvalPrompt) details.push(`approval: ${s.approvalPrompt}`);
      if (s.businessName) details.push(`business: ${s.businessName}`);
      if (s.phoneNumber) details.push(`phone: ${s.phoneNumber}`);
      if (s.callCategory) details.push(`call_category: ${s.callCategory}`);
      if (s.callObjective) details.push(`objective: ${s.callObjective}`);
      if (s.skillId) details.push(`skill_id: ${s.skillId}`);
      if (s.serviceId) details.push(`service_id: ${s.serviceId}`);
      if (s.recipientOrTarget) details.push(`recipient: ${s.recipientOrTarget}`);
      if (s.estimatedAmount) details.push(`estimated_amount: ${s.estimatedAmount}`);
      if (s.requiresPaymentHandoff) details.push(`payment_handoff: true`);
      if (s.irreversibleAction) details.push(`irreversible: true`);
      if (s.prompt) details.push(`prompt: ${s.prompt}`);
      return `${idx + 1}. [${s.type}] ${s.name}${details.length ? `\n   - ${details.join('\n   - ')}` : ''}`;
    })
    .join('\n');

  const safeName = routine.name.replace(/"/g, "'");
  const safeDesc = routine.description.replace(/"/g, "'");

  return [
    '---',
    `name: "${safeName}"`,
    `description: "${safeDesc}"`,
    `bot: "${routine.botId}"`,
    routine.pacerId ? `pacer_id: "${routine.pacerId}"` : null,
    routine.pacerName ? `pacer_name: "${routine.pacerName.replace(/"/g, "'")}"` : null,
    routine.pacerVoiceName ? `pacer_voice: "${routine.pacerVoiceName}"` : null,
    routine.pacerEmoji3dId ? `pacer_emoji3d: "${routine.pacerEmoji3dId}"` : null,
    `target: "${routine.target}"`,
    `access: "${routine.access}"`,
    `delivery: "${routine.delivery}"`,
    `schedule_kind: "${routine.schedule.kind}"`,
    scheduleSummary,
    `pre_check: "${routine.preCheck.mode}"`,
    routine.preCheck.url ? `pre_check_url: "${routine.preCheck.url}"` : null,
    '---',
    '',
    `# ${routine.name}`,
    '',
    routine.prompt || routine.description,
    '',
    '## Steps',
    stepLines || '1. [ai_reasoning] Execute routine instructions',
    '',
  ]
    .filter((line) => line !== null)
    .join('\n');
}

export interface ParsedPlaybookResult {
  name: string;
  description: string;
  prompt: string;
  botId: string;
  pacerId?: string;
  pacerName?: string;
  pacerVoiceName?: string;
  pacerEmoji3dId?: string;
  target: WorkflowTargetMode;
  access: WorkflowAccessMode;
  delivery: WorkflowDeliveryMode;
  schedule: WorkflowSchedule;
  preCheck: { mode: WorkflowPreCheckMode; url?: string };
  steps: WorkflowStep[];
}

export function parsePlaybookMarkdown(markdown: string): ParsedPlaybookResult {
  const raw = String(markdown || '').trim();
  const frontmatterMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  const meta: Record<string, string> = {};
  let body = raw;

  if (frontmatterMatch) {
    const fmLines = frontmatterMatch[1].split(/\r?\n/);
    for (const line of fmLines) {
      const m = line.match(/^([a-zA-Z0-9_-]+):\s*(.+)$/);
      if (m) {
        meta[m[1].trim()] = m[2].trim().replace(/^["']|["']$/g, '');
      }
    }
    body = frontmatterMatch[2].trim();
  }

  const name = meta.name || body.match(/^#\s+(.+)$/m)?.[1]?.trim() || 'Imported Playbook Routine';
  const description = meta.description || 'Imported from portable Markdown playbook (paused on arrival).';
  const botId = WORKFLOW_AGENT_OPTIONS.some((a) => a.id === meta.bot) ? meta.bot : 'carol-anchor';
  const target: WorkflowTargetMode = meta.target === 'room-goal' ? 'room-goal' : 'bot';
  const access: WorkflowAccessMode =
    meta.access === 'supervised-approval' ? 'supervised-approval' : 'read-and-draft';
  const delivery: WorkflowDeliveryMode = meta.delivery === 'chat' ? 'chat' : 'brief';

  let schedule: WorkflowSchedule = { kind: 'manual' };
  const tz = meta.timezone || 'America/Los_Angeles';
  if (meta.schedule_kind === 'cron' && meta.cron) {
    schedule = { kind: 'cron', expression: meta.cron, timezone: tz };
  } else if (meta.schedule_kind === 'daily' && meta.daily) {
    const [hStr, mStr] = meta.daily.split(':');
    schedule = {
      kind: 'daily',
      hour: Math.min(23, Math.max(0, Number(hStr) || 9)),
      minute: Math.min(59, Math.max(0, Number(mStr) || 0)),
      timezone: tz,
    };
  } else if (meta.schedule_kind === 'interval' && meta.interval_minutes) {
    schedule = { kind: 'interval', everyMinutes: Math.max(5, Number(meta.interval_minutes) || 60) };
  } else if (meta.schedule_kind === 'event') {
    schedule = { kind: 'event', eventHint: meta.event || 'custom.event' };
  }

  const preCheck: { mode: WorkflowPreCheckMode; url?: string } =
    meta.pre_check === 'url_changed' && meta.pre_check_url
      ? { mode: 'url_changed', url: meta.pre_check_url }
      : { mode: 'none' };

  const validStepTypes: WorkflowStepType[] = [
    'http_check',
    'browser_extract',
    'ai_reasoning',
    'approval_gate',
    'agent_handoff',
    'phone_call',
    'pacer_skill',
    'deliver_brief',
    'webhook_notify',
  ];

  const stepsSection = body.split(/^##\s+Steps\s*$/im)[1] || '';
  const promptBody = body
    .split(/^##\s+Steps\s*$/im)[0]
    .replace(/^#\s+.+$/m, '')
    .trim();

  const steps: WorkflowStep[] = [];
  if (stepsSection) {
    const blocks = stepsSection.trim().split(/\r?\n(?=\d+\.\s)/);
    blocks.forEach((block, i) => {
      const lines = block.trim().split(/\r?\n/);
      const header = lines[0]?.match(/^\d+\.\s+\[([a-z_]+)\]\s+(.+)$/i);
      if (!header) return;
      const candidateType = header[1].toLowerCase() as WorkflowStepType;
      const stepType: WorkflowStepType = validStepTypes.includes(candidateType)
        ? candidateType
        : 'ai_reasoning';
      const step: WorkflowStep = {
        id: `imp_step_${Date.now()}_${i}`,
        name: header[2].trim(),
        type: stepType,
      };
      for (const sub of lines.slice(1)) {
        const kv = sub.trim().match(/^-\s+([a-z_]+):\s*(.+)$/i);
        if (!kv) continue;
        const k = kv[1].toLowerCase();
        const v = kv[2].trim();
        if (k === 'url') step.url = v;
        if (k === 'selector') step.selector = v;
        if (k === 'match') step.matchText = v;
        if (k === 'agent') step.agentId = v;
        if (k === 'risk' && (v === 'low' || v === 'medium' || v === 'high')) step.riskLevel = v;
        if (k === 'approval') step.approvalPrompt = v;
        if (k === 'business') step.businessName = v;
        if (k === 'phone') step.phoneNumber = v;
        if (k === 'call_category') step.callCategory = v as BusinessCallCategory;
        if (k === 'objective') step.callObjective = v;
        if (k === 'skill_id') step.skillId = v;
        if (k === 'service_id') step.serviceId = v;
        if (k === 'recipient') step.recipientOrTarget = v;
        if (k === 'estimated_amount') step.estimatedAmount = v;
        if (k === 'payment_handoff') step.requiresPaymentHandoff = v.toLowerCase() === 'true';
        if (k === 'irreversible') step.irreversibleAction = v.toLowerCase() === 'true';
        if (k === 'prompt') step.prompt = v;
      }
      steps.push(step);
    });
  }

  if (steps.length === 0) {
    steps.push(
      {
        id: `imp_step_${Date.now()}_0`,
        name: 'AI Synthesis',
        type: 'ai_reasoning',
        prompt: promptBody || description,
      },
      {
        id: `imp_step_${Date.now()}_1`,
        name: 'Deliver to Daily Brief',
        type: 'deliver_brief',
      },
    );
  }

  return {
    name,
    description,
    prompt: promptBody || description,
    botId,
    pacerId: meta.pacer_id || undefined,
    pacerName: meta.pacer_name || undefined,
    pacerVoiceName: meta.pacer_voice || undefined,
    pacerEmoji3dId: meta.pacer_emoji3d || undefined,
    target,
    access,
    delivery,
    schedule,
    preCheck,
    steps,
  };
}
