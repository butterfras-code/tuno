import { execFileSync } from 'node:child_process';
import { networkInterfaces } from 'node:os';

const DEFAULT_HOST = '127.0.0.1';
const DEFAULT_PORT = 7777;

/**
 * Returns true if `ip` is a valid IPv4 address in the Tailscale CGNAT range (100.64.0.0/10).
 */
export function isTailscaleIpv4(ip) {
  if (typeof ip !== 'string') return false;
  const parts = ip.split('.');
  if (parts.length !== 4) return false;
  const octets = [];
  for (const part of parts) {
    if (!/^(0|[1-9]\d{0,2})$/.test(part)) return false;
    const value = Number(part);
    if (value < 0 || value > 255) return false;
    octets.push(value);
  }
  return octets[0] === 100 && octets[1] >= 64 && octets[1] <= 127;
}

/**
 * Auto-detects the local Tailscale IPv4 address via `tailscale ip -4`, falling back
 * to scanning OS network interfaces for 100.64.0.0/10. Never falls back to 0.0.0.0.
 */
export function detectTailscaleIpv4({ exec = execFileSync, interfaces = networkInterfaces } = {}) {
  try {
    const out = exec('tailscale', ['ip', '-4'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 3000,
    });
    const candidates = String(out)
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(Boolean);
    const match = candidates.find(isTailscaleIpv4);
    if (match) return match;
  } catch {
    // Fall through to interface inspection when the tailscale CLI is unavailable.
  }

  const found = [];
  const all = interfaces() ?? {};
  for (const [name, addrs] of Object.entries(all)) {
    if (!Array.isArray(addrs)) continue;
    for (const addr of addrs) {
      if (!addr || addr.internal) continue;
      const isV4 = addr.family === 'IPv4' || addr.family === 4;
      if (isV4 && isTailscaleIpv4(addr.address)) {
        found.push({ name, address: addr.address });
      }
    }
  }
  if (found.length) {
    found.sort((a, b) => {
      const aPreferred = /tailscale|^ts\d/i.test(a.name) ? 0 : 1;
      const bPreferred = /tailscale|^ts\d/i.test(b.name) ? 0 : 1;
      return aPreferred - bPreferred;
    });
    return found[0].address;
  }

  throw new Error(
    'Could not detect a Tailscale IPv4 address (100.64.0.0/10). Ensure Tailscale is running or pass --host / TUNO_VERIFYD_HOST explicitly.',
  );
}

/**
 * Resolves the bind host and port with safe defaults (127.0.0.1:7777).
 * Never binds 0.0.0.0 or :: unless explicitly requested.
 */
export function resolveBindConfig({
  host,
  port,
  tailscale = false,
  env = process.env,
  detectTailscale = detectTailscaleIpv4,
} = {}) {
  const explicitHost = host !== undefined && host !== '' ? String(host).trim() : '';
  const envHost = env.TUNO_VERIFYD_HOST ? String(env.TUNO_VERIFYD_HOST).trim() : '';
  let resolvedHost;
  let usingTailscale = false;

  if (explicitHost) {
    resolvedHost = explicitHost;
  } else if (envHost) {
    resolvedHost = envHost;
  } else if (tailscale) {
    resolvedHost = detectTailscale();
    usingTailscale = true;
  } else {
    resolvedHost = DEFAULT_HOST;
  }

  const rawPort = port !== undefined && port !== null && port !== ''
    ? port
    : (env.TUNO_VERIFYD_PORT !== undefined && env.TUNO_VERIFYD_PORT !== '' ? env.TUNO_VERIFYD_PORT : DEFAULT_PORT);
  const resolvedPort = Number(rawPort);
  if (!Number.isInteger(resolvedPort) || resolvedPort < 0 || resolvedPort > 65535) {
    throw new Error(`Invalid verifyd port: ${rawPort} (expected integer 0-65535)`);
  }

  return { host: resolvedHost, port: resolvedPort, tailscale: usingTailscale };
}

/**
 * Formats an HTTP base URL, bracketing IPv6 literals.
 */
export function formatBaseUrl(host, port) {
  const h = host.includes(':') && !host.startsWith('[') ? `[${host}]` : host;
  return `http://${h}:${port}`;
}
