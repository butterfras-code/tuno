import { readFileSync } from 'node:fs';
import { createHash, X509Certificate } from 'node:crypto';
import { createServer as httpServer } from 'node:http';
import { createServer as httpsServer } from 'node:https';
import { readFile, readdir, mkdtemp, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, relative, resolve as resolvePath, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const contentType = (name) => name.endsWith('.js') ? 'text/javascript'
  : name.endsWith('.css') ? 'text/css' : name.endsWith('.png') ? 'image/png'
  : name.endsWith('.pdf') ? 'application/pdf' : name.endsWith('.webp') ? 'image/webp'
  : name.endsWith('.webmanifest') ? 'application/manifest+json' : 'text/html';
/** The build that checks use. TUNO_HOSTED names another hosted folder, such as a beta build kept beside the ordinary one. */
export const hostedFolder = () => process.env.TUNO_HOSTED ? pathToFileURL(resolvePath(process.env.TUNO_HOSTED) + sep) : new URL('../dist/hosted/', import.meta.url);
/** A build with Chromatic Tug open: CF_PAGES=1 CF_PAGES_BRANCH=dev npm run build:official. TUNO_URL uses a running site instead. */
export async function tugHost() {
  if (process.env.TUNO_URL) return { origin: new URL(process.env.TUNO_URL).origin, close: async () => {} };
  const release = JSON.parse(readFileSync(new URL('../release.json', hostedFolder()), 'utf8'));
  if (!release.chromaticTug) throw new Error('Chromatic Tug is closed in this build. Build it as beta does: CF_PAGES=1 CF_PAGES_BRANCH=dev npm run build:official');
  const host = await hostBuild(); return { origin: new URL(host.url).origin, close: () => host.close() };
}
export async function hostBuild({ tls = false } = {}) {
  const root = hostedFolder();
  // Index only build outputs. Most checks never request the large coloring PDFs.
  // A mutable deployment fixture gets a complete snapshot on first access.
  const pending = new Map(), files = new Map();
  for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const filename = join(entry.parentPath, entry.name);
    pending.set(relative(fileURLToPath(root), filename).split(sep).join('/'), filename);
  }
  function asset(name) {
    if (pending.has(name)) {
      files.set(name, readFileSync(pending.get(name)));
      pending.delete(name);
    }
    return files.get(name);
  }
  let certDirectory;
  let certificate;
  if (tls) {
    certDirectory = await mkdtemp(join(tmpdir(), 'tuno-test-tls-'));
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', join(certDirectory, 'key.pem'), '-out', join(certDirectory, 'cert.pem'), '-days', '1', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1'], { stdio: 'ignore' });
    certificate = { key: await readFile(join(certDirectory, 'key.pem')), cert: await readFile(join(certDirectory, 'cert.pem')) };
  }
  let available = true;
  let gate;
  const handler = async (request, response) => {
    await gate?.(request);
    if (!available) { response.destroy(); return; }
    const pathname = new URL(request.url, 'http://localhost').pathname;
    const redirect = asset('_redirects').toString().split('\n').map((line) => line.trim().split(/\s+/)).find(([from]) => from === pathname);
    if (redirect) { response.writeHead(Number(redirect[2]), { Location: redirect[1] }).end(); return; }
    if (pathname.endsWith('/index.html')) { response.writeHead(308, { Location: pathname.slice(0, -10) }).end(); return; }
    const name = pathname.slice(1) + (pathname.endsWith('/') ? 'index.html' : '');
    if (name.startsWith('_') || !asset(name)) { response.writeHead(404).end(); return; }
    response.writeHead(200, { 'Content-Type': contentType(name), 'Cache-Control': 'no-cache' });
    response.end(files.get(name));
  };
  const server = tls ? httpsServer(certificate, handler) : httpServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    get files() {
      for (const name of pending.keys()) asset(name);
      return files;
    },
    setAvailable(value) { available = value; },
    /** Hold chosen requests: called with each one, answered when the returned promise settles. */
    setGate(value) { gate = value; },
    certificateSpki: tls ? createHash('sha256').update(new X509Certificate(certificate.cert).publicKey.export({ type: 'spki', format: 'der' })).digest('base64') : undefined,
    url: `${tls ? 'https' : 'http'}://127.0.0.1:${server.address().port}/tune/`,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      if (certDirectory) await rm(certDirectory, { recursive: true, force: true });
    },
  };
}

/**
 * Wait until an async predicate resolves to a truthy value in the page. Playwright's own
 * waitForFunction accepts the first promise it is given, even one that resolves to false.
 */
export async function waitForAsync(page, predicate) {
  const deadline = Date.now() + 30_000;
  while (!await page.evaluate(predicate)) {
    if (Date.now() > deadline) throw new Error(`Timed out after 30 s waiting for ${predicate}`);
    await new Promise(resolve => setTimeout(resolve, 50));
  }
}

const checkForUpdate = page => page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); });
/**
 * Change the served files, then have the page look for the new version. A browser joins a new
 * check to one already in progress, so let that finish first: it may have fetched the old worker.
 */
export async function deployUpdate(page, deploy) {
  await checkForUpdate(page);
  deploy();
  await checkForUpdate(page);
}

/** Prepare a real cache online, then reopen in an offline browser context. */
export async function prepareOfflineContext(context, url) {
  const page = await context.newPage();
  await page.goto(url);
  await page.waitForFunction(() => document.querySelector('#offline-status')?.textContent === 'Offline ready');
  // That speaks for this page's app. The header saves the rest of the suite with a second worker.
  await waitForAsync(page, async () => (await navigator.serviceWorker.getRegistration('/'))?.active?.state === 'activated');
  await page.close();
  await context.setOffline(true);
}
