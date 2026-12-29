import { randomUUID } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync } from 'node:fs';
import { createServer as httpServer } from 'node:http';
import { join } from 'node:path';
import { formatBaseUrl } from './network.mjs';
import { hasTraversalSequence, safeResolveWithin } from './store.mjs';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.zip': 'application/zip',
};

export function contentType(name) {
  const lower = String(name).toLowerCase();
  const dot = lower.lastIndexOf('.');
  if (dot === -1) return 'application/octet-stream';
  return MIME_TYPES[lower.slice(dot)] ?? 'application/octet-stream';
}

function escapeRegex(text) {
  return text.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
}

function compileWildcard(pattern) {
  const regex = new RegExp('^' + pattern.split('*').map(escapeRegex).join('(.*)') + '$');
  return regex;
}

/**
 * Parses Cloudflare Pages `_redirects` rules (`<from> <to> [status=301]`).
 */
export function parseRedirects(text) {
  const rules = [];
  for (const rawLine of String(text ?? '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(/\s+/);
    if (parts.length < 2) continue;
    const [from, to, rawStatus] = parts;
    const status = rawStatus && /^\d{3}$/.test(rawStatus) ? Number(rawStatus) : 301;
    const isWildcard = from.includes('*');
    rules.push({
      from,
      to,
      status,
      regex: isWildcard ? compileWildcard(from) : null,
    });
  }
  return rules;
}

export function matchRedirect(rules, pathname, search = '') {
  // Exact rules first, then wildcards in declaration order.
  for (const rule of rules) {
    if (!rule.regex && rule.from === pathname) {
      const location = search && !rule.to.includes('?') ? `${rule.to}${search}` : rule.to;
      return { status: rule.status, location };
    }
  }
  for (const rule of rules) {
    if (!rule.regex) continue;
    const match = rule.regex.exec(pathname);
    if (!match) continue;
    const target = rule.to.includes('*') ? rule.to.replace('*', match[1] ?? '') : rule.to;
    const location = search && !target.includes('?') ? `${target}${search}` : target;
    return { status: rule.status, location };
  }
  return null;
}

/**
 * Parses Cloudflare Pages `_headers` rules.
 */
export function parseHeaders(text) {
  const rules = [];
  let current = null;
  for (const rawLine of String(text ?? '').split(/\r?\n/)) {
    if (!rawLine.trim() || rawLine.trim().startsWith('#')) continue;
    if (/^\s+/.test(rawLine)) {
      if (!current) continue;
      const trimmed = rawLine.trim();
      const colon = trimmed.indexOf(':');
      if (colon <= 0) continue;
      const name = trimmed.slice(0, colon).trim();
      const value = trimmed.slice(colon + 1).trim();
      if (name) current.headers.push([name, value]);
    } else {
      const pattern = rawLine.trim();
      current = {
        pattern,
        regex: pattern.includes('*') ? compileWildcard(pattern) : null,
        headers: [],
      };
      rules.push(current);
    }
  }
  return rules;
}

export function headersForPath(rules, pathname) {
  const result = {};
  const lowerKeys = new Map();
  for (const rule of rules) {
    const matched = rule.regex ? rule.regex.test(pathname) : rule.pattern === pathname;
    if (!matched) continue;
    for (const [name, value] of rule.headers) {
      const lower = name.toLowerCase();
      if (lowerKeys.has(lower)) delete result[lowerKeys.get(lower)];
      lowerKeys.set(lower, name);
      result[name] = value;
    }
  }
  if (!lowerKeys.has('cache-control')) {
    result['Cache-Control'] = 'no-cache';
  }
  return result;
}

function escapeHtml(text) {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function buildingPageHtml(entry) {
  const sha = entry.wanted || entry.sha, failed = entry.build === 'failed';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="refresh" content="${failed ? 15 : 3}">
  <title>${failed ? 'No preview' : 'Building preview'}: ${escapeHtml(entry.branch || entry.slug)}</title>
  <style>
    body { font-family: system-ui, sans-serif; margin: 0; min-height: 100vh; display: grid; place-items: center; background: #14181f; color: #eef2f7; }
    main { max-width: 30rem; padding: 2rem; border-radius: 12px; background: #1d2430; border: 1px solid #303a4b; }
    h1 { margin: 0 0 0.5rem; font-size: 1.25rem; }
    p { margin: 0.4rem 0; color: #b7c2d2; line-height: 1.45; }
    code { font-family: ui-monospace, monospace; background: #11161d; padding: 0.1rem 0.35rem; border-radius: 4px; }
  </style>
</head>
<body>
  <main>
    <h1>${failed ? 'This version did not build' : 'Building live preview…'}</h1>
    <p>Branch: <code>${escapeHtml(entry.branch || entry.slug)}</code></p>
    ${sha ? `<p>Commit: <code>${escapeHtml(sha.slice(0, 12))}</code></p>` : ''}
    <p>${failed ? 'The dashboard has the log. This page shows the next version that builds.' : 'This page opens the preview by itself as soon as it is built.'}</p>
  </main>
</body>
</html>
`;
}

function loadConfig(dir) {
  let redirects = [];
  let headers = [];
  const redirectsPath = join(dir, '_redirects');
  if (existsSync(redirectsPath)) {
    try { redirects = parseRedirects(readFileSync(redirectsPath, 'utf8')); } catch { /* ignore */ }
  }
  const headersPath = join(dir, '_headers');
  if (existsSync(headersPath)) {
    try { headers = parseHeaders(readFileSync(headersPath, 'utf8')); } catch { /* ignore */ }
  }
  return { redirects, headers };
}

function toPublicEntry(entry) {
  return {
    slug: entry.slug,
    branch: entry.branch,
    sha: entry.sha,
    jobId: entry.jobId,
    port: entry.port,
    url: entry.url,
    status: entry.status,
    wanted: entry.wanted ?? null,
    build: entry.build ?? null,
    updatedAt: entry.updatedAt,
    lastAccessedAt: entry.lastAccessedAt,
  };
}

/**
 * Multi-port root-relative preview server hub. Each active branch slug gets its own
 * dedicated HTTP port serving the built `dist/hosted` snapshot directly at `/`.
 */
export class PreviewHub {
  #op = Promise.resolve();
  #entries = new Map();

  constructor({
    home,
    host = '127.0.0.1',
    portStart = 7801,
    portEnd = 7820,
    maxPreviews,
    onUpdate = () => {},
  } = {}) {
    if (!home) throw new Error('PreviewHub requires home directory');
    this.home = home;
    this.previewsRoot = join(home, 'previews');
    this.host = host;
    this.portStart = portStart;
    this.portEnd = portEnd;
    this.ephemeral = portStart === 0;
    const rangeSize = this.ephemeral ? 20 : Math.max(1, portEnd - portStart + 1);
    this.maxPreviews = maxPreviews ? Math.max(1, Math.min(maxPreviews, rangeSize)) : rangeSize;
    this.onUpdate = onUpdate;
    mkdirSync(this.previewsRoot, { recursive: true });
  }

  #enqueue(fn) {
    const next = this.#op.then(fn, fn);
    this.#op = next.catch(() => {});
    return next;
  }

  #usedPorts() {
    const ports = new Set();
    for (const entry of this.#entries.values()) ports.add(entry.port);
    return ports;
  }

  #createServer(entry) {
    return httpServer((req, res) => {
      try {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Method Not Allowed');
          return;
        }
        const rawUrl = String(req.url || '/');
        const queryIndex = rawUrl.indexOf('?');
        const rawPathname = queryIndex >= 0 ? rawUrl.slice(0, queryIndex) : rawUrl;
        const search = queryIndex >= 0 ? rawUrl.slice(queryIndex) : '';

        if (hasTraversalSequence(rawPathname)) {
          res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Forbidden');
          return;
        }

        let pathname;
        try {
          pathname = decodeURIComponent(rawPathname);
        } catch {
          res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Bad Request');
          return;
        }
        if (!pathname.startsWith('/')) pathname = '/' + pathname;

        entry.lastAccessedAt = Date.now();

        if (entry.status !== 'ready' || !existsSync(entry.dir)) {
          const body = buildingPageHtml(entry);
          res.writeHead(503, {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-cache',
            'Retry-After': '3',
          });
          res.end(req.method === 'HEAD' ? undefined : body);
          return;
        }

        const redirect = matchRedirect(entry.redirects, pathname, search);
        if (redirect) {
          res.writeHead(redirect.status, { Location: redirect.location, 'Cache-Control': 'no-cache' });
          res.end();
          return;
        }

        if (pathname.endsWith('/index.html')) {
          const location = pathname.slice(0, -10) + search;
          res.writeHead(308, { Location: location, 'Cache-Control': 'no-cache' });
          res.end();
          return;
        }

        const relativeName = pathname.slice(1) + (pathname.endsWith('/') ? 'index.html' : '');
        const blocked = relativeName.startsWith('_') || relativeName.split('/').some(seg => seg.startsWith('_') && (seg === '_redirects' || seg === '_headers'));
        const resolved = blocked ? null : safeResolveWithin(entry.dir, relativeName);

        let filePath = null;
        if (resolved && existsSync(resolved)) {
          const rootReal = realpathSync(entry.dir);
          const real = realpathSync(resolved);
          if (real === rootReal || real.startsWith(rootReal + '/')) {
            const stats = statSync(real);
            if (stats.isFile()) filePath = real;
          }
        }

        if (!filePath) {
          const custom404 = safeResolveWithin(entry.dir, '404.html');
          if (custom404 && existsSync(custom404)) {
            const body = readFileSync(custom404);
            res.writeHead(404, {
              ...headersForPath(entry.headers, pathname),
              'Content-Type': 'text/html; charset=utf-8',
              'Content-Length': body.length,
            });
            res.end(req.method === 'HEAD' ? undefined : body);
            return;
          }
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache' });
          res.end(req.method === 'HEAD' ? undefined : 'Not Found');
          return;
        }

        const body = readFileSync(filePath);
        const responseHeaders = {
          ...headersForPath(entry.headers, pathname),
          'Content-Type': contentType(filePath),
          'Content-Length': body.length,
        };
        res.writeHead(200, responseHeaders);
        res.end(req.method === 'HEAD' ? undefined : body);
      } catch {
        if (!res.headersSent) {
          res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        }
        res.end('Internal Server Error');
      }
    });
  }

  async #listen(server, port) {
    await new Promise((resolve, reject) => {
      const onError = err => {
        server.off('listening', onListening);
        reject(err);
      };
      const onListening = () => {
        server.off('error', onError);
        resolve();
      };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(port, this.host);
    });
  }

  async #closeServer(server) {
    if (!server) return;
    server.closeAllConnections?.();
    await new Promise(resolve => server.close(() => resolve()));
  }

  async #bindEntryServer(entry, preferredPort) {
    const server = this.#createServer(entry);
    if (this.ephemeral) {
      await this.#listen(server, 0);
      entry.server = server;
      entry.port = server.address().port;
      entry.url = `${formatBaseUrl(this.host, entry.port)}/`;
      return;
    }

    const used = this.#usedPorts();
    const candidates = [];
    if (preferredPort && preferredPort >= this.portStart && preferredPort <= this.portEnd && !used.has(preferredPort)) {
      candidates.push(preferredPort);
    }
    for (let port = this.portStart; port <= this.portEnd; port++) {
      if (!used.has(port) && port !== preferredPort) candidates.push(port);
    }

    let lastErr;
    for (const port of candidates) {
      try {
        await this.#listen(server, port);
        entry.server = server;
        entry.port = port;
        entry.url = `${formatBaseUrl(this.host, port)}/`;
        return;
      } catch (err) {
        lastErr = err;
        if (err.code !== 'EADDRINUSE') break;
      }
    }
    throw new Error(`No available preview port in ${this.portStart}-${this.portEnd}${lastErr ? `: ${lastErr.message}` : ''}`);
  }

  async #evictLru() {
    const entries = [...this.#entries.values()];
    if (!entries.length) return null;
    const nonDev = entries.filter(entry => entry.slug !== 'dev');
    const pool = nonDev.length ? nonDev : entries;
    pool.sort((a, b) => a.lastAccessedAt - b.lastAccessedAt);
    const victim = pool[0];
    this.#entries.delete(victim.slug);
    await this.#closeServer(victim.server);
    rmSync(victim.dir, { recursive: true, force: true });
    const info = toPublicEntry(victim);
    this.onUpdate('evicted', info);
    return victim.port;
  }

  reserve(slug, { branch, sha, jobId } = {}) {
    return this.#enqueue(async () => {
      const existing = this.#entries.get(slug);
      if (existing) {
        existing.lastAccessedAt = Date.now();
        if (branch && !existing.branch) existing.branch = branch;
        return toPublicEntry(existing);
      }

      let preferredPort;
      if (this.#entries.size >= this.maxPreviews) {
        preferredPort = await this.#evictLru();
      }

      const dir = join(this.previewsRoot, slug);
      const entry = {
        slug,
        branch: branch || slug,
        sha: sha || null,
        jobId: jobId || null,
        dir,
        port: 0,
        url: '',
        status: existsSync(join(dir, 'index.html')) ? 'ready' : 'building',
        updatedAt: new Date().toISOString(),
        lastAccessedAt: Date.now(),
        redirects: [],
        headers: [],
        server: null,
      };
      if (entry.status === 'ready') {
        const cfg = loadConfig(dir);
        entry.redirects = cfg.redirects;
        entry.headers = cfg.headers;
      }

      await this.#bindEntryServer(entry, preferredPort);
      this.#entries.set(slug, entry);
      const info = toPublicEntry(entry);
      this.onUpdate('updated', info);
      return info;
    });
  }

  /**
   * Names the commit that this preview should show. Until it is there, the one before stays up. From then on `publish`
   * ignores every other commit, so that a check of an older one cannot put that back.
   */
  async want(slug, { branch, sha } = {}) {
    await this.reserve(slug, { branch, sha });
    return this.#enqueue(async () => {
      const entry = this.#entries.get(slug);
      entry.wanted = sha || null;
      entry.build = !sha || (entry.status === 'ready' && entry.sha === sha) ? null : 'waiting';
      const info = toPublicEntry(entry);
      this.onUpdate('updated', info);
      return info;
    });
  }

  /** Says how the build of the wanted commit is going: 'building', 'failed', or null. */
  mark(slug, sha, build) {
    return this.#enqueue(async () => {
      const entry = this.#entries.get(slug);
      if (!entry || entry.wanted !== sha || (entry.status === 'ready' && entry.sha === sha)) return;
      entry.build = build;
      this.onUpdate('updated', toPublicEntry(entry));
    });
  }

  publish(slug, sourceHostedDir, { branch, sha, jobId } = {}) {
    return this.#enqueue(async () => {
      if (!existsSync(join(sourceHostedDir, 'index.html'))) {
        throw new Error(`Cannot publish preview for ${slug}: missing index.html in ${sourceHostedDir}`);
      }
      let entry = this.#entries.get(slug);
      if (entry?.wanted && sha && entry.wanted !== sha) return toPublicEntry(entry);
      if (!entry) {
        let preferredPort;
        if (this.#entries.size >= this.maxPreviews) {
          preferredPort = await this.#evictLru();
        }
        entry = {
          slug,
          branch: branch || slug,
          sha: sha || null,
          jobId: jobId || null,
          dir: join(this.previewsRoot, slug),
          port: 0,
          url: '',
          status: 'building',
          updatedAt: new Date().toISOString(),
          lastAccessedAt: Date.now(),
          redirects: [],
          headers: [],
          server: null,
        };
        await this.#bindEntryServer(entry, preferredPort);
        this.#entries.set(slug, entry);
      }

      const targetDir = entry.dir;
      const token = `${Date.now()}-${randomUUID().slice(0, 8)}`;
      const stagingDir = join(this.previewsRoot, `.staging-${slug}-${token}`);
      const oldDir = join(this.previewsRoot, `.old-${slug}-${token}`);

      try {
        cpSync(sourceHostedDir, stagingDir, { recursive: true });
        if (existsSync(targetDir)) renameSync(targetDir, oldDir);
        renameSync(stagingDir, targetDir);
        rmSync(oldDir, { recursive: true, force: true });
      } catch (err) {
        rmSync(stagingDir, { recursive: true, force: true });
        if (!existsSync(targetDir) && existsSync(oldDir)) {
          renameSync(oldDir, targetDir);
        }
        throw err;
      }

      const cfg = loadConfig(targetDir);
      entry.redirects = cfg.redirects;
      entry.headers = cfg.headers;
      entry.branch = branch || entry.branch;
      entry.sha = sha || entry.sha;
      entry.jobId = jobId || entry.jobId;
      entry.status = 'ready';
      entry.build = null;
      entry.updatedAt = new Date().toISOString();
      entry.lastAccessedAt = Date.now();

      const info = toPublicEntry(entry);
      this.onUpdate('updated', info);
      return info;
    });
  }

  releaseIfUnpublished(slug) {
    return this.#enqueue(async () => {
      const entry = this.#entries.get(slug);
      if (!entry || entry.status === 'ready' || entry.build) return false;
      this.#entries.delete(slug);
      await this.#closeServer(entry.server);
      const info = toPublicEntry(entry);
      this.onUpdate('evicted', info);
      return true;
    });
  }

  restore(savedPreviews = []) {
    return this.#enqueue(async () => {
      const restored = [];
      for (const saved of savedPreviews) {
        if (!saved?.slug || this.#entries.has(saved.slug)) continue;
        if (this.#entries.size >= this.maxPreviews) break;
        const dir = safeResolveWithin(this.previewsRoot, saved.slug);
        if (!dir || !existsSync(join(dir, 'index.html'))) continue;
        const cfg = loadConfig(dir);
        const entry = {
          slug: saved.slug,
          branch: saved.branch || saved.slug,
          sha: saved.sha || null,
          jobId: saved.jobId || null,
          dir,
          port: 0,
          url: '',
          status: 'ready',
          wanted: saved.wanted || null,
          build: saved.build === 'failed' ? 'failed' : null,
          updatedAt: saved.updatedAt || new Date().toISOString(),
          lastAccessedAt: saved.lastAccessedAt || Date.now(),
          redirects: cfg.redirects,
          headers: cfg.headers,
          server: null,
        };
        try {
          await this.#bindEntryServer(entry, saved.port);
          this.#entries.set(entry.slug, entry);
          restored.push(toPublicEntry(entry));
        } catch {
          // Skip previews that cannot bind a port on startup.
        }
      }
      return restored;
    });
  }

  get(slug) {
    const entry = this.#entries.get(slug);
    return entry ? toPublicEntry(entry) : null;
  }

  list() {
    return [...this.#entries.values()]
      .sort((a, b) => b.lastAccessedAt - a.lastAccessedAt)
      .map(toPublicEntry);
  }

  async closeAll() {
    const entries = [...this.#entries.values()];
    this.#entries.clear();
    await Promise.all(entries.map(entry => this.#closeServer(entry.server)));
  }
}
