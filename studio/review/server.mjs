// The before-and-after guide: serves one review folder. review.mjs is the command that sets one up. See README.md.
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, readFileSync, realpathSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zip } from './zip.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.webm': 'video/webm', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.webmanifest': 'application/manifest+json', '.pdf': 'application/pdf' };
export const VERDICTS = ['accepted', 'change', 'leave'];
export const readJson = (file, fallback) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch (error) { if (error.code === 'ENOENT') return fallback; throw error; } };
export const writeJson = (file, value) => { const next = `${file}.new`; writeFileSync(next, JSON.stringify(value, null, 2) + '\n'); renameSync(next, file); };
const send = (res, status, body, type = 'application/json') => { res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); res.end(type === 'application/json' ? JSON.stringify(body) : body); };
// Only this computer or a private or Tailscale address may be named, so another website cannot point its own name here.
export const plainHost = (host = '') => /^(localhost|127\.0\.0\.1|\d{1,3}(\.\d{1,3}){3}|[\w-]+|[\w.-]+\.ts\.net)(:\d+)?$/.test(host);

function file(root, pathname) {
  let path;
  try { path = decodeURIComponent(pathname); } catch { return; }
  if (path.includes('\0')) return;
  let full = resolve(root, '.' + path);
  if (existsSync(full) && statSync(full).isDirectory()) full = join(full, 'index.html');
  if (!existsSync(full)) return;
  const base = realpathSync(root), real = realpathSync(full);
  return real.startsWith(base + sep) ? real : undefined;
}
function stream(req, res, path, cache = 'no-store') {
  const size = statSync(path).size, range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? ''), head = { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': cache, 'accept-ranges': 'bytes' };
  if (range && +range[1] < size) {
    const start = +range[1], end = Math.min(range[2] ? +range[2] : size - 1, size - 1);
    res.writeHead(206, { ...head, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': end - start + 1 });
    return createReadStream(path, { start, end }).pipe(res);
  }
  res.writeHead(200, { ...head, 'content-length': size });
  createReadStream(path).pipe(res);
}

// Browsers leave crypto.randomUUID out on plain http addresses, and Show & Tail cannot save without it.
// Offline copies are turned off here, so the apps' warning about them is hidden too.
export const SHIM = `<script>if(!crypto.randomUUID)crypto.randomUUID=()=>'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(+c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>+c/4).toString(16))</script><style>#offline-status,.dock-status{display:none!important}</style>`;
const inline = (value) => JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, '');

/** A page on the build's own address that puts the sample in its storage, then opens the real page. */
export function opener(item) {
  const seed = item.seed ?? {}, boards = seed.boards ?? [];
  return `<!doctype html><meta charset="utf-8"><title>Opening</title><body style="font:16px system-ui;padding:2rem">Opening the sample…${SHIM}<script type="module">
const boards=${inline(boards)},values=${inline(seed.localStorage ?? {})},visible=${inline(seed.visible ?? ['announcement', 'timer', 'metronome', 'tuner', 'whiteboard', 'picker', 'classroom', 'qr'])};
try{
  for(const [k,v] of Object.entries(values)) v===null?localStorage.removeItem(k):localStorage.setItem(k,typeof v==='string'?v:JSON.stringify(v));
  if(boards.length){
    const db=await new Promise((ok,no)=>{const r=indexedDB.open('tuno.board',1);r.onupgradeneeded=()=>r.result.createObjectStore('boards');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
    const tx=db.transaction('boards','readwrite'),t=tx.objectStore('boards');t.clear();
    const entries=boards.map((b,i)=>({id:'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),name:b.name}));
    boards.forEach((b,i)=>t.put({board:b.board,time:Date.now()-i*1000},entries[i].id));
    t.put({entries,visible,revision:crypto.randomUUID()},'library');
    await new Promise((ok,no)=>{tx.oncomplete=ok;tx.onabort=tx.onerror=()=>no(tx.error)});db.close();
  }
  location.replace(${inline(item.path ?? '/')});
}catch(e){document.body.textContent='The sample could not be opened: '+(e?.message??e)}
</script>`;
}

function serveBuild(folder, side, items) {
  return (req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/__review/open') {
      const item = items().find((i) => i.id === url.searchParams.get('item'));
      return item ? send(res, 200, opener(item), 'text/html; charset=utf-8') : send(res, 404, 'No such item', 'text/plain');
    }
    const root = join(folder, side);
    if (!existsSync(root)) return send(res, 404, `There is no "${side}" copy yet.`, 'text/plain');
    if (!url.pathname.endsWith('/') && existsSync(resolve(root, '.' + url.pathname, 'index.html')) && file(root, url.pathname)) { res.writeHead(301, { location: url.pathname + '/' + url.search }); return res.end(); }
    const path = file(root, url.pathname);
    if (!path) return send(res, 404, 'Not found', 'text/plain');
    // A saved offline copy would keep showing the last round.
    if (/\/(suite-sw|sw)\.js$/.test(url.pathname)) return send(res, 404, 'Not used in a review', 'text/plain');
    if (extname(path) === '.html') return send(res, 200, readFileSync(path, 'utf8').replace(/<head[^>]*>/i, (tag) => tag + SHIM), TYPES['.html']);
    stream(req, res, path, 'no-cache');
  };
}

// What a pasted picture may be, by its first bytes.
const PICTURES = [['png', (b) => b.subarray(1, 4).equals(Buffer.from('PNG'))], ['jpg', (b) => b[0] === 0xff && b[1] === 0xd8], ['gif', (b) => b.subarray(0, 4).equals(Buffer.from('GIF8'))], ['webp', (b) => b.subarray(8, 12).equals(Buffer.from('WEBP'))]];
const short = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
/** The pictures on screen, numbered in the order they are shown. */
function shotsZip(folder, item, sides) {
  const files = [];
  for (const [n, s] of (item.shots ?? []).entries()) for (const side of sides) {
    const path = s[side] && file(join(folder, 'shots'), '/' + s[side].split('/').map(encodeURIComponent).join('/'));
    if (path) files.push({ name: `${String(n + 1).padStart(2, '0')}-${[short(s.label ?? ''), side].filter(Boolean).join('-')}${extname(path)}`, data: readFileSync(path) });
  }
  return files.length ? zip(files) : undefined;
}

export function toMarkdown(review, round, folder = '') {
  const pictures = (names) => (names?.length ? ['', ...names.map((n) => `- Screenshot: ${join(folder, 'pasted', n)}`)] : []);
  const word = { accepted: 'ACCEPTED', change: 'NEEDS CHANGES', leave: 'LEAVE OUT' };
  const lines = [`# Feedback · ${review.title} · round ${review.round}`, '', `Built from: before ${review.before?.commit ?? '?'}, after ${review.after?.commit ?? '?'}`, ''];
  for (const item of review.items) {
    const said = round.items[item.id] ?? {};
    lines.push(`## ${item.id} · ${item.title}`, `**${word[said.verdict] ?? 'NOT REVIEWED YET'}**${said.carried ? ` (accepted in round ${said.carried})` : ''}`);
    for (const q of item.questions ?? []) lines.push(`- ${q.ask} → ${said.answers?.[q.id] ?? '(no answer)'}`);
    if (said.note?.trim()) lines.push('', ...said.note.trim().split('\n').map((l) => `> ${l}`));
    lines.push(...pictures(said.pictures), '');
  }
  if (round.general?.trim() || round.pictures?.length) lines.push('## Anything else', ...(round.general?.trim() ? ['', ...round.general.trim().split('\n').map((l) => `> ${l}`)] : []), ...pictures(round.pictures), '');
  return lines.join('\n');
}

export function toThread(thread, text, command = process.env.TUNO_REVIEW_T3 || join(homedir(), '.local/bin/t3')) {
  return new Promise((ok, no) => {
    const child = spawn(existsSync(command) ? command : 't3', ['thread', 'send', thread, '-'], { timeout: 60_000 });
    let err = '';
    child.stdout.resume(); child.stderr.on('data', (d) => { err += d; }); child.stdin.on('error', () => {});
    child.once('error', no); child.once('close', (code) => (code === 0 ? ok() : no(new Error(err.trim().split('\n').at(-1) || `T3 stopped with code ${code}`))));
    child.stdin.end(text);
  });
}

export function openGuide(folder, { ports, deliver = toThread }) {
  const store = join(folder, 'feedback.json');
  const review = () => {
    const r = readJson(join(folder, 'review.json'));
    if (!r || !Array.isArray(r.items) || !Number.isInteger(r.round) || r.round < 1 || new Set(r.items.map((i) => i.id)).size !== r.items.length) throw new Error('review.json needs a whole-number round and items with different ids');
    // "live": true means the class servers that review.mjs runs beside the guide.
    for (const i of r.items) if (i.live === true) i.live = Object.fromEntries(['before', 'after'].map((side) => [side, { port: ports[`class-${side}`], path: `/__review/open?item=${encodeURIComponent(i.id)}` }]));
    return r;
  };
  function load(r) {
    const all = readJson(store, { rounds: {} });
    if (!all.rounds[r.round]) {
      const items = {}, last = all.rounds[r.round - 1];
      // Accepted work stays accepted unless the builder says it changed.
      for (const item of r.items) { const old = last?.items[item.id]; if (old?.verdict === 'accepted' && !item.again) items[item.id] = { ...old, carried: old.carried ?? r.round - 1 }; }
      all.rounds[r.round] = { items, general: '', sends: [] };
      writeJson(store, all);
    }
    return all;
  }
  // Only pictures that were pasted here. An older open page sends none, which keeps what was there.
  const pasted = (names, old) => (Array.isArray(names) ? names.filter((n) => typeof n === 'string' && /^[\w-]+\.\w+$/.test(n) && existsSync(join(folder, 'pasted', n))).slice(0, 30) : old ?? []);
  let sending = false;
  async function api(req, res, path) {
    const r = review(), all = load(r), round = all.rounds[r.round];
    if (req.method === 'GET' && path === '/api/review') {
      const { thread, ...shown } = r;
      return send(res, 200, { review: { ...shown, connected: !!thread }, feedback: round, earlier: Object.fromEntries(Object.entries(all.rounds).filter(([n]) => +n < r.round)), ports });
    }
    if (req.method !== 'POST') return send(res, 405, { error: 'Not allowed' });
    // The apps under review run on other ports, so they and other websites are refused here.
    const picture = path === '/api/picture';
    if (req.headers.origin !== `http://${req.headers.host}` || !req.headers['content-type']?.startsWith(picture ? 'image/' : 'application/json')) return send(res, 403, { error: 'Only the guide can do that' });
    if (picture) {
      const parts = []; let size = 0;
      for await (const part of req) { parts.push(part); if ((size += part.length) > 20_000_000) return send(res, 413, { error: 'That picture is larger than 20 MB' }); }
      const data = Buffer.concat(parts), kind = PICTURES.find(([, is]) => is(data))?.[0];
      if (!kind) return send(res, 400, { error: 'Only PNG, JPEG, WebP and GIF pictures work here' });
      const name = `round-${r.round}-${randomUUID().slice(0, 8)}.${kind}`;
      mkdirSync(join(folder, 'pasted'), { recursive: true }); writeFileSync(join(folder, 'pasted', name), data, { flag: 'wx' });
      return send(res, 200, { name });
    }
    let text = '';
    for await (const part of req) { text += part; if (text.length > 200_000) return send(res, 413, { error: 'Too long' }); }
    const body = JSON.parse(text || '{}');
    if (body.round !== r.round) return send(res, 409, { error: 'A newer round is ready. Refresh the page.' });
    if (path === '/api/item') {
      const item = r.items.find((i) => i.id === body.id);
      if (!item || (body.verdict !== null && !VERDICTS.includes(body.verdict)) || typeof body.note !== 'string') return send(res, 400, { error: 'That did not look right' });
      const answers = {};
      for (const q of item.questions ?? []) if (typeof body.answers?.[q.id] === 'string') answers[q.id] = body.answers[q.id].slice(0, 500);
      const old = round.items[item.id], pictures = pasted(body.pictures, old?.pictures), kept = old?.carried && old.verdict === body.verdict && (old.note ?? '') === body.note && pictures.join() === (old.pictures ?? []).join();
      round.items[item.id] = { verdict: body.verdict, note: body.note.slice(0, 20_000), answers, ...(pictures.length ? { pictures } : {}), at: new Date().toISOString(), ...(kept ? { carried: old.carried } : {}) };
      writeJson(store, all);
      return send(res, 200, { ok: true });
    }
    if (path === '/api/general') { round.general = String(body.general ?? '').slice(0, 20_000); round.pictures = pasted(body.pictures, round.pictures); writeJson(store, all); return send(res, 200, { ok: true }); }
    if (path === '/api/send') {
      if (sending) return send(res, 409, { error: 'Already sending' });
      const missing = r.items.filter((i) => round.items[i.id]?.verdict === 'change' && !round.items[i.id].note?.trim() && !round.items[i.id].pictures?.length);
      if (missing.length) return send(res, 400, { error: `Say or show what to change for ${missing.map((i) => i.id).join(', ')}.` });
      sending = true;
      try {
        const n = round.sends.length + 1, name = `round-${r.round}-${n}`, markdown = toMarkdown(r, round, folder);
        mkdirSync(join(folder, 'sent'), { recursive: true });
        writeFileSync(join(folder, 'sent', `${name}.md`), markdown);
        writeJson(join(folder, 'sent', `${name}.json`), { round: r.round, before: r.before, after: r.after, ...round, sends: undefined });
        const sent = { at: new Date().toISOString(), file: `sent/${name}.md`, delivered: false };
        let problem;
        if (r.thread) try { await deliver(r.thread, `${markdown}\nSent with the Send feedback button in the review guide. Saved as ${join(folder, sent.file)}. Follow "When feedback arrives" in docs/agents/review-rounds.md. Accepting here never approves a merge.\n`); sent.delivered = true; } catch (error) { problem = error.message; }
        // Notes typed while T3 was answering are already in the file, so read it again.
        const latest = readJson(store); latest.rounds[r.round].sends.push(sent); writeJson(store, latest);
        return send(res, 200, { delivered: sent.delivered, problem, markdown, sent });
      } finally { sending = false; }
    }
    send(res, 404, { error: 'Not found' });
  }
  const guide = async (req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/api/')) return api(req, res, url.pathname);
    if (url.pathname === '/shots.zip') {
      const r = review(), item = r.items.find((i) => i.id === url.searchParams.get('item')), view = url.searchParams.get('view');
      const got = item && shotsZip(folder, item, ['before', 'after'].includes(view) ? [view] : ['before', 'after']);
      if (!got) return send(res, 404, 'No pictures', 'text/plain');
      res.writeHead(200, { 'content-type': 'application/zip', 'content-length': got.length, 'cache-control': 'no-store', 'content-disposition': `attachment; filename="${[short(item.id) || 'pictures', `round-${r.round}`, ...(['before', 'after'].includes(view) ? [view] : [])].join('-')}.zip"` });
      return res.end(got);
    }
    const kept = /^\/(shots|pasted)(\/.+)$/.exec(url.pathname), path = file(kept ? join(folder, kept[1]) : join(HERE, 'public'), kept ? kept[2] : url.pathname);
    path ? stream(req, res, path) : send(res, 404, 'Not found', 'text/plain');
  };
  const items = () => review().items;
  review();
  return { guide, before: serveBuild(folder, 'before', items), after: serveBuild(folder, 'after', items) };
}

export const portsFrom = (port) => ({ guide: port, before: port + 1, after: port + 2, 'class-before': port + 3, 'class-after': port + 4 });

/** Starts every address, or none: if a port is taken, the ones that did start are closed again. */
export async function listen(folder, { hosts = ['127.0.0.1'], port = 7790, deliver } = {}) {
  const ports = portsFrom(port), handlers = openGuide(folder, { ports, deliver }), servers = [];
  for (const host of hosts) for (const side of ['guide', 'before', 'after']) {
    const server = createServer(async (req, res) => {
      try { if (!plainHost(req.headers.host)) return send(res, 403, 'Not allowed', 'text/plain'); await handlers[side](req, res); }
      catch (error) { console.error(error); if (!res.headersSent) send(res, 500, { error: error.message }); else res.destroy(); }
    });
    servers.push(new Promise((ok, no) => { server.once('error', no); server.listen(ports[side], host, () => ok(server)); }));
  }
  const started = await Promise.allSettled(servers), failed = started.find((s) => s.status === 'rejected');
  if (!failed) return started.map((s) => s.value);
  await Promise.all(started.filter((s) => s.value).map((s) => new Promise((ok) => { s.value.close(ok); s.value.closeAllConnections(); })));
  throw failed.reason;
}
