import { calibrate, evaluate, median } from './analysis.ts';
import type { AudioInfo } from '../../shared/audio/attacks/capture.ts';
import type { Mode, Schedule, Settings } from './audio.ts';
import { similarityThreshold } from '../../shared/audio/attacks/signal.ts';
import type { Observed } from '../../shared/audio/attacks/signal.ts';

export type Calibration = ReturnType<typeof calibrate>;
export function trial(mode: Mode, settings: Settings, audio: AudioInfo, plan: Schedule,
  candidates: Observed[], ambient: number[], calibration: Calibration | null) {
  if (mode === 'Calibration') calibration = calibrate(plan.clicks, candidates);
  const offset = (calibration?.offsetMs ?? 0) + settings.manualMs;
  // Keep an identical cohort for both views. Count-in candidates stay in the export.
  const start = plan.start - Math.min(30 / settings.bpm, settings.windowMs / 1000);
  const events = candidates.filter(x => x.time >= start && x.time < plan.end + Math.max(0, offset / 1000));
  const detected = events.filter(x => !x.suppressed);
  const likelyClick = (x: Observed) => (x.correlation ?? 0) >= similarityThreshold;
  const raw = evaluate(plan.expected, detected, 0, settings.windowMs);
  const adjusted = calibration?.offsetMs != null || settings.manualMs !== 0
    ? evaluate(plan.expected, detected, offset, settings.windowMs) : null;
  const matched = (adjusted ?? raw).beats.filter(b => b && likelyClick(detected[b.index]!)).length;
  // A rejected non-sweep following a sweep may be a real clap lost to debounce.
  // This is evidence for review, never ground truth about who made the sound.
  let lastAccepted: Observed | undefined;
  let possibleMasking = 0;
  for (const event of candidates) {
    if (!event.suppressed) lastAccepted = event;
    else if (event.time >= start && lastAccepted && likelyClick(lastAccepted) && !likelyClick(event)) possibleMasking++;
  }
  return { mode, settings, audio, plan, ambientRms: ambient.length ? median(ambient) : null,
    calibration, candidates, detected, raw, adjusted, notes: '', latencyWarning: '',
    interference: { falsePositives: mode === 'Silence' ? detected.length : null,
      clickLike: detected.filter(likelyClick).length, similarityThreshold,
      refractoryRejected: events.length - detected.length, possibleMasking, hypotheticalMatchedLoss: matched } };
}
export type Trial = ReturnType<typeof trial>;

export function format(value: number | undefined | null) {
  return value == null ? '—' : value.toFixed(1);
}
export function calibrationText(c: Calibration) {
  const { ms } = c;
  return `${c.detected}/${c.emitted} waveform matches · ${c.amplitudeHits} amplitude hits · ${c.confidence} confidence. ` +
    (ms ? `Median ${format(ms.median)} ms · range ${format(ms.min)} to ${format(ms.max)} ms · SD ${format(ms.sd)} ms · ${c.outliers} outliers. ` : '') +
    (c.offsetMs == null ? 'No offset applied. Try speakers, disable processing and keep the room quiet.' : '');
}
export function summary(t: Trial) {
  const s = t.settings;
  const lines = [`${t.mode} · ${s.output} · ${s.processing ? 'processing requested' : 'processing off requested'} · ${s.bpm} BPM · ${s.measures} bars · ${s.sound}`];
  if (t.ambientRms != null) lines.push(`Measured room floor ${format(Math.max(-90, 20 * Math.log10(t.ambientRms)))} dBFS · sensitivity ${s.sensitivity} · gap ${s.intervalMs} ms · match ±${s.windowMs} ms`);
  if (t.latencyWarning) lines.push(t.latencyWarning);
  if (t.calibration) lines.push(calibrationText(t.calibration));
  if (t.mode !== 'Calibration') {
    for (const [name, result] of [['Raw', t.raw], ['Adjusted', t.adjusted]] as const) {
      if (!result) continue;
      lines.push(`${name} (subtract ${format(result.offsetMs)} ms) · ${result.detected} detected / ${result.expected} expected · ${result.matched} matched · ${result.missed} missed · ${result.extra} extra`);
      if (result.ms) lines.push(`Mean ${format(result.ms.mean)} ms · absolute mean ${format(result.ms.absoluteMean)} ms · median ${format(result.ms.median)} ms · SD ${format(result.ms.sd)} ms · max deviation ${format(result.ms.largest)} ms`);
    }
    if (t.mode === 'Silence') lines.push(`${t.interference.falsePositives} false positives`);
    lines.push(`${t.interference.clickLike} click-like · ${t.interference.refractoryRejected} rejected by interval · ${t.interference.possibleMasking} possible attacks masked by clicks. Excluding click-like hits would flag ${t.interference.hypotheticalMatchedLoss} matches.`);
  }
  return lines.join('\n');
}
