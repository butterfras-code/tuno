import { placement, renderStamp, labels as stampLabels, stampIcon } from './stamps.ts';
import { extents, project } from './paper.ts';
import {
  stamps,
  type Stamp,
  clamp,
  inks,
  marks,
  penWidths,
  maxStrokes,
  maxPoints,
  type Stroke,
  type Of,
} from './model.ts';
import { btn, confirmAction, el, icon, notice, row, sym, type View } from './ui.ts';

export function whiteboard(d: Of<'whiteboard'>, { body, controls, changed, dispose }: View) {
  const paper = el('div', 'paper'),
    canvas = el('canvas');
  canvas.ariaLabel = 'Drawing surface';
  paper.append(canvas);
  const ink = canvas.getContext('2d')!;
  // While dragging, redraw only the temporary shape. A marker's opacity
  // applies to the complete gesture, even where its path crosses itself.
  let preview: CanvasRenderingContext2D | undefined;
  let mark: Stroke['mark'];
  const highlights = ['#ffd000', '#ff546b', '#36b5ff', '#b267ff', '#ff9126'];
  // Deletion keeps the original layer index for exact undo without erasing nearby ink.
  type Edit = { stroke: Stroke; index: number; removed?: boolean };
  const history: Edit[] = d.strokes.map((stroke, index) => ({ stroke, index }));
  const redo: Edit[] = [];
  let active: Stroke | undefined,
    pointer = -1,
    points = d.strokes.reduce((n, s) => n + s.points.length / 2, 0);
  let bounds = extents([]),
    frame = project(bounds, 1, 1, 1);
  function draw(s: Stroke, from = 0, ctx = ink) {
    if (s.stamp) {
      renderStamp(ctx, s, frame, d.spacing ?? 0.48);
      return;
    }
    const { w, h } = frame;
    ctx.globalCompositeOperation = s.ink === -1 ? 'destination-out' : 'source-over';
    const scale = Math.min(w / 560, h / 230);
    const marker = s.mark === 'highlight';
    ctx.globalAlpha = marker && ctx === ink ? 0.42 : 1;
    ctx.lineWidth = (s.ink === -1 ? Math.max(24, s.width * 3) : marker ? 12 + s.width * 3 : s.width) * scale;
    ctx.strokeStyle = (marker ? highlights : inks)[s.ink] ?? '#000';
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.beginPath();
    if (s.mark && !marker) {
      if (ctx === preview) ctx.clearRect(0, 0, paper.clientWidth, paper.clientHeight);
      const x = frame.x + (s.points[0]! * w) / 10000,
        y = frame.y + (s.points[1]! * h) / 10000,
        dx = ((s.points[2]! - s.points[0]!) * w) / 10000,
        dy = ((s.points[3]! - s.points[1]!) * h) / 10000;
      if (s.mark === 'rectangle') ctx.rect(x, y, dx, dy);
      else if (s.mark === 'ellipse') {
        ctx.ellipse(x + dx / 2, y + dy / 2, Math.abs(dx / 2), Math.abs(dy / 2), 0, 0, 2 * Math.PI);
      } else {
        const angle = Math.atan2(dy, dx);
        const head = Math.min(Math.hypot(dx, dy) * 0.45, Math.max(15 * scale, ctx.lineWidth * 3));
        ctx.moveTo(x, y);
        ctx.lineTo(x + dx, y + dy);
        for (const side of [-0.5, 0.5]) {
          ctx.moveTo(x + dx, y + dy);
          ctx.lineTo(x + dx - head * Math.cos(angle + side), y + dy - head * Math.sin(angle + side));
        }
      }
      ctx.stroke();
      return;
    }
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
  let zoom = 1,
    offsetX = 0,
    offsetY = 0,
    drag: { id: number; x: number; y: number } | undefined;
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
    frame.w *= zoom;
    frame.h *= zoom;
    frame.x = w * (0.5 + offsetX) - frame.w / 2;
    frame.y = h * (0.5 + offsetY) - frame.h / 2;
    paper.style.setProperty('--staff-center', (0.5 + offsetY) * 100 + '%');
    canvas.style.transform = '';
    paper.style.setProperty('--staff-height', frame.h * (d.spacing ?? 0.48) + 'px');
    const ratio = Math.min(
      devicePixelRatio * (paper.getBoundingClientRect().width / w),
      Math.sqrt(4000000 / Math.max(1, w * h)),
    );
    canvas.width = Math.max(1, Math.round(w * ratio));
    canvas.height = Math.max(1, Math.round(h * ratio));
    ink.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    for (const s of d.strokes) draw(s);
    if (preview && active) {
      resizePreview();
      draw(active, 0, preview);
    }
  }
  function resizePreview() {
    if (!preview) return;
    preview.canvas.width = canvas.width;
    preview.canvas.height = canvas.height;
    preview.setTransform(ink.getTransform());
  }
  function replay(undo: boolean) {
    const edit = (undo ? history : redo).pop();
    if (!edit) return;
    (undo ? redo : history).push(edit);
    const insert = undo === !!edit.removed;
    if (insert) d.strokes.splice(edit.index, 0, edit.stroke);
    else d.strokes.splice(edit.index, 1);
    points += ((insert ? 1 : -1) * edit.stroke.points.length) / 2;
    paint();
    sync();
  }
  const back = sym('Undo', 'undo', () => replay(true));
  const forward = sym('Redo', 'redo', () => replay(false));
  const erase = sym('Eraser', 'erase', () => {
    if (!strip.hidden) closeStrip();
    setPan(false);
    stamping = false;
    mark = undefined;
    d.ink = d.ink === -1 ? 0 : -1;
    sync();
  });
  const colors = inks.map((_, i) => {
    const b = btn('', () => {
      setPan(false);
      d.ink = i;
      sync();
    });
    b.className = 'ink';
    return b;
  });
  const width = el('select', 'quick thickness');
  width.ariaLabel = 'Stroke width';
  width.dataset.hint = 'Stroke width';
  for (const size of penWidths) width.add(new Option(String(size), String(size)));
  width.value = String(d.width);
  width.onchange = () => {
    d.width = Number(width.value);
    sync();
  };
  const staff = btn('Staff', () => {
    d.staff = !d.staff;
    sync();
  });
  const clear = sym('Clear drawing', 'clear', () =>
    confirmAction('Clear drawing?', 'Remove every stroke on this whiteboard.', 'Clear', () => {
      d.strokes = [];
      delete d.aspect;
      history.length = redo.length = points = 0;
      scale(1);
      paint();
      sync();
    }),
  );
  const bar = row(),
    view = sym('Drawing view', 'zoom', () => {
      bar.hidden = !bar.hidden;
      view.ariaExpanded = String(!bar.hidden);
      plus.focus();
    });
  view.classList.add('paper-view');
  bar.classList.add('paper-nav');
  bar.hidden = true;
  view.ariaExpanded = 'false';
  const pan = btn('Pan', () => setPan(pan.ariaPressed !== 'true'));
  function setPan(on: boolean) {
    pan.ariaPressed = String(on);
    canvas.style.cursor = on ? 'grab' : 'crosshair';
  }
  const fit = btn('Fit', () => scale(1)),
    minus = btn('−', () => scale(zoom / 1.5)),
    plus = btn('+', () => scale(zoom * 1.5));
  minus.ariaLabel = 'Zoom out';
  plus.ariaLabel = 'Zoom in';
  fit.ariaLabel = 'Fit drawing';
  const spacing = el('select', 'quick');
  spacing.ariaLabel = 'Staff size';
  for (const [label, value] of [['S', '0.3'], ['M', '0.48'], ['L', '0.7']] as const)
    spacing.add(new Option(label, value));
  spacing.onchange = () => {
    d.spacing = Number(spacing.value);
    paint();
    sync();
  };
  const staffTools = row(staff, spacing);
  staffTools.classList.add('staff-tools');
  const stylus = btn('Pen only', () => {
    stylus.ariaPressed = String(stylus.ariaPressed !== 'true');
    sync(false);
  });
  stylus.ariaPressed = 'false';
  stylus.dataset.hint = 'Ignore finger contact while drawing with a stylus';
  function scale(value: number) {
    const factor = clamp(value, 1, 6) / zoom;
    zoom = clamp(value, 1, 6);
    offsetX = clamp(offsetX * factor, (1 - zoom) / 2, (zoom - 1) / 2);
    offsetY = clamp(offsetY * factor, (1 - zoom) / 2, (zoom - 1) / 2);
    ghost.remove();
    if (zoom === 1) setPan(false);
    paint();
    sync(false);
  }
  function closeView() {
    bar.hidden = true;
    view.ariaExpanded = 'false';
    setPan(false);
    view.focus();
  }
  bar.append(minus, fit, plus, pan, stylus, sym('Close drawing view', 'close', closeView));
  const tools = sym('Shapes and highlighter', 'shapes', () => {
    setPan(false);
    palette.hidden = false;
    tools.ariaExpanded = 'true';
    choices.find((b) => b.ariaPressed === 'true')?.focus();
  });
  tools.classList.add('paper-tools');
  tools.ariaExpanded = 'false';
  const labels = { rectangle: 'Rectangle', ellipse: 'Ellipse', arrow: 'Arrow', highlight: 'Highlighter' };
  const choices = ([undefined, ...marks] as const).map((kind) =>
    sym(kind ? labels[kind] : 'Pen', kind ?? 'whiteboard', () => {
      stamping = false;
      mark = kind;
      if (d.ink === -1) d.ink = 0;
      sync();
    }),
  );
  function closePalette() {
    palette.hidden = true;
    tools.ariaExpanded = 'false';
    tools.focus();
  }
  const palette = row(...choices, sym('Close drawing tools', 'close', closePalette));
  palette.classList.add('paper-nav');
  palette.hidden = true;
  let selected: Stamp = 'quarter',
    stamping = false,
    contact = -1;
  const music = btn('', () => {
    setPan(false);
    strip.hidden = false;
    music.ariaExpanded = 'true';
    chooseStamp(selected);
    stampButtons[stamps.indexOf(selected)]!.focus();
  });
  music.className = 'stamp-toggle';
  music.ariaLabel = 'Musical stamps';
  music.ariaExpanded = 'false';
  music.append(stampIcon('eighth'));
  function chooseStamp(key: Stamp) {
    selected = key;
    stamping = true;
    mark = undefined;
    if (d.ink === -1) d.ink = 0;
    sync();
  }
  const stampButtons = stamps.map((key) => {
    const button = btn('', () => chooseStamp(key));
    button.className = 'stamp-choice';
    button.ariaLabel = button.dataset.hint = stampLabels[key];
    button.append(stampIcon(key));
    return button;
  });
  const stem = el('select', 'quick');
  stem.ariaLabel = stem.dataset.hint = 'Stem direction';
  for (const value of ['auto', 'up', 'down'])
    stem.add(new Option(value === 'auto' ? 'Auto' : value === 'up' ? 'Up' : 'Down', value));
  function closeStrip() {
    strip.hidden = true;
    music.ariaExpanded = 'false';
    music.focus();
  }
  const pen = sym('Return to pen', 'whiteboard', () => {
    stamping = false;
    closeStrip();
    sync(false);
  });
  const strip = row(...stampButtons, stem, pen, sym('Collapse stamps', 'close', closeStrip));
  strip.classList.add('paper-nav', 'stamp-strip');
  strip.hidden = true;
  strip.onkeydown = (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key) || e.target === stem) return;
    const i = stampButtons.indexOf(e.target as HTMLButtonElement);
    if (i < 0) return;
    e.preventDefault();
    stampButtons[(i + (e.key === 'ArrowLeft' ? -1 : 1) + stamps.length) % stamps.length]!.focus();
  };
  paper.append(view, tools, music, staffTools, bar, palette, strip);
  const ghost = el('canvas');
  ghost.style.pointerEvents = 'none';
  ghost.ariaHidden = 'true';
  ghost.style.opacity = '0.55';
  function coords(e: PointerEvent) {
    const r = canvas.getBoundingClientRect();
    return [
      ((e.clientX - r.left) * paper.clientWidth) / r.width,
      ((e.clientY - r.top) * paper.clientHeight) / r.height,
    ] as const;
  }
  function candidate(e: PointerEvent) {
    const [x, y] = coords(e);
    return placement(
      selected,
      ((x - frame.x) / frame.w) * 10000,
      ((y - frame.y) / frame.h) * 10000,
      d.ink,
      d.staff,
      d.spacing ?? 0.48,
      stem.value,
    );
  }
  function showPreview(e: PointerEvent) {
    if (!ghost.isConnected) canvas.after(ghost);
    if (ghost.width !== canvas.width || ghost.height !== canvas.height) {
      ghost.width = canvas.width;
      ghost.height = canvas.height;
    }
    const ctx = ghost.getContext('2d')!;
    ctx.setTransform(ink.getTransform());
    ctx.clearRect(0, 0, paper.clientWidth, paper.clientHeight);
    const s = candidate(e);
    renderStamp(ctx, s, frame, d.spacing ?? 0.48);
    if (d.staff && contact !== -1) {
      ctx.fillStyle = inks[d.ink]!;
      ctx.fillRect(0, frame.y + (s.points[1]! * frame.h) / 10000 - 1, paper.clientWidth, 2);
    }
  }
  function cancel() {
    contact = -1;
    ghost.remove();
  }
  canvas.onpointercancel = (e) => {
    if (e.pointerId === contact) cancel();
  };
  canvas.onpointerleave = () => {
    if (contact === -1) ghost.remove();
  };
  paper.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || (!stamping && strip.hidden) || !bar.hidden || !palette.hidden) return;
    e.stopImmediatePropagation();
    cancel();
    stamping = false;
    if (!strip.hidden) closeStrip();
    sync(false);
  });
  paper.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !palette.hidden) {
      e.stopPropagation();
      closePalette();
    }
    if (e.key === 'Escape' && !bar.hidden) {
      e.stopPropagation();
      closeView();
    }
    if (e.target === pan && zoom > 1 && e.key.startsWith('Arrow')) {
      e.preventDefault();
      offsetX += e.key === 'ArrowLeft' ? -0.1 : e.key === 'ArrowRight' ? 0.1 : 0;
      offsetY += e.key === 'ArrowUp' ? -0.1 : e.key === 'ArrowDown' ? 0.1 : 0;
      scale(zoom);
    }
  });
  controls.append(...colors, width, erase, back, forward, clear);
  body.append(paper);
  function sync(save = true) {
    music.ariaPressed = String(stamping);
    music.toggleAttribute('data-selected', stamping);
    music.dataset.hint = stamping ? stampLabels[selected] + ' · musical stamps' : 'Musical stamps';
    stampButtons.forEach((b, i) => (b.ariaPressed = String(stamping && stamps[i] === selected)));
    stem.disabled = !['half', 'quarter', 'eighth'].includes(selected);
    if (!stamping) ghost.remove();
    minus.disabled = pan.disabled = zoom === 1;
    plus.disabled = zoom === 6;
    fit.textContent = zoom === 1 ? 'Fit' : 'Fit · ' + Math.round(zoom * 100) + '%';
    pan.ariaDescription = zoom === 1 ? 'Zoom in to pan' : 'Drag the drawing or use arrow keys';
    view.dataset.hint =
      stylus.ariaPressed === 'true' ? 'Drawing view · Pen only' : 'Zoom, pan and pen input';
    spacing.hidden = !d.staff;
    spacing.value = String(d.spacing ?? 0.48);
    spacing.disabled = !!(history.length || redo.length);
    spacing.ariaDescription = staffTools.dataset.hint = spacing.disabled && d.staff
      ? 'Staff size locked to drawing · zoom to resize together'
      : d.staff ? 'Staff size · small, medium or large' : 'Show staff';
    paper.classList.toggle('staff', d.staff);
    staff.ariaPressed = String(d.staff);
    const marker = mark === 'highlight';
    colors.forEach((b, i) => {
      b.ariaPressed = String(i === d.ink);
      b.style.setProperty('--ink', (marker ? highlights : inks)[i]!);
      const color = marker && i === 0 ? 'Yellow' : ['Black', 'Red', 'Blue', 'Purple', 'Orange'][i];
      b.ariaLabel = color + (marker ? ' highlighter' : ' pen');
    });
    choices.forEach((b, i) => (b.ariaPressed = String(!stamping && d.ink !== -1 && marks[i - 1] === mark)));
    tools.replaceChildren(icon(mark ?? 'shapes'));
    tools.toggleAttribute('data-active', !!mark);
    tools.dataset.hint = mark ? labels[mark] + ' · change drawing tool' : 'Shapes and highlighter';
    erase.ariaPressed = String(d.ink === -1);
    width.style.setProperty('--size', Math.min(8, d.width) + 'px');
    back.disabled = !history.length;
    clear.disabled = !history.length && !redo.length;
    forward.disabled = !redo.length;
    if (save) changed();
  }
  function add(e: PointerEvent) {
    if (pointer !== e.pointerId || !active) return;
    const box = canvas.getBoundingClientRect(),
      p = active.points,
      from = Math.max(0, p.length - 2);
    const samples = e.getCoalescedEvents?.();
    const shape = active.mark && active.mark !== 'highlight';
    if (shape && p.length) {
      p.length = 2;
      points--;
    }
    for (const pt of !shape && samples?.length ? samples : [e]) {
      if (points >= maxPoints) break;
      p.push(
        Math.round(
          ((clamp((pt.clientX - box.left) / box.width, 0, 1) * paper.clientWidth - frame.x) / frame.w) *
            10000,
        ),
        Math.round(
          ((clamp((pt.clientY - box.top) / box.height, 0, 1) * paper.clientHeight - frame.y) / frame.h) *
            10000,
        ),
      );
      points++;
    }
    if (shape && p.length === 2) {
      p.push(p[0]!, p[1]!);
      points++;
    }
    draw(active, from, preview);
  }
  // Erasing a symbol is one edit. If the gesture starts just outside
  // it, discard the provisional rub so adjacent annotations stay intact.
  function removeStamp(e: PointerEvent) {
    const hit = [...coords(e)];
    for (let index = d.strokes.length - 1; index >= 0; index--) {
      const stroke = d.strokes[index]!;
      if (!stroke.stamp || !renderStamp(ink, stroke, frame, d.spacing ?? 0.48, hit)) continue;
      if (active) {
        d.strokes.pop();
        points -= active.points.length / 2;
        active = undefined;
        pointer = -1;
      }
      d.strokes.splice(index, 1);
      history.push({ stroke, index, removed: true });
      redo.length = 0;
      points--;
      paint();
      sync();
      return true;
    }
    return false;
  }
  canvas.onpointerdown = (e) => {
    if (contact !== -1 || active || drag || e.button !== 0 || !e.isPrimary) return;
    if (pan.ariaPressed === 'true') {
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    if (e.pointerType === 'touch' && stylus.ariaPressed === 'true') {
      if (!palette.hidden) closePalette();
      if (!strip.hidden) closeStrip();
      bar.hidden = false;
      view.ariaExpanded = 'true';
      return;
    }
    if (d.ink === -1 && removeStamp(e)) return;
    if (points + (mark && mark !== 'highlight' ? 2 : 1) > maxPoints || d.strokes.length >= maxStrokes) {
      notice('This drawing is full. Undo a stroke or start another whiteboard.');
      return;
    }
    if (!history.length && !redo.length) d.aspect = clamp(paper.clientWidth / paper.clientHeight, 0.005, 200);
    if (repaint || !d.strokes.length) {
      clearTimeout(repaint);
      paint();
    }
    if (stamping) {
      canvas.setPointerCapture((contact = e.pointerId));
      canvas.focus({ preventScroll: true });
      showPreview(e);
      return;
    }
    canvas.setPointerCapture((pointer = e.pointerId));
    active = { ink: d.ink, width: d.width, points: [] };
    if (mark) {
      active.mark = mark;
      const layer = el('canvas');
      layer.style.pointerEvents = 'none';
      layer.ariaHidden = 'true';
      if (mark === 'highlight') layer.style.opacity = '0.42';
      canvas.after(layer);
      preview = layer.getContext('2d')!;
      resizePreview();
    } else {
      redo.length = 0;
      d.strokes.push(active);
    }
    add(e);
  };
  let panFrame = 0;
  canvas.tabIndex = -1;
  canvas.onpointermove = (e) => {
    if (active?.ink === -1 && e.pointerId === pointer && removeStamp(e)) return;
    if (
      stamping &&
      !drag &&
      pan.ariaPressed !== 'true' &&
      (e.pointerId === contact || (contact === -1 && e.pointerType !== 'touch'))
    ) {
      showPreview(e);
      return;
    }
    if (drag && e.pointerId === drag.id) {
      const r = canvas.getBoundingClientRect();
      offsetX += (e.clientX - drag.x) / r.width;
      offsetY += (e.clientY - drag.y) / r.height;
      drag.x = e.clientX;
      drag.y = e.clientY;
      if (!panFrame)
        panFrame = requestAnimationFrame(() => {
          panFrame = 0;
          scale(zoom);
        });
    } else add(e);
  };
  canvas.onpointerup = (e) => {
    if (contact === e.pointerId) {
      cancel();
      const [x, y] = coords(e);
      if (!stamping || x < 0 || x > paper.clientWidth || y < 0 || y > paper.clientHeight) return;
      const stroke = candidate(e);
      history.push({ stroke, index: d.strokes.length });
      d.strokes.push(stroke);
      redo.length = 0;
      points++;
      draw(stroke);
      const last = extents([stroke]);
      bounds.extentX = Math.max(last.extentX, bounds.extentX);
      bounds.extentY = Math.max(last.extentY, bounds.extentY);
      sync();
      return;
    }
    if (active?.mark && active.mark !== 'highlight') add(e);
  };
  canvas.onlostpointercapture = (e) => {
    if (e.pointerId === contact) cancel();
    if (e.pointerId === drag?.id) drag = undefined;
    if (e.pointerId === pointer) {
      if (active) {
        if (preview) {
          preview.canvas.remove();
          preview = undefined;
          const [x, y, endX, endY] = active.points;
          if (active.mark !== 'highlight' && x === endX && y === endY) {
            points -= 2;
            active = undefined;
            pointer = -1;
            return;
          }
          redo.length = 0;
          d.strokes.push(active);
          draw(active);
        }
        history.push({ stroke: active, index: d.strokes.length - 1 });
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
    if (zoom === 1 && paper.closest('.resizing') && d.aspect && paper.clientWidth && paper.clientHeight) {
      const w = paper.clientWidth,
        h = paper.clientHeight;
      const next = project(bounds, d.aspect, w, h);
      const scale = next.h / frame.h;
      // Counter the independent CSS stretch on each axis until the next
      // high-resolution paint. Keep the staff in the same coordinate space.
      canvas.style.transform =
        'scale(' + ((frame.w + frame.x * 2) * scale) / w + ',' + ((frame.h + frame.y * 2) * scale) / h + ')';
      paper.style.setProperty('--staff-height', next.h * (d.spacing ?? 0.48) + 'px');
      repaint = window.setTimeout(paint, 100);
    } else paint();
  });
  observer.observe(paper);
  dispose(() => {
    clearTimeout(repaint);
    cancelAnimationFrame(panFrame);
    observer.disconnect();
  });
  sync(false);
}
