// Extra pages the hub serves beside its dashboard, so a personal tool needs no process of its own. Their code lives
// outside this repository. TUNO_VERIFYD_PAGES names them, as /path=/absolute/file.mjs, separated by commas.
import { readFileSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export function parsePages(text) {
  const pages = String(text ?? '').split(',').map(item => item.trim()).filter(Boolean).map(item => {
    const at = item.indexOf('='), prefix = item.slice(0, at), file = item.slice(at + 1);
    if (at < 0 || !/^\/[a-z][a-z0-9-]*$/.test(prefix) || prefix === '/api' || !isAbsolute(file)) throw new Error(`Invalid page "${item}". Use /name=/absolute/file.mjs`);
    return { prefix, file };
  });
  if (new Set(pages.map(page => page.prefix)).size !== pages.length) throw new Error('Two pages have the same path');
  return pages;
}

const reason = error => String(error?.message ?? error).split('\n')[0];

/**
 * A page's file exports a default function that gets { prefix, repoPath } and returns { handle(req, res, pathname), title?, close? }.
 * One that cannot load says so at its own address. It never stops the hub.
 */
export async function loadPages(list, { repoPath, log = console.error } = {}) {
  return Promise.all(list.map(async ({ prefix, file }) => {
    try {
      const { default: create } = await import(pathToFileURL(file).href);
      const page = await create({ prefix, repoPath });
      if (typeof page?.handle !== 'function') throw new Error('It returned no handle function');
      return { prefix, title: page.title, handle: page.handle, close: page.close };
    } catch (error) {
      log(`Page ${prefix} did not load: ${reason(error)}`);
      return { prefix, handle(req, res) { res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('This page did not load. The hub log says why.\n'); } };
    }
  }));
}

export const pageFor = (pages, pathname) => pages.find(({ prefix }) => pathname === prefix || pathname.startsWith(`${prefix}/`)) ?? null;

const SWITCHER = fileURLToPath(new URL('./switcher.js', import.meta.url));
/** One script for the dashboard and every extra page, so the way between them is the same everywhere. */
export function switcher(pages) {
  const places = [{ href: '/', title: 'Checks' }, ...pages.map(({ prefix, title }) => ({ href: `${prefix}/`, title: String(title || prefix.slice(1)) }))];
  return readFileSync(SWITCHER, 'utf8').replace('/* places */[]', () => JSON.stringify(places));
}

export async function closePages(pages, { log = console.error } = {}) {
  for (const page of pages) {
    try { await page.close?.(); } catch (error) { log(`Page ${page.prefix} did not close cleanly: ${reason(error)}`); }
  }
}
