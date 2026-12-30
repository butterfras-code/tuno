// Contact sheets for review, never part of a build. Requires librsvg's rsvg-convert.
// node studio/squirrels/proofs.mjs <outside-checkout-directory> [classic] [--dense]
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { squirrels } from '../../src/official/shared/ui/squirrels/index.js';

const [, , destination, ...flags] = process.argv;
if (!destination) throw Error('Choose a directory for your review images.');
const dir = resolve(destination);
await mkdir(dir, { recursive: true });
const family = flags.includes('classic') ? 'classic' : 'storybook';
const dense = flags.includes('--dense');
const series = (start, end, step) => Array.from({ length: Math.floor((end - start) / step) + 1 }, (_, i) => start + i * step);
const sheets = {
  chestBump: [0, 250, 520, 820, 965, 1040, 1130, 1250, 1320, 1360, 1400, 1510, 1600, 1740, 1810, 1890, 2020, 2150, 2400, 2600,
    2950, 3250, 3510, 3720, 4040, 4330, 4550, 5050],
  highFive: [0, 140, 250, 330, 390, 455, 500, 560, 620, 705, 890, 1250],
  idle: [0, 1420, 1700, 2000, 2290, 2850, 4080, 4900, 5300, 5740, 6100, 6790, 7610, 8070, 9300, 11975],
  rest: [0, 840, 1700, 2440, 3300, 4190, 5080, 6000],
  startle: [0, 50, 110, 182, 245, 470, 1230, 1500],
  throw: [0, 240, 420, 506, 548, 568, 600, 660, 720, 800, 1000, 1500],
  beat: [0, 70, 160, 270, 340, 460, 550, 624, 625, 750, 937, 1100],
};
const moods = ['front', 'threeQuarter', 'profile', 'idle', 'expectant', 'listen', 'skeptical', 'concern', 'delight', 'mischief', 'startle', 'sleep', 'broadcast', 'guard', 'highFive', 'chestBump'];

async function sheet(name, frames, columns = 4, width = 380) {
  const height = Math.round(width * .8), pitch = height + 35, rows = Math.ceil(frames.length / columns);
  const W = columns * width, H = rows * pitch + 64;
  // Give every embedded drawing its own paint servers. The horizontal guide is the contact plane.
  const panels = frames.map(({ label, ...options }, i) => {
    const art = squirrels({ family, prefix: 'cell' + i + '-', ...options });
    return '<g transform="translate(' + i % columns * width + ' ' + (64 + Math.floor(i / columns) * pitch) + ')">' +
      '<rect width="' + (width - 2) + '" height="' + (pitch - 2) + '" fill="#fffaf0"/>' +
      '<path d="M0 ' + height * 735 / 800 + 'h' + width + '" stroke="#e3cfab" stroke-width="1.4"/>' +
      art.replace('<svg ', '<svg width="' + width + '" height="' + height + '" ') +
      '<text x="15" y="' + (pitch - 13) + '" fill="#44584b" font-size="17">' + label + '</text></g>';
  });
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" font-family="sans-serif" width="' + W + '" height="' + H + '">' +
    '<rect width="100%" height="100%" fill="#ded9c7"/><rect width="100%" height="64" fill="#1d4c41"/>' +
    '<text x="20" y="42" font-size="27" font-weight="bold" fill="#fff6dc">' + family + '  /  ' + name + '</text>' +
    panels.join('') + '</svg>';
  const png = execFileSync('rsvg-convert', [], { input: svg, maxBuffer: 16 * 1024 * 1024 });
  await writeFile(resolve(dir, family + '-' + name + '.png'), png);
}
function frames(act, times) {
  return times.map(time => ({
    act, time, label: time + ' ms', index: Math.floor(time / 625), fraction: (time % 625) / 625, accent: time < 625 ? 1 : .3,
  }));
}
for (const [act, times] of Object.entries(sheets)) await sheet(act, frames(act, times));
await sheet('poses', moods.map(act => ({ act, still: true, headphones: act === 'broadcast', label: act })));
const bar = [0, 92, 210, 355, 625, 938, 1250, 1563, 1875, 2188, 2335, 2470];
await sheet('patty-cake', frames('beat', bar).map(frame => ({
  ...frame, mode: 'sides', barEdge: frame.index === 0 ? 'first' : frame.index === 3 ? 'last' : undefined,
  label: 'Beat ' + (frame.index + 1) + ' · ' + frame.label,
})));
await sheet('tuner', [-50, -30, -10, -3, 0, 8, 24, 50].map(cents => ({ act: 'pitch', cents, label: cents + ' cents' })));
await sheet('construction', frames('chestBump', [0, 820, 1040, 1320, 1400, 1740, 1890, 2400]).map(f => ({ ...f, construction: true })), 2, 620);
if (dense) {
  const spans = [
    ['chestBump', 800, 1100], ['chestBump', 1100, 1400], ['chestBump', 1400, 1700],
    ['chestBump', 1700, 2000], ['highFive', 320, 620], ['highFive', 620, 920],
    ['startle', 0, 300], ['throw', 400, 700],
  ];
  for (const [act, start, end] of spans) {
    await sheet(act + '-' + start, frames(act, series(start, end, 16).concat(end)), 5, 302);
  }
}
