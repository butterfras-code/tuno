const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) k.includes('-') ? n.setAttribute(k, v) : (n[k] = v); n.append(...kids.filter((k) => k != null)); return n; };
const SIZES = { classroom: ['Classroom display', 1920, 1080], chromebook: ['Laptop', 1366, 650], tablet: ['Tablet', 768, 1024], phone: ['Phone', 390, 844], 'phone-landscape': ['Phone, sideways', 844, 390], 'fold8-cover': ['Fold cover', 400, 650] };
const WORD = { accepted: ['✓', 'Accepted'], change: ['✎', 'Needs changes'], leave: ['–', 'Leave out'] };
let data, current, view = matchMedia('(max-width:820px)').matches ? 'after' : 'both', mode, size, stopFit = () => {};
const pending = new Map();
const post = async (path, body) => { const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ round: data.review.round, ...body }) }); const got = await r.json().catch(() => ({})); if (!r.ok) throw new Error(got.error ?? 'Not saved'); return got; };
const said = (id) => (data.feedback.items[id] ??= { verdict: null, note: '', answers: {} });
const say = (text) => { $('notice').textContent = text; $('notice').hidden = !text; };

// One save at a time for each box, always with the newest words.
function save(key, path, body, status) {
  const p = pending.get(key) ?? { running: null }; pending.set(key, p);
  Object.assign(p, { path, body, status, dirty: true }); clearTimeout(p.timer); status('Saving…');
  p.timer = setTimeout(() => flush(key), 400);
}
async function flush(key) {
  const p = pending.get(key); if (!p) return;
  clearTimeout(p.timer);
  if (p.running) { await p.running.catch(() => {}); if (p.dirty) return flush(key); return; }
  if (!p.dirty) return;
  p.dirty = false;
  p.running = post(p.path, p.body());
  try { await p.running; p.status('Saved'); } catch (e) { p.dirty = true; p.status(`Not saved: ${e.message}`); throw e; } finally { p.running = null; }
}
const uploads = new Set(), flushAll = async () => { await Promise.all(uploads); await Promise.all([...pending.keys()].map(flush)); };
addEventListener('beforeunload', (e) => { if (uploads.size || [...pending.values()].some((p) => p.dirty || p.running)) e.preventDefault(); });

function list() {
  const items = data.review.items, done = items.filter((i) => data.feedback.items[i.id]?.verdict).length;
  $('count').textContent = `${done} of ${items.length} reviewed`;
  const out = []; let group;
  for (const i of items) {
    if (i.group && i.group !== group) out.push(el('h2', { textContent: group = i.group }));
    const v = data.feedback.items[i.id]?.verdict, b = el('button', { className: v ?? '', onclick: () => open(i.id) }, el('span', { className: 'mark', textContent: v ? WORD[v][0] : '○' }), el('span', {}, i.title, el('small', { textContent: `${i.id} · ${v ? WORD[v][1] : 'To review'}` })));
    if (i.id === current) b.setAttribute('aria-current', 'true');
    out.push(b);
  }
  out.push(el('button', { onclick: () => open('general') }, el('span', { className: 'mark', textContent: '＋' }), el('span', { textContent: 'Anything else' })));
  if (current === 'general') out.at(-1).setAttribute('aria-current', 'true');
  $('list').replaceChildren(...out);
}
const buttons = (label, options, now, pick) => el('div', { className: 'group', role: 'group', 'aria-label': label }, ...options.map(([v, text]) => el('button', { textContent: text, 'aria-pressed': String(v === now), onclick: () => pick(v) })));
const address = (item, side) => { const own = item.live?.[side]; if (own) return `http://${location.hostname}:${own.port}${own.path ?? '/'}`; return `http://${location.hostname}:${data.ports[side]}/__review/open?item=${encodeURIComponent(item.id)}`; };

function stage(item) {
  const box = el('section', { 'aria-label': 'Before and after' }), shots = item.shots ?? [], live = item.live !== false;
  const draw = () => {
    stopFit(); stopFit = () => {};
    const bar = el('div', { className: 'bar' }), pair = el('div', { className: 'pair' + (view === 'both' ? '' : ' one') });
    if (live && shots.length) bar.append(buttons('What to show', [['live', 'Try it'], ['shots', 'Pictures']], mode, (v) => { mode = v; draw(); }));
    bar.append(buttons('Versions', [['both', 'Side by side'], ['before', 'Before'], ['after', 'After']], view, (v) => { view = v; draw(); }));
    if (mode === 'live') bar.append(el('select', { 'aria-label': 'Screen size', onchange: (e) => { size = e.target.value; draw(); } }, ...Object.entries(SIZES).map(([k, [name, w, h]]) => el('option', { value: k, textContent: `${name} · ${w} × ${h}`, selected: k === size }))));
    if (mode === 'shots' && shots.some((s) => view === 'both' ? s.before || s.after : s[view])) bar.append(el('a', { className: 'button', href: `/shots.zip?${new URLSearchParams({ item: item.id, view })}`, download: '', textContent: view === 'both' ? 'Download these pictures' : `Download the ${view} pictures` }));
    const frames = [];
    for (const side of view === 'both' ? ['before', 'after'] : [view]) {
      const pane = el('div', { className: `pane ${side}` }), name = side === 'before' ? 'Before' : 'After';
      if (mode === 'live') {
        const url = address(item, side), frame = el('iframe', { src: url, title: `${name}: ${item.title}`, allow: 'microphone; autoplay; fullscreen; clipboard-write' }), holder = el('div', { className: 'frame' }, frame);
        pane.append(el('h3', {}, el('span', { textContent: name }), el('span', {}, el('button', { textContent: 'Start over', 'aria-label': `Start ${name} over`, onclick: () => { frame.src = url; } }), ' ', el('button', { textContent: 'Open', 'aria-label': `Open ${name} in a new tab`, onclick: () => window.open(url, '_blank', 'noopener') }))), holder);
        frames.push([pane, holder, frame]);
      } else {
        pane.append(el('h3', {}, el('span', { textContent: name })));
        for (const s of shots) if (s[side]) { const src = '/shots/' + s[side].split('/').map(encodeURIComponent).join('/'); pane.append(el('figure', {}, /\.(webm|mp4)$/.test(s[side]) ? el('video', { src, controls: true, loop: true, muted: true, playsInline: true }) : el('a', { href: src, target: '_blank' }, el('img', { src, alt: `${name}: ${s.label ?? item.title}`, loading: 'lazy' })), el('figcaption', { textContent: s.label ?? '' }))); }
      }
      pair.append(pane);
    }
    box.replaceChildren(bar, pair);
    if (frames.length) {
      const [, w, h] = SIZES[size], fit = () => { for (const [pane, holder, frame] of frames) { const k = Math.min(1, pane.clientWidth / w, (innerHeight * 0.8) / h); Object.assign(frame.style, { width: w + 'px', height: h + 'px', transform: `scale(${k})` }); Object.assign(holder.style, { width: w * k + 'px', height: h * k + 'px' }); } };
      const watch = new ResizeObserver(fit); watch.observe(pair); addEventListener('resize', fit); fit();
      stopFit = () => { watch.disconnect(); removeEventListener('resize', fit); };
    }
  };
  draw(); return box;
}
const bullets = (title, lines, tag = 'ul', extra = '') => lines?.length ? el('section', { className: 'card ' + extra }, el('h3', { textContent: title }), el(tag, {}, ...lines.map((t) => el('li', { textContent: t })))) : null;

const pasted = (name) => '/pasted/' + encodeURIComponent(name);
const thumb = (name, n) => el('a', { href: pasted(name), target: '_blank' }, el('img', { src: pasted(name), alt: `Your screenshot ${n + 1}` }));
/** Lets a notes box take screenshots, by pasting, dropping or picking a file. owner keeps their names in "pictures". */
function screenshots(box, owner, store) {
  const row = el('div', { className: 'thumbs' }), status = el('p', { className: 'saved', role: 'status' }), pick = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', multiple: true, hidden: true, onchange: () => { add([...pick.files]); pick.value = ''; } });
  const draw = () => row.replaceChildren(...(owner.pictures ?? []).map((name, n) => el('figure', {}, thumb(name, n), el('button', { textContent: 'Remove', 'aria-label': `Remove screenshot ${n + 1}`, onclick: () => { owner.pictures = owner.pictures.filter((p) => p !== name); draw(); store(); button.focus(); } }))));
  const button = el('button', { textContent: 'Add a screenshot', onclick: () => pick.click() });
  async function send(file) {
    const r = await fetch('/api/picture', { method: 'POST', headers: { 'content-type': file.type }, body: file }), got = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(got.error ?? 'The picture was not saved');
    owner.pictures = [...(owner.pictures ?? []), got.name]; draw(); store();
  }
  function add(files) {
    status.textContent = 'Adding…';
    const job = (async () => { try { for (const file of files) await send(file); status.textContent = ''; } catch (e) { status.textContent = `Not added: ${e.message}`; } })();
    uploads.add(job); job.finally(() => uploads.delete(job));
  }
  const images = (from) => [...(from?.files ?? [])].filter((f) => f.type.startsWith('image/'));
  // Copied text, such as cells from a spreadsheet, can bring a picture of itself along. The words win.
  box.addEventListener('paste', (e) => { const got = images(e.clipboardData); if (got.length && !e.clipboardData.getData('text/plain')) { e.preventDefault(); add(got); } });
  box.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); });
  box.addEventListener('drop', (e) => { const got = images(e.dataTransfer); if (got.length) { e.preventDefault(); add(got); } });
  draw(); return el('div', {}, row, el('div', { className: 'bar' }, button, el('span', { className: 'hint', textContent: 'or paste one into the box' }), pick), status);
}

function answer(item) {
  const mine = said(item.id), status = el('p', { className: 'saved', role: 'status' }), row = el('div', { className: 'verdict', role: 'group', 'aria-label': 'Your answer' });
  const store = () => { list(); save(item.id, '/api/item', () => ({ id: item.id, verdict: mine.verdict ?? null, note: mine.note ?? '', answers: mine.answers ?? {}, pictures: mine.pictures ?? [] }), (t) => { status.textContent = t; }); };
  const draw = () => row.replaceChildren(...[['accepted', '✓ Accept'], ['change', '✎ Needs changes'], ['leave', 'Leave it out']].map(([v, text]) => el('button', { textContent: text, 'aria-pressed': String(mine.verdict === v), onclick: () => { mine.verdict = mine.verdict === v ? null : v; delete mine.carried; draw(); store(); if (mine.verdict === 'change') note.focus(); } })));
  const note = el('textarea', { id: 'note', value: mine.note ?? '', placeholder: 'What works, what doesn’t, what to change', oninput: () => { mine.note = note.value; store(); } });
  draw();
  const questions = (item.questions ?? []).map((q) => el('fieldset', {}, el('legend', { textContent: q.ask }), ...q.options.map((o) => el('label', {}, el('input', { type: 'radio', name: q.id, checked: mine.answers?.[q.id] === o, onchange: () => { (mine.answers ??= {})[q.id] = o; store(); } }), o + (o === q.suggested ? ' (suggested)' : '')))));
  return el('section', { className: 'card' }, el('h3', { textContent: 'What do you think?' }), mine.carried ? el('p', { className: 'meta', textContent: `You accepted this in round ${mine.carried}. It has not changed.` }) : null, ...questions, row, el('label', { htmlFor: 'note', textContent: 'Notes' }), note, screenshots(note, mine, () => { delete mine.carried; store(); }), status);
}
function before(id) {
  const lines = Object.entries(data.earlier).map(([n, r]) => [n, r.items[id]]).filter(([, s]) => s && (s.note?.trim() || s.pictures?.length || s.verdict) && !s.carried), pictures = lines.flatMap(([, s]) => s.pictures ?? []);
  const card = lines.length ? bullets('What you said before', lines.map(([n, s]) => `Round ${n}: ${s.verdict ? WORD[s.verdict][1] : 'No answer'}${s.note?.trim() ? '. ' + s.note.trim() : ''}`)) : null;
  if (pictures.length) card.append(el('div', { className: 'thumbs' }, ...pictures.map((p, n) => el('figure', {}, thumb(p, n)))));
  return card;
}
function open(id, focus = true) {
  current = id; history.replaceState(null, '', '#' + id); stopFit(); stopFit = () => {};
  const items = data.review.items, at = items.findIndex((i) => i.id === id), page = $('item');
  if (id === 'general') {
    const status = el('p', { className: 'saved', role: 'status' }), store = () => save('general', '/api/general', () => ({ general: data.feedback.general ?? '', pictures: data.feedback.pictures ?? [] }), (t) => { status.textContent = t; }), box = el('textarea', { id: 'all', value: data.feedback.general ?? '', oninput: () => { data.feedback.general = box.value; store(); } });
    page.replaceChildren(el('h2', { textContent: 'Anything else' }), el('section', { className: 'card' }, el('label', { htmlFor: 'all', textContent: 'Notes about the whole thing, or something new' }), box, screenshots(box, data.feedback, store), status));
  } else {
    const item = items[at]; mode = item.live === false ? 'shots' : 'live'; size = SIZES[item.size] ? item.size : 'chromebook';
    const next = items[at + 1]?.id ?? 'general';
    page.replaceChildren(...[el('h2', { textContent: item.title }), el('p', { className: 'meta' }, item.url && /^https:\/\//.test(item.url) ? el('a', { href: item.url, target: '_blank', rel: 'noopener', textContent: item.id }) : item.id, item.builtBy ? ` · Built by ${item.builtBy}` : ''),
      before(id), item.response ? bullets('What changed since then', [].concat(item.response)) : null,
      el('div', { className: 'cols' }, bullets('What’s different', item.changed), bullets('Try this', item.try, 'ol')), bullets('Not tested yet', item.untested, 'ul', 'warn'), stage(item), answer(item), el('button', { className: 'main', textContent: 'Next', onclick: () => open(next) })].filter(Boolean));
  }
  list(); if (focus) { page.focus({ preventScroll: true }); scrollTo(0, 0); }
}
$('send').onclick = async () => {
  $('send').disabled = true;
  try {
    await flushAll();
    const items = data.review.items, tally = (v) => items.filter((i) => (data.feedback.items[i.id]?.verdict ?? null) === v).length, sheet = $('sheet');
    const go = el('button', { className: 'main', textContent: data.review.connected ? 'Send to the orchestrator' : 'Save feedback' }), close = el('button', { textContent: 'Keep reviewing', onclick: () => sheet.close() }), body = el('div', {}, el('p', { textContent: `${tally('accepted')} accepted, ${tally('change')} to change, ${tally('leave')} to leave out, ${tally(null)} not reviewed yet.` }), el('p', { textContent: 'Accepting updates the task. It does not merge or publish anything.' }));
    go.onclick = async () => {
      go.disabled = true;
      try {
        const got = await post('/api/send', {});
        sheet.querySelector('h2').textContent = got.delivered ? 'Feedback sent' : 'Feedback saved';
        body.replaceChildren(el('p', { textContent: got.delivered ? 'Sent. The orchestrator has your feedback.' : got.problem ? `Saved, but T3 did not take it (${got.problem}). Copy it into the orchestrator thread.` : 'Saved. Copy it into the orchestrator thread.' }), el('pre', { textContent: got.markdown }), el('button', { textContent: 'Copy', onclick: async (e) => { try { await navigator.clipboard.writeText(got.markdown); e.target.textContent = 'Copied'; } catch { const r = document.createRange(); r.selectNodeContents(sheet.querySelector('pre')); getSelection().removeAllRanges(); getSelection().addRange(r); e.target.textContent = 'Selected. Copy it with your keyboard.'; } } }));
        go.remove(); close.textContent = 'Close';
      } catch (e) { body.append(el('p', { textContent: e.message })); go.disabled = false; }
    };
    sheet.replaceChildren(el('h2', { textContent: 'Send your feedback?' }), body, el('div', { className: 'bar' }, go, close)); sheet.showModal();
  } catch (e) { say(`Your last change is not saved yet: ${e.message}`); } finally { $('send').disabled = false; }
};
async function start() {
  const r = await fetch('/api/review'), got = await r.json(); if (!r.ok) throw new Error(got.error);
  data = got; $('title').textContent = `${data.review.title} · round ${data.review.round}`; document.title = $('title').textContent; $('summary').textContent = data.review.summary ?? '';
  const id = decodeURIComponent(location.hash.slice(1)); open(id === 'general' || data.review.items.some((i) => i.id === id) ? id : data.review.items[0]?.id ?? 'general', false);
  setInterval(async () => { try { const now = await (await fetch('/api/review')).json(); if (now.review.round !== data.review.round) say('A new round is ready. Refresh when you are done typing.'); } catch {} }, 30_000);
}
start().catch((e) => say(`The guide could not open: ${e.message}`));
