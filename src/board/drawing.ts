import { extents, project } from './paper.ts';
import { clamp, inks, maxStrokes, maxPoints, type Stroke, type Of } from './model.ts';
import { btn, confirmAction, el, notice, sym, type View } from './ui.ts';

export function whiteboard(d: Of<'whiteboard'>, { body, controls, changed, dispose }: View) {
  const paper = el('div', 'paper'),
    canvas = el('canvas');
  canvas.ariaLabel = 'Drawing surface';
  paper.append(canvas);
  const ctx = canvas.getContext('2d')!;
  const redo: Stroke[] = [];
  let active: Stroke | undefined,
    pointer = -1,
    points = d.strokes.reduce((n, s) => n + s.points.length / 2, 0);
  let bounds = extents([]),
    frame = project(bounds, 1, 1, 1);
  function draw(s: Stroke, from = 0) {
    const { w, h } = frame;
    ctx.globalCompositeOperation = s.ink === -1 ? 'destination-out' : 'source-over';
    ctx.lineWidth = (s.ink === -1 ? Math.max(24, s.width * 3) : s.width) * Math.min(w / 560, h / 230);
    ctx.strokeStyle = inks[s.ink] ?? '#000';
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = from; i < s.points.length; i += 2) {
      const x = frame.x + (s.points[i]! * w) / 10000,
        y = frame.y + (s.points[i + 1]! * h) / 10000;
      if (i === from) {
        ctx.moveTo(x, y);
        ctx.lineTo(x + 0.01, y);
      } else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  function paint() {
    repaint = 0;
    const w = paper.clientWidth,
      h = paper.clientHeight;
    if (!w || !h) return;
    // Earlier board files stored normalized ink without a sheet ratio.
    // Adopt their first visible rendering once and retain it on save.
    if (d.strokes.length && !d.aspect) {
      d.aspect = clamp(w / h, 0.005, 200);
      changed();
    }
    bounds = extents(d.strokes);
    frame = project(bounds, d.aspect ?? w / h, w, h);
    canvas.style.transform = '';
    paper.style.setProperty('--staff-height', frame.h * 0.48 + 'px');
    const ratio = Math.min(
      devicePixelRatio * (paper.getBoundingClientRect().width / w),
      Math.sqrt(4000000 / Math.max(1, w * h)),
    );
    canvas.width = Math.max(1, Math.round(w * ratio));
    canvas.height = Math.max(1, Math.round(h * ratio));
    ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    for (const s of d.strokes) draw(s);
  }
  const back = sym('Undo', 'undo', () => {
    const s = d.strokes.pop();
    if (s) {
      redo.push(s);
      points -= s.points.length / 2;
      paint();
      sync();
    }
  });
  const forward = sym('Redo', 'redo', () => {
    const s = redo.pop();
    if (s) {
      d.strokes.push(s);
      points += s.points.length / 2;
      paint();
      sync();
    }
  });
  const erase = sym('Eraser', 'erase', () => {
    d.ink = d.ink === -1 ? 0 : -1;
    sync();
  });
  const colors = inks.map((c, i) => {
    const b = btn(['Black', 'Red', 'Blue', 'Purple', 'Orange'][i]!, () => {
      d.ink = i;
      sync();
    });
    b.className = 'ink';
    b.style.setProperty('--ink', c);
    b.ariaLabel = b.textContent + ' pen';
    return b;
  });
  const width = btn('', () => {
    d.width = ({ 3: 5, 5: 10, 10: 18, 18: 3 } as Record<number, number>)[d.width]!;
    sync();
  });
  width.className = 'thickness';
  const staff = btn('Staff', () => {
    d.staff = !d.staff;
    sync();
  });
  const clear = sym('Clear drawing', 'clear', () =>
    confirmAction('Clear drawing?', 'Remove every stroke on this whiteboard.', 'Clear', () => {
      d.strokes = [];
      delete d.aspect;
      redo.length = points = 0;
      paint();
      sync();
    }),
  );
  controls.append(...colors, width, erase, back, forward, staff, clear);
  body.append(paper);
  function sync(save = true) {
    paper.classList.toggle('staff', d.staff);
    staff.ariaPressed = String(d.staff);
    colors.forEach((b, i) => (b.ariaPressed = String(i === d.ink)));
    erase.ariaPressed = String(d.ink === -1);
    width.ariaLabel = 'Stroke width ' + d.width + ' · change width';
    width.style.setProperty('--size', d.width + 'px');
    clear.disabled = back.disabled = !d.strokes.length;
    forward.disabled = !redo.length;
    if (save) changed();
  }
  function add(e: PointerEvent) {
    if (pointer !== e.pointerId || !active) return;
    const box = canvas.getBoundingClientRect(),
      p = active.points,
      from = Math.max(0, p.length - 2);
    const samples = e.getCoalescedEvents?.();
    for (const pt of samples?.length ? samples : [e]) {
      if (points >= maxPoints) break;
      p.push(
        Math.round(
          ((clamp((pt.clientX - box.left) / box.width, 0, 1) * paper.clientWidth - frame.x) / frame.w) * 10000,
        ),
        Math.round(
          ((clamp((pt.clientY - box.top) / box.height, 0, 1) * paper.clientHeight - frame.y) / frame.h) * 10000,
        ),
      );
      points++;
    }
    draw(active, from);
  }
  canvas.onpointerdown = (e) => {
    if (active || e.button !== 0) return;
    if (points >= maxPoints || d.strokes.length >= maxStrokes) {
      notice('This drawing is full. Undo a stroke or start another whiteboard.');
      return;
    }
    if (!d.strokes.length) d.aspect = clamp(paper.clientWidth / paper.clientHeight, 0.005, 200);
    if (repaint || !d.strokes.length) {
      clearTimeout(repaint);
      paint();
    }
    canvas.setPointerCapture((pointer = e.pointerId));
    redo.length = 0;
    active = { ink: d.ink, width: d.width, points: [] };
    d.strokes.push(active);
    add(e);
  };
  canvas.onpointermove = add;
  canvas.onlostpointercapture = (e) => {
    if (e.pointerId === pointer) {
      if (active) {
        const last = extents([active]);
        bounds.extentX = Math.max(last.extentX, bounds.extentX);
        bounds.extentY = Math.max(last.extentY, bounds.extentY);
      }
      active = undefined;
      pointer = -1;
      sync();
    }
  };
  // Keep using the scaled bitmap during a live resize. Replaying up to
  // 100,000 points on every pointer frame would contend with input.
  let repaint = 0;
  const observer = new ResizeObserver(() => {
    clearTimeout(repaint);
    if (paper.closest('.resizing') && d.aspect && paper.clientWidth && paper.clientHeight) {
      const w = paper.clientWidth,
        h = paper.clientHeight;
      const next = project(bounds, d.aspect, w, h);
      const scale = next.h / frame.h;
      // Counter the independent CSS stretch on each axis until the next
      // high-resolution paint. Keep the staff in the same coordinate space.
      canvas.style.transform =
        'scale(' + ((frame.w + frame.x * 2) * scale) / w + ',' + ((frame.h + frame.y * 2) * scale) / h + ')';
      paper.style.setProperty('--staff-height', next.h * 0.48 + 'px');
      repaint = window.setTimeout(paint, 100);
    } else paint();
  });
  observer.observe(paper);
  dispose(() => {
    clearTimeout(repaint);
    observer.disconnect();
  });
  sync(false);
}
