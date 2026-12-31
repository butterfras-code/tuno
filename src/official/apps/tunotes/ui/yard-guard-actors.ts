import type { ThreatKind } from '../../../../apps/tunotes/engine/yard-guard.ts';
import { PERCH, perched } from '../../../shared/ui/squirrels/perch.js';
import { strangers } from '../../../shared/ui/squirrels/stranger.js';

type Brush = CanvasRenderingContext2D;
/** Who is on the branch, in the order they arrive. Steph and Carl come once each. Everyone after them is the same plain squirrel. */
const cast = ['steph', 'carl', 'stranger'] as const;
/** From holding on to letting go. */
const STEPS = [0, 0.5, 1];

// Compile the silhouettes once per scene. Each layer is a flat ink or paint shape.
function illustration(...layers: [string, string][]) {
  const shapes = layers.map(([color, outline]) => ({ color, path: new Path2D(outline) }));
  return (c: Brush) => {
    for (const { color, path } of shapes) {
      c.fillStyle = color;
      c.fill(path);
    }
  };
}

export function createYardActors() {
  const drops = {
    acorn: illustration(
      ['#ac6733', 'M-10 -6 Q-14 7 -3 14 L0 18 L3 14 Q15 10 11 -4 Z'],
      ['#df9c54', 'M-8 -4 Q-10 5 -4 9 Q-6 3 -3 -3 Z'],
      ['#593d30', 'M-14 -3 Q-15 -12 -4 -13 Q-6 -17 -3 -19 L0 -18 L0 -13 Q10 -16 14 -8 L14 -6 Q3 0 -14 -1 Z'],
      ['#947252', 'M-11 -8 Q-8 -13 -1 -11 L-3 -9 Z'],
    ),
    pinecone: illustration(
      ['#584236', 'M-1 -22 L4 -18 L9 -17 L10 -12 L15 -11 L14 -5 L18 -2 L15 4 L17 7 L11 12 L10 16 L1 21 L-6 18 L-13 13 L-12 9 L-17 5 L-15 0 L-17 -4 L-12 -8 L-13 -12 L-7 -14 Z'],
      ['#ae8054', 'M-8 -12 L0 -16 L4 -13 L-2 -8 Z M0 -5 L9 -11 L12 -7 L7 -1 Z M-15 -3 L-8 -8 L-2 -5 L-8 1 Z M-8 6 L0 0 L7 3 L0 10 Z M7 11 L15 5 L13 10 L8 15 Z M-8 14 L-3 12 L3 14 L0 18 Z'],
    ),
    limb: illustration(
      ['#604534', 'M-42 1 L-36 4 L-38 -2 L-28 1 Q-13 1 0 -4 L15 -18 L19 -23 L18 -15 L28 -20 L21 -12 L10 -4 Q26 -4 43 -13 Q32 -2 14 2 Q-6 6 -28 13 L-40 15 Z'],
      ['#dfba85', 'M-42 1 L-36 4 L-38 -2 L-28 1 L-32 4 L-28 6 L-34 8 L-30 11 L-40 15 Z'],
      ['#a67f59', 'M-25 4 Q-7 3 6 -3 Q0 3 -14 6 Z'],
      ['#69905e', 'M23 -15 Q24 -25 35 -26 Q34 -18 23 -15 Z'],
    ),
    egg: illustration(
      ['#514e4a', 'M-1 -16 C6 -17 13 -4 12 4 Q12 17 1 18 Q-11 18 -12 7 C-14 -2 -7 -15 -1 -16 Z'],
      ['#eee4cb', 'M-1 -14 C5 -15 11 -3 10 5 Q10 15 1 16 Q-9 16 -10 6 Q-11 -5 -1 -14 Z'],
      ['#92765a', 'M-6 1 q4 -2 4 2 q-1 3 -4 1 Z M0 7 q3 -2 4 1 q0 4 -4 3 Z M-7 8 q2 -1 3 1 l-2 2 Z'],
    ),
    package: illustration(
      ['#6c503c', 'M-24 -13 L-9 -21 L24 -16 L24 13 L10 21 L-24 17 Z'],
      ['#bb8956', 'M-22 -11 L9 -6 L9 18 L-22 15 Z'],
      ['#946840', 'M11 -6 L22 -13 L22 12 L11 18 Z'],
      ['#dbb17a', 'M-21 -13 L-9 -19 L21 -15 L9 -8 Z'],
      ['#f3dfb4', 'M-13 -12 L0 -19 L6 -18 L-7 -11 Z M-13 -12 L-7 -11 L-6 2 L-10 0 L-12 2 Z'],
      ['#88623e', 'M-22 10 L-17 14 L-22 13 Z'],
    ),
  } satisfies Record<ThreatKind, (c: Brush) => void>;
  const bigFork = illustration(['#74523b', 'M-16 4 Q-23 -5 -27 -17 L-31 -23 L-26 -21 L-27 -30 Q-21 -21 -21 -16 L-7 0 Z']);
  function payload(c: Brush, kind: ThreatKind, scale = 1, mega = false) {
    c.save();
    c.scale(scale, scale);
    if (kind === 'limb' && mega) bigFork(c);
    drops[kind](c);
    c.restore();
  }

  // Each pose is painted once at the size it is shown, and then only copied.
  const [left, top, width, height] = PERCH;
  const poses = new Map<string, { picture: HTMLImageElement; painted?: HTMLCanvasElement; scale: number }>();
  for (const who of cast) for (const braced of [false, true]) for (const step of STEPS) {
    const picture = new Image();
    picture.src = 'data:image/svg+xml,' + encodeURIComponent(who === 'stranger' ? strangers(step, braced) : perched(who, step, braced));
    poses.set(who + braced + step, { picture, scale: 0 });
  }
  function squirrel(c: Brush, reach: number, braced: boolean, index: number) {
    const step = STEPS[Math.round(reach * (STEPS.length - 1))]!;
    const pose = poses.get(cast[Math.min(index, cast.length - 1)]! + braced + step)!;
    if (!pose.picture.complete || !pose.picture.naturalWidth) return;
    const { a, b } = c.getTransform();
    const scale = Math.hypot(a, b);
    if (!pose.painted || pose.scale !== scale) {
      pose.painted = document.createElement('canvas');
      pose.painted.width = Math.ceil(width * scale);
      pose.painted.height = Math.ceil(height * scale);
      pose.painted.getContext('2d')!.drawImage(pose.picture, 0, 0, pose.painted.width, pose.painted.height);
      pose.scale = scale;
    }
    c.drawImage(pose.painted, left, top, width, height);
  }

  const jay = illustration(
    ['#365373', 'M-9 -2 L-36 -10 L-32 -4 L-36 -4 L-25 2 L-6 6 Z'],
    ['#5985b2', 'M-18 -4 Q-6 -13 5 -8 L3 -22 L13 -16 Q23 -17 25 -7 Q22 2 13 6 Q-5 15 -18 -4 Z'],
    ['#ece7d6', 'M-11 2 Q-2 6 8 0 L15 -8 L22 -8 Q21 0 13 5 Q-4 14 -11 2 Z'],
    ['#26384b', 'M9 -10 Q11 -1 4 4 L9 6 Q16 0 14 -7 Z M23 -10 L33 -7 L23 -5 Z M17 -12 q4 -2 4 2 q-1 2 -4 1 Z'],
  );
  const wing = illustration(
    ['#365d8b', 'M7 -3 Q2 -12 -9 -13 L-25 -12 L-19 -8 L-24 -8 L-15 -3 Q-2 3 7 -3 Z'],
    ['#ede9db', 'M-14 -11 L-11 -11 L-6 -4 L-10 -5 Z'],
  );
  function bird(c: Brush, phase: number, opened: boolean) {
    jay(c);
    c.save();
    c.rotate(phase < Math.PI * 4 ? 0.95 * Math.sin(phase) : 0);
    wing(c);
    c.restore();
    c.strokeStyle = '#66513d';
    c.lineWidth = 2.5;
    c.beginPath();
    for (const x of [-5, 4]) {
      c.moveTo(x, 7);
      c.lineTo(x - 2, 12);
      c.lineTo(x + (opened ? -6 : 2), 14);
    }
    c.stroke();
  }

  const chassis = illustration(
    ['#384650', 'M-31 -9 L-12 -5 L12 -5 L31 -9 L31 -5 L15 0 L11 6 L-11 6 L-16 0 L-31 -5 Z'],
    ['#d1d3c4', 'M-16 -3 L-10 -10 L7 -11 L16 -6 L14 -1 L-8 1 Z'],
    ['#bc6c44', 'M-9 -9 L-3 -10 L-7 -3 L-13 -3 Z'],
    ['#7d8781', 'M5 -8 l6 1 l-2 2 l-5 -1 Z'],
  );
  function drone(c: Brush, wave: number, loaded: boolean) {
    chassis(c);
    c.strokeStyle = '#56616a';
    c.lineWidth = 3;
    c.beginPath();
    for (const side of [-1, 1]) {
      c.moveTo(side * 12, 4);
      c.lineTo(side * 19, 13);
      c.lineTo(side * 26, 13);
      c.moveTo(side * 30, -6);
      c.lineTo(side * 30, -13);
    }
    c.stroke();
    for (const x of [-30, 30]) {
      c.fillStyle = '#56616a';
      c.beginPath();
      c.ellipse(x, -14, 12 + 3 * wave, 2.5, 0, 0, 2 * Math.PI);
      c.fill();
      c.fillStyle = '#e5e4d3';
      c.fillRect(x - 8, -16, 12, 1.8);
    }
    c.fillStyle = loaded ? '#e89059' : '#9fc9ba';
    c.fillRect(6, 1, 5, 3);
  }
  return { payload, squirrel, bird, drone };
}
