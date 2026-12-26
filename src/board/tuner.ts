import type { AudioController } from '../audio/controller.ts';
import { TRANSPOSITIONS, TUNER_ACCURACIES, TUNER_VIEWS, type TunerAccuracy, type TunerView } from '../music/tool-options.ts';
import type { PracticeStore } from '../practice/state.ts';
import { community, companionNames } from '../shared/brand/names.ts';
import { buddies, getBuddy, type Buddy } from '../shared/theme/buddy.ts';
import { numberInput, select } from '../shared/ui/components.ts';
import { stageScale } from '../ui/tuner/room.ts';
import { tunerStage } from '../ui/tuner/stage.ts';
import type { Of } from './model.ts';
import { el, quick, type View } from './ui.ts';

/** The Tuner's own stage in a Show & Tail panel. The panel adds the settings and saves them with the board. */
export function tunerPanel(store: PracticeStore, audio: AudioController, d: Of<'tuner'>, view: View) {
  const { body, controls, changed, dispose } = view;
  let friend: Buddy = !d.buddy || d.buddy === 'off' ? getBuddy() : d.buddy;
  if (community) friend = 'Uno';
  const stage = tunerStage(store, audio, { prefix: 'display-tuner-', buddy: () => friend });
  const host = el('div', 'tuner-host');
  host.append(stage.node);
  body.append(host);
  const observer = new ResizeObserver(() => {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    const scale = stageScale(w, h);
    Object.assign(stage.node.style, { width: w / scale + 'px', height: h / scale + 'px', transform: `scale(${scale})` });
  });
  observer.observe(host);

  function apply() {
    store.dispatch({
      type: 'settings',
      value: { a4: d.a4, transposition: d.transposition, showUno: d.buddy !== 'off' },
    });
    store.dispatch({ type: 'tuner-accuracy', value: d.accuracy });
    store.dispatch({ type: 'tuner-view', value: d.view ?? 'dial' });
  }
  apply();

  const looks = quick('View', select(TUNER_VIEWS));
  looks.value = d.view ?? 'dial';
  looks.onchange = () => {
    // Boards on the usual view keep the fields older builds know.
    if (looks.value === 'dial') delete d.view;
    else d.view = looks.value as TunerView;
    apply();
    changed();
  };
  const choices = (community ? (['Uno'] as const) : buddies).map((value) => ({ value, label: companionNames[value] }));
  const buddy = quick('Tuner buddy', select([...choices, { value: 'off', label: 'Hide buddy' }]));
  buddy.value = d.buddy === 'off' ? 'off' : friend;
  buddy.onchange = () => {
    d.buddy = buddy.value as NonNullable<typeof d.buddy>;
    if (d.buddy !== 'off') friend = d.buddy;
    apply();
    stage.recast();
    changed();
  };
  const a4 = quick('A4 · Hz', numberInput(400, 480, d.a4, 'any'), 'Reference pitch · A4 in Hz');
  const keyNames: Record<number, string> = { 0: 'C', 2: 'B♭', 9: 'E♭', 7: 'F' };
  const trans = quick(
    'Transposition',
    select(TRANSPOSITIONS.map(({ value }) => ({ value, label: keyNames[value]! }))),
  );
  trans.value = String(d.transposition);
  const accuracy = quick('Accuracy', select(TUNER_ACCURACIES));
  accuracy.value = d.accuracy;
  const reference = el('label', 'reference', 'A4');
  reference.append(a4);
  function describe() {
    trans.dataset.hint = 'Transposition · ' + TRANSPOSITIONS.find((t) => t.value === d.transposition)!.label;
    accuracy.dataset.hint = 'Accuracy · ' + d.accuracy;
  }
  describe();
  a4.onchange = trans.onchange = accuracy.onchange = () => {
    if (!a4.reportValidity()) a4.value = String(d.a4);
    d.accuracy = accuracy.value as TunerAccuracy;
    d.a4 = a4.valueAsNumber;
    d.transposition = Number(trans.value);
    describe();
    apply();
    changed();
  };
  controls.append(reference, trans, accuracy, looks, buddy);

  // Putting the panel away is leaving the Tuner: the microphone stops and the target returns to the center.
  const leave = () => {
    audio.stopMic();
    store.dispatch({ type: 'tuner-target', value: 0 });
  };
  view.onHide = leave;
  const unsubscribe = store.subscribe(stage.update);
  dispose(() => {
    unsubscribe();
    observer.disconnect();
    stage.dispose();
    leave();
  });
}
