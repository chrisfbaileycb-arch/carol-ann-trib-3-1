import net from 'node:net';
import type { BrowserContext } from 'playwright';
import { createHostAllowCheck } from './ssrfGuard.ts';

/**
 * Pin Chromium's DNS resolution for the guarded top-level hostname to the IP
 * addresses the SSRF guard already vetted. Without this, Chromium would
 * resolve the hostname independently and a DNS-rebinding record (public IP to
 * the guard, restricted IP to Chromium) or a short-TTL flip could bypass the
 * guard. The URL, Host header, and TLS SNI are unchanged — only resolution is
 * remapped — so HTTPS certificate validation still works.
 *
 * Known residual: this pins only the attacker-controlled top-level URL.
 * Subresource hosts a page loads (<img>, fetch, etc.) are still re-resolved
 * by Chromium and screened (not pinned) by the route interception below.
 * Fully closing that needs per-host pinning of every subresource
 * (fetch-and-fulfill in the route handler, or a controlled forward proxy) —
 * tracked as follow-up work, not claimed as solved here.
 */
export function buildPinnedLaunchArgs(hostname: string, addresses: string[]): string[] {
  const pinned = addresses.find((a) => net.isIP(a) === 4) ?? addresses[0];
  const pinRepl = net.isIP(pinned) === 6 ? `[${pinned}]` : pinned;
  return [`--host-resolver-rules=MAP ${hostname} ${pinRepl}`];
}

/** Screen every request a page makes, including redirects and subresources. */
export async function blockRestrictedHosts(context: BrowserContext): Promise<void> {
  const isHostAllowed = createHostAllowCheck();
  await context.route('**/*', async (route) => {
    try {
      const target = new URL(route.request().url());
      if (await isHostAllowed(target.hostname)) {
        await route.continue();
      } else {
        await route.abort('blockedbyclient');
      }
    } catch {
      await route.abort('blockedbyclient');
    }
  });
}
