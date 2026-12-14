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
  let draft = initial, reset = false, tested = false;
  let mode: 'edit' | 'capture' | 'test' = 'edit';
  let ready = true;
  const edgeButtons = (['left','bottom','right'] as const).map(edge => {
    const control = button(edge[0]!.toUpperCase()+edge.slice(1), () => {
      if (draft.edge !== edge) change({...draft,edge,shape:undefined});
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
  const calibrate = button('Rest fingers', () => { mode = 'capture'; ready = tested = false; draw(); });
  const auto = button('Reset to automatic', () => { change(automatic(chart,bounds)); reset = true; draw(); });
  const test = button('Test', () => { mode = mode === 'test' ? 'edit' : 'test'; draw(); });
  const apply = button('Apply', () => {
    saveFit(chart,bounds,reset ? undefined : draft);
    dialog.close();
  },true);
  const cancel = button('Cancel', () => dialog.close());
  settings.append(edges,fine);
  actions.append(calibrate,auto,test,apply,cancel);
  guide.append(title,settings,message,actions);
  dialog.append(plane,guide);
  document.body.append(dialog);
  function change(next: Fit) {
    draft = next; reset = tested = false; ready = true; mode = 'edit'; draw();
  }
  function draw() {
    const g = place(chart,bounds,draft);
    dialog.dataset.edge = draft.edge;
    settings.hidden = mode !== 'edit';
    calibrate.hidden = mode !== 'edit';
    edgeButtons.forEach((b,i) => b.setAttribute('aria-pressed', String(['left','bottom','right'][i] === draft.edge)));
    reverse.setAttribute('aria-pressed',String(draft.flip));
    fields.forEach(sync => sync());
    test.textContent = mode === 'test' ? 'Edit' : 'Test';
    test.disabled = !ready || !g || !!contacts.size;
    const need = chart.fingers.length;
    const limited = navigator.maxTouchPoints < need;
    message.textContent = !g ? 'Spread the pads or choose another edge.'
      : mode === 'test' ? 'Try the pads or '+chart.fingers.map(f => f.key.toUpperCase()).join(' · ')+'. No answers are scored.'
      : mode === 'capture' ? ready ? 'Lift your fingers, then test the fit.'
      : contacts.size >= need ? 'Spread your fingers. Match the thumb side shown.'
      : 'Rest '+need+' fingers together'+(chart.thumb ? ', including your thumb' : '')+'. '+contacts.size+' of '+need
      : limited ? 'Use Fine adjustments if your screen cannot track '+need+' touches.' : 'Choose an edge or rest your fingers to fit.';
    if (g?.changes.length) message.textContent += ' '+g.changes.join(' ');
    pads.forEach((pad,i) => {
      pad.hidden = !g;
      if (!g) return;
      const [x,y] = g.points[i]!;
      Object.assign(pad.style,{left:x+'px',top:y+'px',width:g.size+'px',height:g.size+'px'});
      const hit = [...contacts.values()].some(([a,b]) => Math.max(Math.abs(x-a),Math.abs(y-b)) <= g.size/2);
      pad.classList.toggle('lit',hit);
      if (mode === 'test' && hit) tested = true;
    });
    apply.disabled = !ready || !g || !!contacts.size || (!tested && !reset);
  }
  function contact(event: PointerEvent) {
    contacts.set(event.pointerId,[event.clientX,event.clientY]);
    if (mode === 'capture' && !(ready && contacts.size < chart.fingers.length)) {
      const next = capture(chart,bounds,draft,[...contacts.values()]);
      ready = !!next && !!place(chart,bounds,next);
      if (ready && next) { draft = next; reset = false; }
    }
    draw();
  }
  plane.onpointerdown = e => { e.preventDefault(); plane.setPointerCapture(e.pointerId); contact(e); };
  plane.onpointermove = e => { if (contacts.has(e.pointerId)) contact(e); };
  plane.onpointerup = plane.onpointercancel = plane.onlostpointercapture = e => {
    if (!contacts.delete(e.pointerId)) return;
    if (e.type !== 'pointerup') { tested = false; if (mode === 'capture') ready = false; }
    draw();
  };
  dialog.onkeyup = e => {
    e.stopPropagation();
    const index = chart.fingers.findIndex(f => f.key === e.key.toLowerCase());
    if (mode === 'test' && index >= 0) pads[index]!.classList.remove('lit');
  };
  dialog.onkeydown = e => {
    e.stopPropagation();
    if (mode !== 'test') return;
    const index = chart.fingers.findIndex(f => f.key === e.key.toLowerCase());
    if (index < 0) return;
    e.preventDefault(); tested = true; draw(); pads[index]!.classList.add('lit');
  };
  const close = () => dialog.close();
  window.addEventListener('resize',close);
  dialog.onclose = () => {
    window.removeEventListener('resize',close); dialog.remove(); finish();
  };
  draw(); dialog.showModal();
  return close;
}
