import { createTunerFeedback } from './feedback.ts';
import { rawPitchReading, TUNER_ACCURACIES, type PracticeStore } from './state.ts';

// One clock and evidence policy for the practice tuner and classroom display.
export function tunerAnimation(
  store: PracticeStore,
  render: (
    result: ReturnType<ReturnType<typeof createTunerFeedback>['update']>,
    live: boolean,
    accuracy: { scale: number },
  ) => void,
  enabled = () => true,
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
    const key = `${state.a4}:${state.transposition}:${state.tunerAccuracy}`;
    if (live !== wasLive || key !== calibrationKey) animation.reset();
    wasLive = live;
    calibrationKey = key;
    const result = animation.update(
      now,
      reliable ? { note: rawReading.concertNote, cents: rawReading.cents } : null,
      live && fresh && state.micStatus === 'no-signal',
      accuracy.scale,
    );
    render(result, live, accuracy);
    if (!document.hidden && live && enabled()) frame = requestAnimationFrame(animate);
  }
  const wake = () => {
    if (!frame && !document.hidden && enabled()) frame = requestAnimationFrame(animate);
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
