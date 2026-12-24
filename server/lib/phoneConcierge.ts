import crypto from 'node:crypto';
import { getGenAI } from './inference.ts';
import type { BusinessCallCategory } from '../../src/data/workflowTypes.ts';

export function isTelephonyConfigured(): boolean {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID?.trim() &&
      process.env.TWILIO_AUTH_TOKEN?.trim() &&
      process.env.TWILIO_PHONE_NUMBER?.trim(),
  );
}

/**
 * Checks Twilio's X-Twilio-Signature: base64 HMAC-SHA1, keyed by the auth
 * token, of the public URL followed by the POST params sorted by name.
 * Fails closed when Twilio or PUBLIC_BASE_URL is not configured, because no
 * genuine callback can exist then.
 */
export function isValidTwilioRequest(
  originalUrl: string,
  params: Record<string, unknown>,
  signature: string | undefined,
): boolean {
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const publicBase = process.env.PUBLIC_BASE_URL?.trim().replace(/\/$/, '');
  if (!authToken || !publicBase || !signature) return false;

  const signed = Object.keys(params)
    .sort()
    .reduce((acc, key) => acc + key + String(params[key]), publicBase + originalUrl);
  const expected = crypto.createHmac('sha1', authToken).update(signed, 'utf8').digest();
  const provided = Buffer.from(signature, 'base64');
  return provided.length === expected.length && crypto.timingSafeEqual(provided, expected);
}

/**
 * Validates and normalizes phone numbers into E.164 format (+[country][number]).
 */
export function normalizePhoneNumber(raw: string): string {
  const cleaned = String(raw || '').replace(/[\s().-]+/g, '').trim();
  const normalized = cleaned.startsWith('+') ? cleaned : cleaned.length === 10 ? `+1${cleaned}` : `+${cleaned}`;
  if (!/^\+[1-9]\d{7,14}$/.test(normalized)) {
    throw new Error('Enter a valid phone number (e.g., +14155550199 or 415-555-0199).');
  }
  return normalized;
}

/**
 * Hard server-side Payment Exclusion Guard:
 * Pacers NEVER receive, store, process, or recite credit card numbers, CVVs, or bank numbers.
 */
const CARD_NUMBER_PATTERN = /\b(?:\d[ -]*?){13,19}\b/g;
const CVV_PATTERN = /\b(?:cvv|cvc|security code)\s*[:#-]?\s*\d{3,4}\b/gi;

export function redactPaymentCredentials(text: string): { sanitized: string; redacted: boolean } {
  let redacted = false;
  let sanitized = String(text || '');
  if (CARD_NUMBER_PATTERN.test(sanitized)) {
    redacted = true;
    sanitized = sanitized.replace(CARD_NUMBER_PATTERN, '[PAYMENT-BLOCKED-HANDOFF-REQUIRED]');
  }
  if (CVV_PATTERN.test(sanitized)) {
    redacted = true;
    sanitized = sanitized.replace(CVV_PATTERN, '[PAYMENT-BLOCKED]');
  }
  return { sanitized, redacted };
}

function escapeXml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildPaymentSafeTwiml(params: {
  pacerName: string;
  businessName: string;
  script: string;
}): string {
  const { sanitized } = redactPaymentCredentials(params.script);
  const safeScript = escapeXml(sanitized.slice(0, 1200));
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<Response>',
    `  <Say voice="Polly.Joanna">${safeScript}</Say>`,
    '  <Pause length="2"/>',
    '  <Say voice="Polly.Joanna">Note: I do not have access to any payment cards or billing details. If a deposit or card hold is required, I will hand this directly to my client for personal confirmation. Thank you.</Say>',
    '</Response>',
  ].join('\n');
}

const CATEGORY_LABELS: Record<BusinessCallCategory, string> = {
  restaurant_reservation: 'restaurant reservation inquiry',
  hair_salon: 'hair salon appointment inquiry',
  spa_wellness: 'spa or wellness booking inquiry',
  home_auto_service: 'local service availability check',
  medical_dental: 'appointment availability inquiry',
  local_shop: 'local business availability check',
};

export async function draftBusinessCallScript(params: {
  pacerName: string;
  businessName: string;
  category: BusinessCallCategory;
  objective: string;
  preferredWindow?: string;
}): Promise<string> {
  const { sanitized: cleanObjective } = redactPaymentCredentials(params.objective);
  const categoryLabel = CATEGORY_LABELS[params.category] || 'availability inquiry';

  const ai = getGenAI();
  if (!ai) {
    return `Hello ${params.businessName}, my name is ${params.pacerName}, calling as an automated assistant on behalf of a client regarding a ${categoryLabel}. ${cleanObjective}${params.preferredWindow ? ` Preferred timing: ${params.preferredWindow}.` : ''} Please note I do not have access to any payment methods—if a deposit or card hold is needed, I will hand off directly to my client.`;
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You write short, polite, natural 2-3 sentence opening phone scripts for a Pacer concierge calling a local business on a client behalf. ' +
        'CRITICAL RULE: State clearly that you are calling on behalf of a client, ask concisely for availability, and NEVER include or promise payment card details. Output plain spoken text only with no quotes or stage directions.',
      input: [
        `Pacer name: ${params.pacerName}`,
        `Business: ${params.businessName}`,
        `Category: ${categoryLabel}`,
        `Client goal: ${cleanObjective}`,
        params.preferredWindow ? `Preferred window: ${params.preferredWindow}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
      store: false,
    });

    const text = (interaction.outputs || [])
      .filter((o) => o.type === 'text' && typeof o.text === 'string')
      .map((o) => (o as { type: 'text'; text: string }).text)
      .join(' ')
      .trim();

    if (text) {
      return redactPaymentCredentials(text).sanitized;
    }
  } catch (err) {
    console.warn('[PhoneConcierge] Gemini script fallback:', err instanceof Error ? err.message : err);
  }

  return `Hello ${params.businessName}, this is ${params.pacerName} calling on behalf of a client for a ${categoryLabel}. ${cleanObjective} Please let us know your closest available times. If any deposit or card hold is needed, I will pass that straight to my client.`;
}

export async function dispatchTwilioOutboundCall(params: {
  toPhoneNumber: string;
  twimlUrl?: string;
  inlineTwiml: string;
  statusCallbackUrl?: string;
}): Promise<{ sid: string; status: string }> {
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const fromNumber = process.env.TWILIO_PHONE_NUMBER?.trim();

  if (!accountSid || !authToken || !fromNumber) {
    throw new Error('Twilio telephony credentials are not configured on the server.');
  }

  const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Calls.json`;
  const form = new URLSearchParams();
  form.set('To', params.toPhoneNumber);
  form.set('From', fromNumber);
  if (params.twimlUrl) {
    form.set('Url', params.twimlUrl);
  } else {
    form.set('Twiml', params.inlineTwiml);
  }
  if (params.statusCallbackUrl) {
    form.set('StatusCallback', params.statusCallbackUrl);
    form.set('StatusCallbackMethod', 'POST');
  }

  const basicAuth = Buffer.from(`${accountSid}:${authToken}`).toString('base64');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    const resp = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    });
    const data = (await resp.json().catch(() => ({}))) as { sid?: string; status?: string; message?: string };
    if (!resp.ok || !data.sid) {
      throw new Error(data.message || `Twilio call initiation failed (HTTP ${resp.status}).`);
    }
    return { sid: data.sid, status: data.status || 'queued' };
  } finally {
    clearTimeout(timer);
  }
}
