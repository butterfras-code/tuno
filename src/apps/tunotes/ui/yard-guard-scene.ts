import { companionNames } from '../../../shared/brand/names.ts';
import { el } from '../../../shared/ui/components.ts';
import { subscribeTheme } from '../../../shared/theme/state.ts';
import { yardDog } from './yard-guard-dog.ts';
import { YARD_CONFIG, yardPack, type ThreatKind, type YardEvent, type YardFlyer, type YardGuard, type YardSquirrel } from '../engine/yard-guard.ts';

import { createYardActors } from '../../../official/apps/tunotes/ui/yard-guard-actors.ts';
import { createShed } from './yard-guard-shed.ts';
import { createYardTrees } from './yard-guard-trees.ts';

const SVG_NS = 'http://www.w3.org/2000/svg';
const BONE_PATH =
  'M24 9 H96 C103 2 114 5 114 13 C114 15.5 112.5 17 110.5 17 C112.5 17 114 18.5 114 21 C114 29 103 32 96 25 H24 C17 32 6 29 6 21 C6 18.5 7.5 17 9.5 17 C7.5 17 6 15.5 6 13 C6 5 17 2 24 9 Z';

let clipSequence = 0;

interface VisualEffect {
  kind: 'pop' | 'shockwave' | 'splinter';
  x: number;
  y: number;
  text?: string;
  color: string;
  ageMs: number;
  durationMs: number;
  vx?: number;
  vy?: number;
}

interface Palette {
  skyTop: string;
  skyBottom: string;
  hills: string;
  grassTop: string;
  grassBottom: string;
  fence: string;
  canopyLight: string;
  acornBody: string;
  pinecone: string;
  birdBeak: string;
  eggShell: string;
  packageBox: string;
  wave: string;
  ricochet: string;
  fermata: string;
  fortissimo: string;
  bonk: string;
  ink: string;
  wonderland: boolean;
}

function readPalette(host: HTMLElement): Palette {
  const styles = getComputedStyle(host);
  const token = (name: string, fallback: string) => styles.getPropertyValue(name).trim() || fallback;
  const theme = document.documentElement.dataset.theme;
  const wonderland = theme === 'wonderland';
  return {
    skyTop: token('--color-uno-window-sky', wonderland ? '#0b224a' : '#e4ece8'),
    skyBottom: wonderland ? '#1a3c70' : '#f4f7f2',
    hills: token('--color-uno-window-hills', wonderland ? '#e8f4fc' : '#b7cbbe'),
    grassTop: wonderland ? '#f2fbff' : '#79aa75',
    grassBottom: wonderland ? '#cbe3f2' : '#588656',
    fence: wonderland ? '#fffef7' : '#dfd2be',
    canopyLight: wonderland ? '#1c9450' : '#65a66c',
    acornBody: '#c4833e',
    pinecone: '#7a4b2a',
    birdBeak: '#e59d2c',
    eggShell: '#f7efd8',
    packageBox: '#c79358',
    wave: token('--color-teal', '#397a78'),
    ricochet: '#d98c2b',
    fermata: '#d7a12f',
    fortissimo: token('--color-accent', '#73556f'),
    bonk: token('--color-destructive', '#8b454b'),
    ink: token('--color-ink', '#342f2d'),
    wonderland,
  };
}

function createBoneMeter() {
  const clipId = `yg-bone-clip-${++clipSequence}`;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 120 34');
  svg.setAttribute('class', 'yard-patience-bone');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Patience full');

  const defs = document.createElementNS(SVG_NS, 'defs');
  const clip = document.createElementNS(SVG_NS, 'clipPath');
  clip.id = clipId;
  const clipPath = document.createElementNS(SVG_NS, 'path');
  clipPath.setAttribute('d', BONE_PATH);
  clip.append(clipPath);
  defs.append(clip);

  const track = document.createElementNS(SVG_NS, 'path');
  track.setAttribute('d', BONE_PATH);
  track.setAttribute('class', 'yard-bone-track');

  const fillGroup = document.createElementNS(SVG_NS, 'g');
  fillGroup.setAttribute('clip-path', `url(#${clipId})`);
  const fill = document.createElementNS(SVG_NS, 'rect');
  fill.setAttribute('x', '6');
  fill.setAttribute('y', '0');
  fill.setAttribute('width', '108');
  fill.setAttribute('height', '34');
  fill.setAttribute('class', 'yard-bone-fill');
  fillGroup.append(fill);

  const outline = document.createElementNS(SVG_NS, 'path');
  outline.setAttribute('d', BONE_PATH);
  outline.setAttribute('class', 'yard-bone-outline');

  svg.append(defs, track, fillGroup, outline);
  let lastWidth = '108.00';
  let lastLevel = '';
  let lastLabel = 'Patience full';
  return {
    node: svg,
    update(patience: number, maxPatience: number) {
      const ratio = maxPatience > 0 ? Math.max(0, Math.min(1, patience / maxPatience)) : 0;
      const width = (108 * ratio).toFixed(2);
      if (lastWidth !== width) {
        lastWidth = width;
        fill.setAttribute('width', width);
      }
      const level = ratio <= 0.35 ? 'low' : ratio <= 0.65 ? 'mid' : 'high';
      if (lastLevel !== level) {
        lastLevel = level;
        svg.dataset.level = level;
      }
      const label = `Patience ${Math.round(ratio * 100)}%`;
      if (lastLabel !== label) {
        lastLabel = label;
        svg.setAttribute('aria-label', label);
      }
    },
  };
}

/** Hybrid Canvas + animated pack stage for Yard Guard. */
export function yardGuardScene() {
  const node = el('div', 'yard-scene');
  const canvas = el('canvas', 'yard-canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const dogsLayer = el('div', 'yard-dogs');

  const slots = YARD_CONFIG.slotX.map((x, index) => {
    const slot = el('div', 'yard-dog-slot');
    slot.dataset.slot = String(index);
    slot.style.left = `${(x / YARD_CONFIG.width) * 100}%`;
    slot.hidden = index !== 0;

    const bone = createBoneMeter();
    const stun = el('span', 'yard-stun-stars', '✦ ✦');
    stun.setAttribute('aria-hidden', 'true');
    stun.hidden = true;

    const faceRight = x < YARD_CONFIG.width / 2;
    const dog = yardDog(yardPack[index]!, faceRight);
    dog.pose('happy');

    slot.append(bone.node, stun, dog.node);
    dogsLayer.append(slot);
    return {
      slot, bone, stun, dog, faceRight, muzzleX: 0, muzzleY: 0, retreatTimer: 0,
      lastHidden: index !== 0,
      lastStunHidden: true,
      lastStunned: false,
      lastPose: 'happy',
      lastRetreatCleared: true,
    };
  });

  node.append(canvas, dogsLayer);

  const ctx = canvas.getContext('2d');
  const backdropCanvas = document.createElement('canvas');
  const backdropCtx = backdropCanvas.getContext('2d');
  let backdropDirty = true;
  // The game on screen. Nothing redraws a paused yard, so a new size or theme has to.
  let drawn: YardGuard | undefined;
  const repaint = () => { if (drawn) render(drawn, [], 0); };
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let palette = readPalette(node);
  const stopTheme = subscribeTheme(() => {
    palette = readPalette(node);
    backdropDirty = true;
    repaint();
  });

  let widthCss = 600;
  let heightCss = 324;
  let dpr = 1;
  let extraSky = 0;
  let actorScale = 1;

  // Extend only the flight path between the canopy and lawn in tall yards.
  // Use the same projection for drops, their pursuers and impact feedback.
  function sceneY(y: number) {
    const canopyY = 90;
    const progress = Math.max(0, Math.min(1, (y - canopyY) / (YARD_CONFIG.grassY - canopyY)));
    return y + extraSky * progress;
  }
  const resize = () => {
    const rect = node.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    widthCss = rect.width;
    heightCss = rect.height;
    extraSky = Math.max(0, heightCss / widthCss * YARD_CONFIG.width - YARD_CONFIG.height);
    actorScale = extraSky > 0 ? 1.3 : 1;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(widthCss * dpr));
    canvas.height = Math.max(1, Math.round(heightCss * dpr));
    backdropCanvas.width = canvas.width;
    backdropCanvas.height = canvas.height;
    backdropDirty = true;
    repaint();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(node);
  resize();

  const effects: VisualEffect[] = [];

  function pushEffect(effect: VisualEffect) {
    if (reducedMotion.matches && effect.kind === 'splinter') return;
    effects.push(effect);
  }

  let nextBarkLabelMs = 0;
  let barkLabelCount = 0;

  function handleEvents(events: readonly YardEvent[], game: YardGuard) {
    for (const event of events) {
      if (event.type === 'shot' && event.slot !== undefined) {
        let label: string | undefined;
        if (game.elapsedMs >= nextBarkLabelMs) {
          label = barkLabelCount++ % 2 === 0 ? 'Ruff!' : 'Woof!';
          nextBarkLabelMs = game.elapsedMs + 4500;
        }
        const slot = slots[event.slot]!;
        const muzzle = slot.dog.muzzlePosition();
        if (muzzle && !slot.slot.hidden) {
          const bounds = canvas.getBoundingClientRect();
          slot.muzzleX = (muzzle.x - bounds.left) / widthCss * YARD_CONFIG.width;
          slot.muzzleY = (muzzle.y - bounds.top) / heightCss * (YARD_CONFIG.height + extraSky);
        }
        slot.dog.bark(label);
      } else if (event.type === 'bonk' && event.x !== undefined && event.y !== undefined) {
        pushEffect({ kind: 'pop', x: event.x, y: event.y - 26, text: 'Bonk!', color: palette.bonk, ageMs: 0, durationMs: 650 });
        if (event.slot !== undefined) {
          const s = slots[event.slot];
          if (s) {
            s.slot.classList.remove('is-bonked');
            void s.slot.offsetWidth;
            s.slot.classList.add('is-bonked');
          }
        }
      } else if (event.type === 'destroy' && event.x !== undefined && event.y !== undefined) {
        const label =
          event.kind === 'limb'
            ? (event.mega ? 'TIMBER!' : 'SPLINTER!')
            : event.kind === 'package'
              ? (event.mega ? 'BIG DELIVERY!' : 'UNBOXED!')
              : event.kind === 'pinecone'
                ? 'CRACK!'
                : event.kind === 'egg'
                  ? 'SPLAT!'
                  : undefined;
        if (label) {
          pushEffect({
            kind: 'pop',
            x: event.x,
            y: event.y,
            text: label,
            color: event.mega ? palette.fortissimo : event.kind === 'egg' ? palette.birdBeak : palette.wave,
            ageMs: 0,
            durationMs: 550,
          });
        }
        const count =
          event.kind === 'limb'
            ? (event.mega ? 12 : 7)
            : event.kind === 'package'
              ? (event.mega ? 10 : 6)
              : 4;
        const splinterColor =
          event.kind === 'acorn'
            ? palette.acornBody
            : event.kind === 'egg'
              ? palette.eggShell
              : event.kind === 'package'
                ? palette.packageBox
                : palette.pinecone;
        for (let i = 0; i < count; i++) {
          const angle = (Math.PI * 2 * i) / count + 0.3;
          const spd = 75 + (i % 3) * 35;
          pushEffect({
            kind: 'splinter',
            x: event.x,
            y: event.y,
            color: splinterColor,
            ageMs: 0,
            durationMs: 380,
            vx: Math.cos(angle) * spd,
            vy: Math.sin(angle) * spd - 35,
          });
        }
      } else if (event.type === 'fortissimo') {
        pushEffect({ kind: 'shockwave', x: YARD_CONFIG.width / 2, y: YARD_CONFIG.grassY - 20, color: palette.fortissimo, ageMs: 0, durationMs: 560 });
        pushEffect({ kind: 'pop', x: YARD_CONFIG.width / 2, y: 260, text: 'ff  FORTISSIMO!', color: palette.fortissimo, ageMs: 0, durationMs: 800 });
      } else if (event.type === 'fermata') {
        pushEffect({ kind: 'pop', x: YARD_CONFIG.width / 2, y: 175, text: '𝄐  FERMATA', color: palette.fermata, ageMs: 0, durationMs: 900 });
      } else if (event.type === 'retreat' && event.slot !== undefined) {
        const s = slots[event.slot];
        if (s) {
          s.dog.pose('rest');
          const walk = s.dog.leave();
          s.retreatTimer = walk || 650;
          s.slot.classList.add(walk ? 'is-walking-home' : 'is-retreating');
          pushEffect({ kind: 'pop', x: event.x ?? 500, y: YARD_CONFIG.grassY - 70, text: 'Headed inside!', color: palette.bonk, ageMs: 0, durationMs: 850 });
        }
      } else if (event.type === 'squirrel' && event.x !== undefined && event.y !== undefined) {
        for (let i = 0; i < 4; i++) {
          const angle = (Math.PI * 2 * i) / 4 + 0.4;
          pushEffect({
            kind: 'splinter',
            x: event.x,
            y: event.y + 8,
            color: palette.canopyLight,
            ageMs: 0,
            durationMs: 420,
            vx: Math.cos(angle) * 65,
            vy: Math.sin(angle) * 55 - 20,
          });
        }
      } else if (event.type === 'upgrade' && event.upgrade === 'ensemble' && event.slot !== undefined) {
        const recruit = game.dogs[event.slot]!;
        pushEffect({ kind: 'pop', x: recruit.x, y: YARD_CONFIG.grassY - 90, text: companionNames[recruit.member], color: palette.wave, ageMs: 0, durationMs: 850 });
      } else if (event.type === 'upgrade' && event.upgrade === 'dog-food') {
        const lead = game.activeDogs[0];
        if (lead) {
          pushEffect({ kind: 'pop', x: lead.x, y: YARD_CONFIG.grassY - 104, text: '+Patience!', color: palette.wave, ageMs: 0, durationMs: 650 });
        }
      } else if (event.type === 'correct' && event.treatsDelta) {
        const lead = game.activeDogs[0];
        if (lead) {
          pushEffect({ kind: 'pop', x: lead.x, y: YARD_CONFIG.grassY - 82, text: `+${event.treatsDelta}`, color: palette.wave, ageMs: 0, durationMs: 520 });
        }
      }
    }
  }

  function updateEffects(dtMs: number) {
    for (let i = effects.length - 1; i >= 0; i--) {
      const e = effects[i]!;
      e.ageMs += dtMs;
      if (e.vx !== undefined) e.x += (e.vx * dtMs) / 1000;
      if (e.vy !== undefined) {
        e.y += (e.vy * dtMs) / 1000;
        e.vy += (240 * dtMs) / 1000;
      }
      if (e.ageMs >= e.durationMs) effects.splice(i, 1);
    }
  }

  const trees = createYardTrees();
  const drawShed = createShed();

  function drawStaticBackdrop(c: CanvasRenderingContext2D) {
    const W = YARD_CONFIG.width;
    const H = YARD_CONFIG.height;
    const sky = c.createLinearGradient(0, 0, 0, YARD_CONFIG.grassY + extraSky);
    sky.addColorStop(0, palette.skyTop);
    sky.addColorStop(1, palette.skyBottom);
    c.fillStyle = sky;
    c.fillRect(0, 0, W, H + extraSky);

    if (palette.wonderland) {
      c.save();
      c.lineCap = 'round';
      c.strokeStyle = 'rgba(46, 232, 122, 0.25)';
      c.lineWidth = 42;
      c.beginPath();
      c.moveTo(40, 120);
      c.bezierCurveTo(280, 40, 560, 170, 960, 75);
      c.stroke();
      c.strokeStyle = 'rgba(255, 82, 194, 0.2)';
      c.lineWidth = 28;
      c.beginPath();
      c.moveTo(90, 165);
      c.bezierCurveTo(360, 95, 640, 210, 950, 120);
      c.stroke();
      c.fillStyle = 'rgba(255, 254, 240, 0.85)';
      for (const [sx, sy, sr] of [[85, 78, 2], [190, 112, 1.8], [320, 62, 2.2], [440, 128, 1.6], [620, 88, 2.2], [740, 56, 1.8], [890, 98, 2.1], [935, 148, 1.6]] as const) {
        c.beginPath();
        c.arc(sx, sy, sr, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }

    c.save();
    c.translate(0, extraSky);

    // Soft rolling background hills
    c.fillStyle = palette.hills;
    c.beginPath();
    c.moveTo(0, YARD_CONFIG.grassY);
    c.quadraticCurveTo(220, 345, 480, 392);
    c.quadraticCurveTo(760, 430, W, 360);
    c.lineTo(W, YARD_CONFIG.grassY);
    c.closePath();
    c.fill();

    // Backyard picket fence
    c.fillStyle = palette.fence;
    c.fillRect(0, YARD_CONFIG.grassY - 46, W - 140, 8);
    c.fillRect(0, YARD_CONFIG.grassY - 18, W - 140, 8);
    for (let fx = 16; fx < W - 145; fx += 34) {
      c.beginPath();
      c.moveTo(fx, YARD_CONFIG.grassY);
      c.lineTo(fx, YARD_CONFIG.grassY - 58);
      c.lineTo(fx + 11, YARD_CONFIG.grassY - 68);
      c.lineTo(fx + 22, YARD_CONFIG.grassY - 58);
      c.lineTo(fx + 22, YARD_CONFIG.grassY);
      c.closePath();
      c.fill();
      if (palette.wonderland) {
        c.fillStyle = ((fx / 34) | 0) % 2 === 0 ? '#d4132f' : '#0d8544';
        c.fillRect(fx, YARD_CONFIG.grassY - 48, 22, 6);
        c.fillStyle = palette.fence;
      }
    }

    // Grass lawn
    const lawn = c.createLinearGradient(0, YARD_CONFIG.grassY, 0, H);
    lawn.addColorStop(0, palette.grassTop);
    lawn.addColorStop(1, palette.grassBottom);
    c.fillStyle = lawn;
    c.fillRect(0, YARD_CONFIG.grassY, W, H - YARD_CONFIG.grassY);
    trees.drawDistant(c, palette.wonderland);
    drawShed(c, palette.wonderland);

    if (palette.wonderland) {
      // Star topper & baubles on the distant pine, plus Christmas lights on the shed fascia
      c.fillStyle = '#ffd23f';
      c.beginPath();
      c.arc(804, 141, 7, 0, Math.PI * 2);
      c.fill();
      const lights = ['#ff2640', '#ffd23f', '#32b5ff', '#2ee87a', '#ff47bc'] as const;
      for (const [i, [lx, ly]] of ([[788, 212], [822, 232], [770, 266], [840, 286], [760, 316], [835, 326]] as const).entries()) {
        c.fillStyle = lights[i % lights.length]!;
        c.beginPath();
        c.arc(lx, ly, 4.2, 0, Math.PI * 2);
        c.fill();
      }
      for (let i = 0; i < 6; i++) {
        const t = i / 5;
        const lx = 834 + t * 108;
        const ly = 324 - Math.sin(t * Math.PI) * 56;
        c.fillStyle = lights[i % lights.length]!;
        c.beginPath();
        c.arc(lx, ly, 4, 0, Math.PI * 2);
        c.fill();
      }
    }

    c.restore();
  }

  function drawBackdrop(c: CanvasRenderingContext2D, game: YardGuard) {
    const W = YARD_CONFIG.width;
    const H = YARD_CONFIG.height;
    if (backdropCtx && backdropCanvas.width && backdropCanvas.height) {
      if (backdropDirty) {
        backdropCtx.setTransform(1, 0, 0, 1, 0, 0);
        backdropCtx.clearRect(0, 0, backdropCanvas.width, backdropCanvas.height);
        backdropCtx.save();
        backdropCtx.scale((widthCss * dpr) / W, (heightCss * dpr) / (H + extraSky));
        drawStaticBackdrop(backdropCtx);
        backdropCtx.restore();
        backdropDirty = false;
      }
      c.drawImage(backdropCanvas, 0, 0, W, H + extraSky);
    } else {
      drawStaticBackdrop(c);
    }

    const sway = reducedMotion.matches ? 0 : Math.sin(game.elapsedMs / 950) * 1.5;
    trees.drawOak(c, extraSky, palette.wonderland, sway);

    if (palette.wonderland) {
      const lights = ['#ff2640', '#ffd23f', '#32b5ff', '#2ee87a', '#ff47bc'] as const;
      const phase = reducedMotion.matches ? 0 : Math.floor(game.elapsedMs / 450);
      c.save();
      c.translate(sway, 0);
      for (let i = 0; i < 16; i++) {
        const lx = 36 + i * 62;
        const ly = 28 + Math.sin(i * 1.4) * 18;
        c.fillStyle = lights[(i + phase) % lights.length]!;
        c.beginPath();
        c.arc(lx, ly, 5, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
      const tSec = reducedMotion.matches ? 0 : game.elapsedMs / 1000;
      c.fillStyle = 'rgba(255, 255, 255, 0.78)';
      for (let i = 0; i < 24; i++) {
        const fx = ((i * 173 + tSec * (18 + (i % 4) * 5)) % (W + 20)) - 10;
        const fy = (i * 97 + tSec * (26 + (i % 3) * 8)) % (YARD_CONFIG.grassY + extraSky);
        c.beginPath();
        c.arc(fx, fy, 2 + (i % 3) * 0.8, 0, Math.PI * 2);
        c.fill();
      }
    }
  }

  const actors = createYardActors();

  function drawSquirrel(c: CanvasRenderingContext2D, squirrel: YardSquirrel, index: number) {
    const { x, y, targetX, pendingDrop, windupMs } = squirrel;
    const dir = targetX >= x ? 1 : -1;
    // The last part of the windup is the shove, using the actual release point.
    const shove = pendingDrop && !reducedMotion.matches ? Math.max(0, 1 - windupMs / 170) : 0;
    const braced = pendingDrop?.kind === 'limb';
    c.save();
    c.translate(x, sceneY(y));
    c.scale(actorScale, actorScale);
    c.save();
    c.scale(dir, 1);
    actors.squirrel(c, shove, braced, index);
    c.restore();
    // What is coming down is the warning, so it is held out in front.
    if (pendingDrop) {
      const gripX = dir * (braced ? 34 : 16);
      const gripY = braced ? 11 : 19;
      const endX = (pendingDrop.x - x) / actorScale;
      const endY = (sceneY(pendingDrop.y) - sceneY(y)) / actorScale;
      c.save();
      c.translate(gripX + (endX - gripX) * shove, gripY + (endY - gripY) * shove);
      actors.payload(c, pendingDrop.kind, pendingDrop.scale, pendingDrop.mega);
      c.restore();
    }
    c.restore();
  }

  function drawFlyer(c: CanvasRenderingContext2D, flyer: YardFlyer, frozen: boolean) {
    const isDrone = flyer.kind === 'drone';
    const moving = !reducedMotion.matches;
    const wave = moving ? Math.sin(flyer.bobPhase) : 0;
    const gap = isDrone ? 12 + 21 * flyer.payloadScale : 26;
    // Anchor the carried object to the same point used by the falling sprite.
    const payloadY = sceneY(flyer.y + 18);
    const sinceRelease = Math.abs((flyer.x - flyer.dropX) / flyer.vx);
    const recoil = isDrone && flyer.dropped && moving && sinceRelease < 0.38
      ? 8 * Math.sin(Math.PI * sinceRelease / 0.38) : 0;
    const bob = wave * (isDrone ? 1.2 : 2) * Math.min(1, sinceRelease * 6);
    c.save();
    c.translate(flyer.x, payloadY);
    c.scale(actorScale, actorScale);
    c.translate(0, bob);
    if (!flyer.dropped) actors.payload(c, isDrone ? 'package' : 'egg', flyer.payloadScale, flyer.payloadMega);
    c.translate(0, -gap - recoil);
    if (isDrone) {
      if (!flyer.dropped) {
        c.strokeStyle = '#746c5c';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(-10, 5);
        c.lineTo(-6, 16);
        c.lineTo(9, 5);
        c.stroke();
      }
      actors.drone(c, wave, !flyer.dropped);
    } else {
      c.scale(flyer.vx >= 0 ? 1 : -1, 1);
      actors.bird(c, moving ? flyer.bobPhase % (Math.PI * 6) : 0, flyer.dropped);
    }

    if (frozen) {
      c.strokeStyle = palette.fermata;
      c.lineWidth = 3;
      c.beginPath();
      const bottom = flyer.dropped ? 14 : gap + (isDrone ? 21 * flyer.payloadScale : 18);
      const center = (bottom - 18) / 2;
      c.ellipse(0, center, isDrone ? 48 : 40, center + 25, 0, 0, Math.PI * 2);
      c.stroke();
    }
    c.restore();
  }

  function drawThreat(
    c: CanvasRenderingContext2D,
    kind: ThreatKind,
    x: number,
    y: number,
    hp: number,
    maxHp: number,
    hitFlashMs: number,
    frozen: boolean,
    scale = 1,
    mega = false,
  ) {
    c.save();
    c.translate(x, sceneY(y));
    c.scale(actorScale, actorScale);
    if (hitFlashMs > 0) c.scale(1.12, 1.12);

    actors.payload(c, kind, scale, mega);

    if (frozen) {
      c.strokeStyle = palette.fermata;
      c.lineWidth = 3;
      c.beginPath();
      const ringRadius = kind === 'limb' ? Math.round(48 * scale) : kind === 'package' ? Math.round(32 * scale) : 22;
      c.arc(0, 0, ringRadius, 0, Math.PI * 2);
      c.stroke();
    }

    if (maxHp > 1 && (hp < maxHp || mega)) {
      const barW =
        kind === 'limb'
          ? Math.round(68 * Math.min(1.5, scale))
          : kind === 'package'
            ? Math.round(48 * Math.min(1.4, scale))
            : 34;
      const barY =
        kind === 'limb'
          ? -Math.round(13 * scale) - 14
          : kind === 'package'
            ? -Math.round(20 * scale) - 10
            : -26;
      c.fillStyle = 'rgba(255,252,247,0.88)';
      c.fillRect(-barW / 2, barY, barW, 6);
      c.fillStyle = palette.wave;
      c.fillRect(-barW / 2, barY, (barW * Math.max(0, hp)) / maxHp, 6);
      c.strokeStyle = palette.ink;
      c.lineWidth = 1;
      c.strokeRect(-barW / 2, barY, barW, 6);
    }

    c.restore();
  }

  function render(game: YardGuard, events: readonly YardEvent[], dtMs: number) {
    drawn = game;
    for (const dog of game.dogs) {
      const s = slots[dog.slot]!;
      if (!dog.active || s.dog.member === dog.member) continue;
      const next = yardDog(dog.member, s.faceRight);
      s.dog.dispose();
      s.dog.node.replaceWith(next.node);
      s.dog = next;
      s.lastPose = '';
    }
    handleEvents(events, game);
    updateEffects(dtMs);

    // Sync pack slots + smooth bone Patience meters
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i]!;
      const dogState = game.dogs[i]!;
      if (dogState.active) {
        s.retreatTimer = 0;
        if (s.lastHidden) { s.lastHidden = false; s.slot.hidden = false; }
        if (!s.lastRetreatCleared) {
          s.lastRetreatCleared = true;
          s.slot.classList.remove('is-retreating', 'is-walking-home');
        }
        s.bone.update(dogState.patience, dogState.maxPatience);
        const stunned = dogState.stunMs > 0;
        if (s.lastStunHidden !== !stunned) { s.lastStunHidden = !stunned; s.stun.hidden = !stunned; }
        if (s.lastStunned !== stunned) { s.lastStunned = stunned; s.slot.classList.toggle('is-stunned', stunned); }
        const nextPose = game.phase === 'victory' ? 'wag' : stunned ? 'rest' : dogState.patience / dogState.maxPatience < 0.4 ? 'beg' : 'happy';
        if (s.lastPose !== nextPose) { s.lastPose = nextPose; s.dog.pose(nextPose); }
      } else if (s.retreatTimer > 0) {
        s.retreatTimer = Math.max(0, s.retreatTimer - dtMs);
        s.lastRetreatCleared = false;
        if (!s.lastStunHidden) { s.lastStunHidden = true; s.stun.hidden = true; }
        s.bone.update(0, dogState.maxPatience);
        if (s.retreatTimer === 0) {
          if (!s.lastHidden) { s.lastHidden = true; s.slot.hidden = true; }
          s.slot.classList.remove('is-retreating', 'is-walking-home');
          s.lastRetreatCleared = true;
        }
      } else {
        if (!s.lastHidden) { s.lastHidden = true; s.slot.hidden = true; }
      }
    }

    if (!ctx) return;
    ctx.save();
    ctx.scale((widthCss * dpr) / YARD_CONFIG.width, (heightCss * dpr) / (YARD_CONFIG.height + extraSky));
    drawBackdrop(ctx, game);

    const frozen = game.fermataRemainingMs > 0;
    if (frozen) {
      ctx.fillStyle = 'rgba(244, 218, 128, 0.16)';
      ctx.fillRect(0, 0, YARD_CONFIG.width, YARD_CONFIG.height + extraSky);
    }

    // Last to arrive is painted first, so the first two stay in view when everyone crowds together.
    for (let index = game.squirrels.length - 1; index >= 0; index--) drawSquirrel(ctx, game.squirrels[index]!, index);

    for (const flyer of game.flyers) {
      drawFlyer(ctx, flyer, frozen);
    }

    for (const threat of game.threats) {
      drawThreat(
        ctx,
        threat.kind,
        threat.x,
        threat.y,
        threat.hp,
        threat.maxHp,
        threat.hitFlashMs,
        frozen,
        threat.scale ?? 1,
        Boolean(threat.mega),
      );
    }

    for (const proj of game.projectiles) {
      const target = game.threats.find(threat => threat.id === proj.targetId);
      let x = proj.x;
      let y = sceneY(proj.y);
      const slot = slots[proj.sourceSlot]!;
      if (target && proj.bounceCount === 0 && slot.muzzleY > 0) {
        // Project the first leg from the visible muzzle into the simulation's moving target.
        const traveled = Math.hypot(x - proj.startX, y - sceneY(proj.startY));
        const remaining = Math.hypot(target.x - x, sceneY(target.y) - y);
        const weight = remaining / Math.max(1, traveled + remaining);
        x += (slot.muzzleX - proj.startX) * weight;
        y += (slot.muzzleY - sceneY(proj.startY)) * weight;
      }
      const angle = target && (target.x !== proj.x || target.y !== proj.y)
        ? Math.atan2(sceneY(target.y) - y, target.x - x)
        : -Math.PI / 2;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let arc = 0; arc <= proj.bounceCount; arc++) {
        const center = -12 - arc * 8;
        ctx.moveTo(center + 12 * Math.cos(-0.9), 12 * Math.sin(-0.9));
        ctx.arc(center, 0, 12, -0.9, 0.9);
      }
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#fff5dc';
      ctx.stroke();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = proj.bounceCount ? palette.ricochet : palette.wave;
      ctx.stroke();
      ctx.restore();
    }

    // Visual bursts
    for (const effect of effects) {
      const t = effect.ageMs / effect.durationMs;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t);
      if (effect.kind === 'shockwave') {
        ctx.strokeStyle = effect.color;
        ctx.lineWidth = 10 * (1 - t);
        ctx.beginPath();
        ctx.arc(effect.x, sceneY(effect.y), 40 + t * 520, Math.PI, Math.PI * 2);
        ctx.stroke();
      } else if (effect.kind === 'splinter') {
        ctx.fillStyle = effect.color;
        ctx.beginPath();
        ctx.arc(effect.x, sceneY(effect.y), 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (effect.text) {
        ctx.font = '800 26px Nunito, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,252,247,0.9)';
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(255,252,247,0.9)';
        ctx.strokeText(effect.text, effect.x, sceneY(effect.y) - t * 28);
        ctx.fillStyle = effect.color;
        ctx.fillText(effect.text, effect.x, sceneY(effect.y) - t * 28);
      }
      ctx.restore();
    }

    if (frozen) {
      ctx.fillStyle = 'rgba(255, 252, 247, 0.9)';
      ctx.beginPath();
      ctx.roundRect(YARD_CONFIG.width / 2 - 96, 114, 192, 34, 17);
      ctx.fill();
      ctx.fillStyle = palette.fermata;
      ctx.font = '800 18px Nunito, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`𝄐 Frozen · ${(game.fermataRemainingMs / 1000).toFixed(1)}s`, YARD_CONFIG.width / 2, 131);
    }

    ctx.restore();
  }

  return {
    node,
    render,
    setPaused(paused: boolean) {
      for (const s of slots) s.dog.setPaused(paused);
    },
    resetVisuals() {
      drawn = undefined;
      effects.length = 0;
      nextBarkLabelMs = 0;
      barkLabelCount = 0;
      slots.forEach((s, i) => {
        s.retreatTimer = 0;
        s.lastHidden = i !== 0;
        s.slot.hidden = i !== 0;
        s.lastRetreatCleared = true;
        s.lastStunned = false;
        s.slot.classList.remove('is-retreating', 'is-walking-home', 'is-stunned', 'is-bonked');
        s.lastStunHidden = true;
        s.stun.hidden = true;
        s.dog.clearBark();
        s.lastPose = 'happy';
        s.dog.pose('happy');
      });
    },
    dispose() {
      observer.disconnect();
      stopTheme();
      slots.forEach(s => s.dog.dispose());
    },
  };
}
