// Import this only in a local Workshop or prototype entry. See README.md.
import styles from './feedback.css' with { type: 'text' };
import { point, snapshot, paint } from './frame.js';
import { archive, hasContent, openNotebook, sameView, transcript } from './notebook.js';

export function mountFeedback({ project, trigger, view }) {
  const host = document.createElement('div');
  document.body.append(host);
  // The mockup's button, heading and layout rules must not affect the editor.
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>${styles}</style>
    <dialog aria-label="Review notes">
      <header>
        <h2>Notes <span id="count"></span></h2>
        <select id="picker" aria-label="Open a note or start a new one"></select>
        <button id="done" autofocus>Done</button>
      </header>
      <div id="editor">
        <div class="picture">
          <canvas hidden tabindex="0" aria-label="Frozen view" aria-describedby="keys"></canvas>
          <p id="missing">Preparing the picture…</p>
          <div id="tools" role="group" aria-label="Drawing tools">
            <button id="pen" aria-pressed="true"><svg viewBox="0 0 24 24"><path d="M3 21l2-6L17 3q1-1 2 0l2 2q1 1 0 2L9 19ZM14 6l4 4M5 15l4 4"/></svg>Pen</button>
            <button id="arrow" aria-pressed="false"><svg viewBox="0 0 24 24"><path d="M4 20 20 4M8 4h12v12"/></svg>Arrow</button>
            <button id="undo"><svg viewBox="0 0 24 24"><path d="M9 4 3 10l6 6M3 10h12a5 5 0 0 1 0 10h-3"/></svg>Undo</button>
          </div>
          <p id="keys">Move with arrows. Press Enter to start and finish a mark. Press twice to circle.</p>
        </div>
        <section>
          <p id="page"></p>
          <h3 id="title"></h3>
          <p id="detail"></p>
          <textarea id="note" aria-label="Note for this view" rows="5" placeholder="What should change? Tap the picture to circle a spot or drag to draw."></textarea>
          <div class="status"><span id="local" role="status"></span><button id="remove">Delete</button></div>
          <div class="send"><button id="download">Download ZIP</button><button id="copy">Copy text</button></div>
          <p id="help" role="status"></p>
          <textarea hidden id="manual" readonly aria-label="Copy all notes manually"></textarea>
        </section>
      </div>
    </dialog>`;
  const $ = id => root.getElementById(id);
  const dialog = root.querySelector('dialog');
  const canvas = root.querySelector('canvas');
  const notes = new Map();
  let db, current, fresh, bitmap, stroke, cursor, opening, latestSave;
  let tool = 'pen';

  function badge() {
    trigger.dataset.notes = notes.size || '';
    $('count').textContent = notes.size || '';
  }
  function temporary() {
    db?.close();
    db = null;
    $('local').textContent = 'Only in this tab. Download before leaving.';
  }
  async function refresh() {
    if (!db) return;
    const saved = await db.read();
    notes.clear();
    for (const note of saved) notes.set(note.id, note);
    badge();
  }
  const ready = openNotebook(project).then(book => { db = book; return refresh(); }).catch(temporary);

  function list() {
    badge();
    const picker = $('picker');
    picker.replaceChildren(new Option('+ New · ' + fresh.view.page, ''));
    const groups = new Map();
    for (const note of notes.values()) {
      const { page, title } = note.view;
      if (!groups.has(page)) {
        const group = document.createElement('optgroup');
        group.label = page;
        picker.append(group);
        groups.set(page, group);
      }
      const summary = note.text.trim().slice(0, 50) || 'Drawing';
      groups.get(page).append(new Option(title + ' — ' + summary, note.id));
    }
    picker.value = notes.has(current.id) ? current.id : '';
    $('undo').disabled = !current.marks.length;
    $('remove').hidden = !notes.has(current.id);
    $('download').disabled = $('copy').disabled = !notes.size;
    $('help').textContent = 'Attach the ZIP in chat for all notes and marked pictures.';
    $('manual').hidden = true;
  }
  function saved() {
    if (!db || !current) return;
    $('local').textContent = hasContent(current) ? 'Saved in this browser' : 'Autosaves in this browser';
  }
  function save() {
    if (hasContent(current)) notes.set(current.id, current);
    else notes.delete(current.id);
    list();
    if (db) {
      $('local').textContent = 'Saving…';
      const write = latestSave = db.write(current);
      write.then(() => { if (write === latestSave) saved(); }).catch(temporary);
    }
  }
  function redraw() {
    if (!bitmap) return;
    paint(canvas, bitmap, stroke ? [...current.marks, stroke] : current.marks);
    if (cursor) {
      const ctx = canvas.getContext('2d');
      const radius = Math.min(canvas.width, canvas.height) / 24;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cursor[0] * canvas.width, cursor[1] * canvas.height, radius, 0, 2 * Math.PI);
      ctx.lineWidth = radius / 6;
      ctx.strokeStyle = 'white';
      ctx.stroke();
      ctx.setLineDash([radius / 3, radius / 3]);
      ctx.strokeStyle = '#075992';
      ctx.stroke();
      ctx.restore();
    }
  }
  async function select(note) {
    current = note;
    cursor = stroke = null;
    bitmap?.close();
    bitmap = null;
    $('page').textContent = note.view.page;
    $('title').textContent = note.view.title;
    $('detail').textContent = note.view.detail || '';
    $('note').value = note.text;
    saved();
    list();
    canvas.hidden = $('tools').hidden = true;
    $('missing').hidden = false;
    $('missing').textContent = 'Picture unavailable. You can still leave a note.';
    if (!note.image) return;
    const image = await createImageBitmap(note.image).catch(() => null);
    if (!image) return;
    if (current !== note || !dialog.open) return image.close();
    bitmap = image;
    redraw();
    canvas.hidden = $('tools').hidden = false;
    $('missing').hidden = true;
  }
  function blank() {
    return { ...fresh, id: crypto.randomUUID(), created: new Date().toISOString(), text: '', marks: [] };
  }
  async function open() {
    const request = opening = Symbol();
    const { target, ...context } = view();
    const { width, height } = target.getBoundingClientRect();
    const image = snapshot(target).catch(() => null);
    $('editor').inert = $('picker').disabled = true;
    $('missing').hidden = false;
    $('missing').textContent = 'Preparing the picture…';
    $('tools').hidden = true;
    dialog.showModal();
    const capture = {
      view: structuredClone(context),
      viewport: { width: innerWidth, height: innerHeight },
      size: { width, height },
      image: await image,
    };
    await ready;
    await refresh().catch(temporary);
    const latest = [...notes.values()].findLast(note => JSON.stringify(note.view) === JSON.stringify(capture.view));
    const match = await sameView(latest, capture);
    if (!dialog.open || opening !== request) return;
    fresh = capture;
    $('editor').inert = $('picker').disabled = false;
    select(match ? latest : blank());
  }
  trigger.addEventListener('click', open);
  $('picker').onchange = () => select(notes.get($('picker').value) || blank());
  $('note').oninput = () => { current.text = $('note').value; save(); };
  $('remove').onclick = () => {
    if (!confirm('Delete this note and its marks?')) return;
    current.text = '';
    current.marks = [];
    save();
    select(blank());
  };
  $('done').onclick = () => dialog.close();
  dialog.onclose = () => {
    if (dialog.open) return;
    bitmap?.close();
    bitmap = current = fresh = cursor = stroke = null;
    canvas.hidden = true;
    $('note').value = '';
  };
  dialog.onkeydown = event => {
    event.stopPropagation();
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && event.target.tagName !== 'TEXTAREA') {
      event.preventDefault();
      $('undo').click();
    }
  };

  for (const id of ['pen', 'arrow']) $(id).onclick = () => {
    $(tool).setAttribute('aria-pressed', 'false');
    tool = id;
    $(tool).setAttribute('aria-pressed', 'true');
  };
  $('undo').onclick = () => { current.marks.pop(); redraw(); save(); };
  function extend(p) {
    if (stroke.tool === 'arrow') stroke.points[1] = p;
    else stroke.points.push(p);
  }
  function finish() {
    current.marks.push(stroke);
    stroke = null;
    save();
  }
  const moves = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  canvas.onfocus = () => {
    if (canvas.matches(':focus-visible')) { cursor = [.5, .5]; redraw(); }
  };
  canvas.onblur = () => { cursor = stroke = null; redraw(); };
  canvas.onkeydown = event => {
    const move = moves[event.key];
    if (!move && event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    cursor ??= [.5, .5];
    if (move) {
      cursor = cursor.map((v, i) => Math.max(0, Math.min(1, v + move[i] * (event.shiftKey ? .1 : .01))));
      if (stroke) extend(cursor);
    } else if (!event.repeat) {
      if (stroke) finish();
      else stroke = { tool, points: [cursor] };
    }
    redraw();
  };
  canvas.onpointerdown = event => {
    if (stroke || event.button !== 0 || !event.isPrimary) return;
    cursor = null;
    canvas.setPointerCapture(event.pointerId);
    stroke = { tool, points: [point(event, canvas.getBoundingClientRect())] };
    redraw();
  };
  canvas.onpointermove = event => {
    if (!stroke || !canvas.hasPointerCapture(event.pointerId)) return;
    const rect = canvas.getBoundingClientRect();
    const p = point(event, rect);
    const [x, y] = stroke.points.at(-1);
    if (Math.hypot((p[0] - x) * rect.width, (p[1] - y) * rect.height) < 2) return;
    extend(p);
    redraw();
  };
  canvas.onpointerup = event => {
    if (!stroke || !canvas.hasPointerCapture(event.pointerId)) return;
    finish();
  };
  canvas.onlostpointercapture = () => { stroke = null; redraw(); };

  $('copy').onclick = async () => {
    const text = transcript(project, [...notes.values()]);
    try {
      await navigator.clipboard.writeText(text);
      $('help').textContent = 'All notes copied. Paste into chat.';
    } catch {
      $('manual').hidden = false;
      $('manual').value = text;
      $('manual').select();
      $('help').textContent = 'Copy the selected text and paste it into chat.';
    }
  };
  $('download').onclick = async () => {
    $('download').disabled = true;
    $('help').textContent = 'Preparing pictures…';
    try {
      const zip = await archive(project, structuredClone([...notes.values()]));
      const link = document.createElement('a');
      link.download = project + '-feedback.zip';
      link.href = URL.createObjectURL(zip);
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      $('help').textContent = 'Attach ' + link.download + ' in chat.';
    } catch {
      $('help').textContent = 'Could not download. Try Copy text instead.';
    } finally {
      $('download').disabled = !notes.size;
    }
  };
  return () => {
    trigger.removeEventListener('click', open);
    dialog.close();
    host.remove();
    ready.then(() => db?.close());
  };
}
