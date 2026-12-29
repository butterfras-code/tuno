import { TUNER_ACCURACIES } from '../../src/music/tool-options.ts';
import { createTunerFeedback, TUNER_FEEDBACK } from '../../src/practice/feedback.ts';
import { showCelebration } from '../../src/shared/ui/celebration.ts';
import { signature } from '../../src/official/shared/ui/signature.ts';
import { classicDrummer, classicForeman, storyDrummer, storyForeman } from '../../src/official/shared/ui/squirrel-roles.ts';
import { toolSvg } from '../../src/official/apps/rhythm-craft/construction-buddy.ts';
import { hardHat } from '../../src/official/shared/ui/hard-hat.ts';
import { stroke } from '../../src/official/shared/ui/uno/story/drum.js';
import { storyPair, classicPair } from '../../src/official/shared/ui/squirrel-performer.ts';
import { durations } from '../../src/official/shared/ui/squirrels/index.js';
import '../../src/shared/ui/celebration.css';
import '../../src/official/shared/ui/uno.css';

// Record cue changes from a steady synthetic note. Scrubbing backwards uses
// the same decisions as playing forwards, without opening the microphone.
export const sustainedDuration = TUNER_FEEDBACK.holdMs + durations.highFive + 750;
const lean = { amount: 1, cents: 0, hearing: true, glad: 1 };
const companion = storyPair.companion;
const feedback = createTunerFeedback();
const track = [];
for (let time = 0; time <= sustainedDuration; time += 10) {
  const { pose } = feedback.update(time, { note: 69, cents: 0 }, false, TUNER_ACCURACIES[0]);
  const last = track.at(-1);
  if (last?.pose === pose) continue;
  const offset = last && time - last.time;
  const from = last ? last.act.at(offset).pose : companion.asleep;
  const carry = pose === 'happy' && offset < last.act.end ? { ...last.act, offset } : undefined;
  const act = companion.perform({ value: pose, from, carry, lean, tuner: true, duration: 460, contact: 450, lead: 0 });
  track.push({ pose, time, act });
}
// Both styles use the live companion's poses. Construction and paper take the same joint targets.
export function sustained(age, still) {
  if (still) return companion.shown('catch');
  const cue = track.findLast(change => age >= change.time);
  const { pose, flight } = cue.act.at(age - cue.time);
  return companion.aim(companion.listen(pose, lean), flight);
}
// The real tuner supplies its own gauge. In the Workshop this small dial
// sits in the same SVG as the faces, so it also travels with pins and notes.
export function withNeedle(svg, cents, ink) {
  const stroke = ink ? '#141414' : '#24524a';
  const paper = ink ? '#fff' : '#fffae9';
  const marks = Array.from({ length: 11 }, (_, i) =>
    `<path d="M0 -402v${i % 5 ? 18 : 29}" transform="rotate(${(i - 5) * 11})"/>`).join('');
  return svg.replace(/data-drawing="([^"]+)">/, (_, name) =>
    `data-drawing="${name}/dial"><g data-part="pitch-dial" transform="translate(500 445) scale(1.16 1)" fill="none" stroke="${stroke}" stroke-linecap="round">
      <path d="M-319 -224A390 390 0 0 1 319 -224" stroke-width="60" opacity=".78"/>
      <path d="M-319 -224A390 390 0 0 1 319 -224" stroke-width="51" stroke="${paper}"/>
      <path d="M-38 -388A390 390 0 0 1 38 -388" stroke="${ink ? '#ccc' : '#90ce84'}" stroke-width="49" stroke-linecap="butt"/>
      <g stroke-width="6">${marks}</g>
      <g data-part="needle" transform="rotate(${cents * 11 / 10})">
        <path d="M-12 0L-5 -384H5L12 0Z" fill="${stroke}"/>
        <circle cy="-390" r="14" fill="${ink ? '#fff' : '#ffca51'}" stroke-width="6"/>
      </g></g>`);
}
export function practiceDrawing(family, pose) {
  const buddy = family === 'classic' ? classicPair.companion : storyPair.companion;
  return buddy.picture(pose, buddy.FRAME.practice);
}

export function onDuty({ family, act, time, still }, period) {
  const classic = family === 'classic';
  if (act === 'drum') {
    const drummer = classic ? classicDrummer : storyDrummer;
    const since = time % (2 * period);
    return drummer(still ? {} : { left: stroke(since), right: stroke(since - period) });
  }
  const builder = classic ? classicForeman : storyForeman;
  const scenes = [['house', 'idle'], ['toy', 'focused'], ['bed', 'anticipate'], ['food', 'celebrate']];
  const [tool, mood] = scenes[still ? 0 : Math.min(3, Math.floor(time / 1500))];
  return builder.foreman({
    tool: toolSvg(tool, classic), helmet: hardHat(classic),
    mood, time, pose: builder.attitude(mood), bounce: builder.lively(mood),
  }).replace(/data-drawing="([^"]+)"/, 'data-drawing="$1/' + tool + '"');
}

export function celebrate(big, complete) {
  if (document.querySelector('.celebration')) return;
  const close = document.createElement('button');
  close.className = 'symbol';
  close.textContent = 'Close';
  return showCelebration('Squirrels', big ? 'Encore!' : 'Bravo!', close, undefined, {
    act: big ? signature('Squirrels') : undefined, complete,
  });
}
