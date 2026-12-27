import { createTunerFeedback, isInTune } from './feedback.ts';
import { pitchReading, rawPitchReading, TUNER_ACCURACIES, type PracticeStore } from './state.ts';

// One clock, evidence policy and in-tune state for the practice tuner and classroom display.
// In tune means close to the target, which is the note's center unless the player moved it.
// Words and styling must come from `result.inTune`, never from comparing cents again.
export function tunerAnimation(
  store: PracticeStore,
  render: (
    result: ReturnType<ReturnType<typeof createTunerFeedback>['update']>,
    live: boolean,
  ) => void,
) {
  const animation = createTunerFeedback();
  let frame = 0;
  let wasLive = false;
  let calibrationKey = '';
  function animate(now: number) {
    frame = 0;
    const state = store.get();

    const rawReading = rawPitchReading(state);
    const live = ['listening', 'unreliable', 'no-signal'].includes(state.micStatus);
    const fresh = now - state.pitchUpdatedAt < 250;
    const reliable = live && fresh && state.micStatus === 'listening' && rawReading !== null;
    const accuracy = TUNER_ACCURACIES.find((option) => option.value === state.tunerAccuracy)!;
    const key = `${state.a4}:${state.transposition}:${state.tunerAccuracy}:${state.tunerTarget}`;
    if (live !== wasLive || key !== calibrationKey) animation.reset();
    wasLive = live;
    calibrationKey = key;
    const result = animation.update(
      now,
      reliable ? { note: rawReading.concertNote, cents: rawReading.cents - state.tunerTarget } : null,
      live && fresh && state.micStatus === 'no-signal',
      accuracy,
    );
    // A typed sample has no hold: it is simply in tune or not, always judged afresh.
    const sample = live ? null : pitchReading(state);
    render(sample ? { ...result, inTune: isInTune(sample.cents - state.tunerTarget, accuracy) } : result, live);
    if (!document.hidden && live) frame = requestAnimationFrame(animate);
  }
  const wake = () => {
    if (!frame && !document.hidden) frame = requestAnimationFrame(animate);
  };
  const visibilityChanged = () => {
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
      animation.reset();
    } else wake();
  };
  document.addEventListener('visibilitychange', visibilityChanged);
  return {
    wake,
    get live() {
      return wasLive;
    },
    dispose() {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', visibilityChanged);
    },
  };
}
