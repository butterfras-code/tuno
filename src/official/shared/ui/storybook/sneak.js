// Tiptoeing on and off, for the Show & Tail noise meter. No new drawing: Uno's and Trooper's walks and Daisy's trot from
// Yard Guard, taken slowly, each in the frame of the buddy's own seat on the board so one can hand over to the other.
import * as Uno from '../uno/story/acting.js';
import { trot, WALK } from '../uno/story/trot.js';
import * as Trooper from '../trooper/acting.js';
import { body, GROUND, WALK as PACE } from '../trooper/walk.js';
import * as Daisy from '../daisy/acting.js';
import { BODY, GAITS, runner } from '../daisy/run.js';

const inside = (svg) => svg.slice(svg.indexOf('>') + 1, svg.lastIndexOf('</svg>'));
const wide = (frame) => Number(frame.split(' ')[2]);
const framed = (name, frame, art) =>
  `<svg xmlns="http://www.w3.org/2000/svg" data-drawing="${name}/sneak" viewBox="${frame}" role="img"><g stroke-linejoin="round" stroke-linecap="round">${art}</g></svg>`;

// Trooper's walk is drawn a little larger than he sits, as in his Yard Guard exit.
const TROOPER = 0.94;
// The floor under Daisy's shoulder when she sits facing right, as in her zoomies.
const SHOULDER = [748, 745];

/**
 * `stride` is how much floor one full stride covers, in widths of the drawing. `phase` counts strides and `run` is the
 * length of the step, 0 standing to 1. The page moves him, by exactly the floor his feet cover, so a planted paw stays put.
 */
export const sneaks = {
  Uno: {
    faces: -1,
    stride: WALK / wide(Uno.FRAME.bed),
    at: (phase, run) =>
      framed('uno', Uno.FRAME.bed, `<g transform="translate(18 -35)">${inside(trot(phase, { walk: true, run, joy: 0.75, mouth: 0.1 }))}</g>`),
  },
  Trooper: {
    faces: -1,
    stride: (PACE * TROOPER) / wide(Trooper.FRAME.bed),
    at: (phase, run) =>
      framed(
        'trooper',
        Trooper.FRAME.bed,
        `<g transform="translate(-34 ${1004 - GROUND * TROOPER}) scale(${TROOPER})">${body({ phase, run, neck: 34 - 14 * run, pitch: -2, look: { gaze: [-4, 0], ear: -4, worry: 0, mouth: 0.1 }, uid: 'trooper-w' }).svg}</g>`,
      ),
  },
  Daisy: {
    faces: 1,
    stride: (GAITS.trot.length * BODY) / wide(Daisy.FRAME.bed),
    at: (phase, run) =>
      framed(
        'daisy',
        Daisy.FRAME.bed,
        `<g transform="translate(${SHOULDER.join(' ')})">${runner({ gait: 'trot', phase, right: true, rest: 1 - run, look: { gaze: [4, 0], mouth: 0.1, tongue: 0, brow: 3, ear: 4 }, id: 'sneak' }).svg}</g>`,
      ),
  },
};
