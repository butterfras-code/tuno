import { el, button } from '../ui/components.ts';
import type { HandChart } from './fingering-layout.ts';
import { automatic, capture, place, saveFit, type Bounds, type Fit, type Point } from './hand-geometry.ts';

/** A modal replica never sends contact changes to the recognition policy. */
export function editHand(chart: HandChart, bounds: Bounds, initial: Fit, finish: () => void) {
  const dialog = el('dialog','hand-editor');
  dialog.setAttribute('aria-label','Fit to my hand');
  const plane = el('div','hand-plane');
  const guide = el('div','hand-guide');
  const title = el('strong','','Fit to my hand');
  const message = el('p');
  message.setAttribute('role','status');
  const settings = el('div','hand-settings');
  const edges = el('div','hand-options');
  const actions = el('div','hand-options');
  const contacts = new Map<number, Point>();
  const pads = chart.fingers.map(f => {
    const pad = el('span','hand-sample',f.label);
    pad.setAttribute('aria-label',f.accessibleLabel);
    plane.append(pad);
    return pad;
  });
  const markers = new Map<number, HTMLElement>();
  const keys = new Set<string>();
  const need = chart.fingers.length;
  let draft = initial, reset = false, captured = false;
  let problem = '';
  let mode: 'edit' | 'capture' | 'test' = 'edit';
  let ready = true, changed = false;
  const edgeButtons = (['left','bottom','right'] as const).map(edge => {
    const control = button(edge[0]!.toUpperCase()+edge.slice(1), () => {
      if (draft.edge !== edge) change({...draft,edge,shape:undefined,fullEdge:false});
    });
    edges.append(control);
    return control;
  });
  const reverse = button('Reverse order', () => change({...draft,flip:!draft.flip,
    shape:draft.shape?.map(([x,y]) => [-x,-y])}));
  edges.append(reverse);
  const fine = el('details');
  fine.append(el('summary','','Fine adjustments'));
  const fields = ([
    ['size','Target size',48,124], ['pitch','Finger spacing',48,165],
    ['reach','Nearest center',34,Math.max(bounds.height,bounds.width)], ['along','Along edge',0,100],
  ] as const).map(([field,label,min,max]) => {
    const row = el('label'), caption = el('span'), slider = el('input');
    slider.type = 'range'; slider.min = String(min); slider.max = String(max); slider.step = '0.5';
    slider.oninput = () => change({...draft,[field]:slider.valueAsNumber});
    row.append(caption,slider); fine.append(row);
    return () => {
      slider.value = String(draft[field]);
      caption.textContent = label+' · '+Math.round(draft[field])+(field === 'along' ? '%' : ' px');
    };
  });
  const auto = button('Reset to automatic', () => change(automatic(chart,bounds),true));
  const test = button('Test', () => {
    mode = mode === 'test' ? 'edit' : 'test';
    keys.clear(); draw();
  });
  const apply = button('Apply', () => {
    saveFit(chart,bounds,reset ? undefined : { ...draft, from: undefined });
    dialog.close();
  },true);
  const cancel = button('Cancel', () => dialog.close());
  settings.append(edges,fine);
  actions.append(apply,test,auto,cancel);
  guide.append(title,settings,message,actions);
  dialog.append(plane,guide);
  document.body.append(dialog);
  function change(next: Fit, automaticReset = false) {
    draft = next; changed = true; reset = automaticReset; captured = false; problem = ''; ready = true; mode = 'edit'; draw();
  }
  function draw() {
    const g = place(chart,bounds,draft);
    dialog.dataset.edge = draft.edge;
    settings.hidden = mode === 'test';
    edgeButtons.forEach((b,i) => b.setAttribute('aria-pressed', String(['left','bottom','right'][i] === draft.edge)));
    reverse.setAttribute('aria-pressed',String(draft.flip));
    fields.forEach(sync => sync());
    test.textContent = mode === 'test' ? 'Edit' : 'Test';
    test.disabled = !ready || !g || !!contacts.size;
    const instruction = 'Rest '+need+' fingers together'+(chart.thumb ? ', including your thumb' : '')+' on the '+draft.edge+' edge.';
    const hint = mode === 'test' ? 'Try the pads or '+chart.fingers.map(f => f.key.toUpperCase()).join(' · ')+'. No answers are scored.'
      : problem || (!g ? 'Spread the pads or choose another edge.'
      : captured ? 'Handprint ready. Apply or place your fingers again.'
      : contacts.size ? instruction+' '+contacts.size+' of '+need+'.'
      : instruction+(navigator.maxTouchPoints < need ? ' You can also use Fine adjustments.' : ''));
    const text = hint + (ready && g?.changes.length ? ' '+g.changes.join(' ') : '');
    if (message.textContent !== text) message.textContent = text;
    pads.forEach((pad,i) => {
      pad.hidden = !g || !ready;
      if (!g) return;
      const [x,y] = g.points[i]!;
      Object.assign(pad.style,{left:x+'px',top:y+'px',width:g.size+'px',height:g.size+'px'});
      const hit = [...contacts.values()].some(([a,b]) => Math.max(Math.abs(x-a),Math.abs(y-b)) <= g.size/2);
      pad.classList.toggle('lit',hit || keys.has(chart.fingers[i]!.key));
    });
    apply.disabled = !changed || !ready || !g;
  }
  function contact(event: PointerEvent) {
    const id = event.pointerId;
    contacts.set(id,[event.clientX,event.clientY]);
    const marker = markers.get(id) ?? el('span','hand-contact');
    if (!markers.has(id)) { markers.set(id,marker); plane.append(marker); }
    marker.style.left = event.clientX+'px';
    marker.style.top = event.clientY+'px';
    if (mode !== 'test') {
      mode = 'capture';
      const next = capture(chart,bounds,draft,[...contacts.values()]);
      ready = captured = !!next && !!place(chart,bounds,next);
      if (ready && next) { draft = next; changed = true; reset = false; }
      problem = contacts.size > need ? 'Use only '+need+' fingers.'
        : contacts.size !== need || ready ? ''
        : !next && chart.thumb ? 'Check the thumb side and spread your fingers a little.'
        : !next ? 'Place your fingers along the '+draft.edge+' edge.'
        : 'Pads need 48 px each. Spread close fingers a little and try again.';
    }
    draw();
  }
  plane.onpointerdown = e => { e.preventDefault(); plane.setPointerCapture(e.pointerId); contact(e); };
  plane.onpointermove = e => {
    if (contacts.has(e.pointerId) && !(mode === 'capture' && captured && contacts.size < need)) contact(e);
  };
  plane.onpointerup = plane.onpointercancel = plane.onlostpointercapture = e => {
    if (!contacts.delete(e.pointerId)) return;
    markers.get(e.pointerId)?.remove(); markers.delete(e.pointerId);
    if (mode === 'capture' && e.type !== 'pointerup') {
      ready = captured = false;
      problem = 'Touch interrupted. Place your fingers again.';
    }
    if (!contacts.size && mode === 'capture') mode = 'edit';
    draw();
  };
  dialog.onkeyup = e => {
    e.stopPropagation();
    if (keys.delete(e.key.toLowerCase())) draw();
  };
  dialog.onkeydown = e => {
    e.stopPropagation();
    const key = e.key.toLowerCase();
    if (mode !== 'test' || !chart.fingers.some(f => f.key === key)) return;
    e.preventDefault(); keys.add(key); draw();
  };
  const close = () => dialog.close();
  window.addEventListener('resize',close);
  dialog.onclose = () => {
    window.removeEventListener('resize',close); dialog.remove(); finish();
  };
  draw(); dialog.showModal();
  return close;
}
