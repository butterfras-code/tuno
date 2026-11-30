import { el } from '../../../shared/ui/components.ts';
import { subscribeTheme } from '../../../shared/theme/state.ts';
import { animatedUno } from '../../../shared/ui/uno.ts';
import { YARD_CONFIG, type ThreatKind, type YardEvent, type YardFlyer, type YardGuard } from '../engine/yard-guard.ts';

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
  canopyDark: string;
  canopyMid: string;
  canopyLight: string;
  trunk: string;
  houseWall: string;
  houseRoof: string;
  houseDoor: string;
  squirrelBody: string;
  squirrelBelly: string;
  acornCap: string;
  acornBody: string;
  pinecone: string;
  limb: string;
  birdBody: string;
  birdWing: string;
  birdBeak: string;
  eggShell: string;
  eggSpeckle: string;
  droneBody: string;
  droneAccent: string;
  packageBox: string;
  packageTape: string;
  wave: string;
  ricochet: string;
  fermata: string;
  fortissimo: string;
  bonk: string;
  ink: string;
  fireside: boolean;
}

function readPalette(host: HTMLElement): Palette {
  const styles = getComputedStyle(host);
  const token = (name: string, fallback: string) => styles.getPropertyValue(name).trim() || fallback;
  const fireside = document.documentElement.dataset.theme === 'fireside';
  return {
    skyTop: token('--color-uno-window-sky', fireside ? '#2f435a' : '#e4ece8'),
    skyBottom: fireside ? '#4b6178' : '#f4f7f2',
    hills: token('--color-uno-window-hills', fireside ? '#dbe5ec' : '#b7cbbe'),
    grassTop: fireside ? '#d5e4df' : '#79aa75',
    grassBottom: fireside ? '#9db6ad' : '#588656',
    fence: fireside ? '#cfc2b2' : '#dfd2be',
    canopyDark: fireside ? '#2d5347' : '#356c47',
    canopyMid: fireside ? '#3f6e5e' : '#488859',
    canopyLight: fireside ? '#7ea597' : '#65a66c',
    trunk: '#6f4e37',
    houseWall: token('--color-surface', '#fffcf7'),
    houseRoof: token('--color-accent', '#73556f'),
    houseDoor: '#8b5a3c',
    squirrelBody: '#a35b33',
    squirrelBelly: '#efd2ab',
    acornCap: '#5c3c24',
    acornBody: '#c4833e',
    pinecone: '#7a4b2a',
    limb: '#6a462b',
    birdBody: '#5d7b9b',
    birdWing: '#3e5975',
    birdBeak: '#e59d2c',
    eggShell: '#f7efd8',
    eggSpeckle: '#9c7e54',
    droneBody: '#414c5a',
    droneAccent: '#e2624b',
    packageBox: '#c79358',
    packageTape: '#eee2c7',
    wave: token('--color-teal', '#397a78'),
    ricochet: '#d98c2b',
    fermata: '#d7a12f',
    fortissimo: token('--color-accent', '#73556f'),
    bonk: token('--color-destructive', '#8b454b'),
    ink: token('--color-ink', '#342f2d'),
    fireside,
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
  return {
    node: svg,
    update(patience: number, maxPatience: number) {
      const ratio = maxPatience > 0 ? Math.max(0, Math.min(1, patience / maxPatience)) : 0;
      fill.setAttribute('width', (108 * ratio).toFixed(2));
      svg.dataset.level = ratio <= 0.35 ? 'low' : ratio <= 0.65 ? 'mid' : 'high';
      svg.setAttribute('aria-label', `Patience ${Math.round(ratio * 100)}%`);
    },
  };
}

/** Hybrid Canvas + articulated-Uno stage for Yard Guard. */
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

    const dog = animatedUno();
    dog.pose('happy');

    slot.append(bone.node, stun, dog.node);
    dogsLayer.append(slot);
    return { slot, bone, stun, dog, wasActive: index === 0, retreatTimer: 0 };
  });

  node.append(canvas, dogsLayer);

  const ctx = canvas.getContext('2d');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let palette = readPalette(node);
  const stopTheme = subscribeTheme(() => {
    palette = readPalette(node);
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
  };
  const observer = new ResizeObserver(resize);
  observer.observe(node);
  resize();

  const effects: VisualEffect[] = [];

  function pushEffect(effect: VisualEffect) {
    if (reducedMotion.matches && effect.kind === 'splinter') return;
    effects.push(effect);
  }

  function handleEvents(events: readonly YardEvent[], game: YardGuard) {
    for (const event of events) {
      if (event.type === 'shot' && event.slot !== undefined) {
        slots[event.slot]?.dog.nod();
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
          s.retreatTimer = 650;
          s.slot.classList.add('is-retreating');
          s.dog.pose('rest');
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

  function drawBackdrop(c: CanvasRenderingContext2D, game: YardGuard) {
    const W = YARD_CONFIG.width;
    const H = YARD_CONFIG.height;
    const sky = c.createLinearGradient(0, 0, 0, YARD_CONFIG.grassY + extraSky);
    sky.addColorStop(0, palette.skyTop);
    sky.addColorStop(1, palette.skyBottom);
    c.fillStyle = sky;
    c.fillRect(0, 0, W, H + extraSky);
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
    }

    // House on the right where annoyed dogs retreat
    c.fillStyle = palette.houseWall;
    c.strokeStyle = palette.ink;
    c.lineWidth = 2.5;
    c.fillRect(868, 300, 124, 152);
    c.strokeRect(868, 300, 124, 152);
    c.fillStyle = palette.houseRoof;
    c.beginPath();
    c.moveTo(852, 304);
    c.lineTo(930, 246);
    c.lineTo(1000, 304);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = palette.houseDoor;
    c.beginPath();
    c.roundRect(894, 366, 46, 86, [18, 18, 0, 0]);
    c.fill();
    c.stroke();
    c.fillStyle = '#f4ce7a';
    c.beginPath();
    c.arc(931, 412, 3.5, 0, Math.PI * 2);
    c.fill();

    // Grass lawn
    const lawn = c.createLinearGradient(0, YARD_CONFIG.grassY, 0, H);
    lawn.addColorStop(0, palette.grassTop);
    lawn.addColorStop(1, palette.grassBottom);
    c.fillStyle = lawn;
    c.fillRect(0, YARD_CONFIG.grassY, W, H - YARD_CONFIG.grassY);

    c.restore();

    // Side tree trunks framing the canopy
    c.fillStyle = palette.trunk;
    c.fillRect(0, 48, 36, YARD_CONFIG.grassY + extraSky - 48);
    c.fillRect(W - 36, 48, 36, YARD_CONFIG.grassY + extraSky - 48);

    // Lush oak canopy overhead
    const sway = reducedMotion.matches ? 0 : Math.sin(game.elapsedMs / 950) * 3;
    c.fillStyle = palette.canopyDark;
    for (let cx = 20; cx <= W - 20; cx += 92) {
      c.beginPath();
      c.arc(cx + sway * 0.5, 22, 68, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = palette.canopyMid;
    for (let cx = 56; cx <= W - 40; cx += 88) {
      c.beginPath();
      c.arc(cx - sway * 0.6, 44, 54, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = palette.canopyLight;
    for (let cx = 90; cx <= W - 60; cx += 126) {
      c.beginPath();
      c.arc(cx + sway, 28, 38, 0, Math.PI * 2);
      c.fill();
    }
  }

  function drawSquirrel(c: CanvasRenderingContext2D, x: number, y: number, windupMs: number, pendingKind: ThreatKind, facingRight: boolean) {
    c.save();
    c.translate(x, sceneY(y));
    c.scale(actorScale, actorScale);
    if (!facingRight) c.scale(-1, 1);

    // Bushy tail
    c.fillStyle = palette.squirrelBody;
    c.beginPath();
    c.ellipse(-18, -6, 13, 18, -0.45, 0, Math.PI * 2);
    c.fill();

    // Body & head
    c.beginPath();
    c.ellipse(0, 2, 13, 10, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = palette.squirrelBelly;
    c.beginPath();
    c.ellipse(3, 5, 7, 6, 0, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = palette.squirrelBody;
    c.beginPath();
    c.arc(10, -8, 9, 0, Math.PI * 2);
    c.fill();
    // Ears
    c.beginPath();
    c.moveTo(6, -15);
    c.lineTo(9, -23);
    c.lineTo(13, -15);
    c.fill();
    // Eye
    c.fillStyle = '#221c1a';
    c.beginPath();
    c.arc(13, -9, 2, 0, Math.PI * 2);
    c.fill();

    if (windupMs > 0) {
      if (pendingKind === 'limb') {
        c.strokeStyle = palette.bonk;
        c.lineWidth = 4;
        c.beginPath();
        c.arc(6, 14, 16, 0, Math.PI * 2);
        c.stroke();
      } else if (pendingKind === 'pinecone') {
        c.strokeStyle = palette.ricochet;
        c.lineWidth = 3;
        c.beginPath();
        c.arc(6, 14, 12, 0, Math.PI * 2);
        c.stroke();
      } else {
        c.strokeStyle = palette.fermata;
        c.lineWidth = 2.5;
        c.beginPath();
        c.arc(6, 14, 8, 0, Math.PI * 2);
        c.stroke();
      }
    }
    c.restore();
  }

  function drawFlyer(c: CanvasRenderingContext2D, flyer: YardFlyer, frozen: boolean) {
    const wave = reducedMotion.matches ? 0 : Math.sin(flyer.bobPhase);
    c.save();
    c.translate(flyer.x, sceneY(flyer.y) + wave * (flyer.kind === 'bird' ? 4 : 2.5));
    c.scale(actorScale, actorScale);

    if (flyer.kind === 'bird') {
      const dir = flyer.vx >= 0 ? 1 : -1;
      c.save();
      c.scale(dir, 1);

      // Slung egg until released
      if (!flyer.dropped) {
        c.fillStyle = palette.eggShell;
        c.strokeStyle = palette.ink;
        c.lineWidth = 1.5;
        c.beginPath();
        c.ellipse(2, 13, 6, 8, 0, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }

      // Tail feathers & body
      c.fillStyle = palette.birdBody;
      c.beginPath();
      c.moveTo(-14, 0);
      c.lineTo(-24, -6);
      c.lineTo(-22, 4);
      c.closePath();
      c.fill();

      c.beginPath();
      c.ellipse(0, 0, 15, 10, 0, 0, Math.PI * 2);
      c.fill();

      // Cream chest patch
      c.fillStyle = palette.eggShell;
      c.beginPath();
      c.ellipse(4, 3, 8, 5, 0, 0, Math.PI);
      c.fill();

      // Head & bright beak
      c.fillStyle = palette.birdBody;
      c.beginPath();
      c.arc(13, -6, 7.5, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = palette.birdBeak;
      c.beginPath();
      c.moveTo(19, -8);
      c.lineTo(27, -5);
      c.lineTo(19, -2);
      c.closePath();
      c.fill();
      c.fillStyle = '#221c1a';
      c.beginPath();
      c.arc(15, -7, 1.8, 0, Math.PI * 2);
      c.fill();

      // Flapping wing
      const flapY = -12 + wave * 9;
      c.fillStyle = palette.birdWing;
      c.beginPath();
      c.moveTo(-6, -2);
      c.quadraticCurveTo(0, flapY - 8, 8, -2);
      c.quadraticCurveTo(0, flapY * 0.3, -6, -2);
      c.fill();
      c.restore();
    } else {
      // Delivery quadcopter (drone)
      if (!flyer.dropped) {
        c.fillStyle = palette.packageBox;
        c.strokeStyle = palette.ink;
        c.lineWidth = 1.5;
        c.beginPath();
        c.roundRect(-10, 10, 20, 14, 3);
        c.fill();
        c.stroke();
        c.fillStyle = palette.packageTape;
        c.fillRect(-3, 10, 6, 14);
      }

      // Frame arms & landing skids
      c.strokeStyle = palette.droneBody;
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(-24, -4);
      c.lineTo(24, -4);
      c.moveTo(-12, 5);
      c.lineTo(-16, 12);
      c.moveTo(12, 5);
      c.lineTo(16, 12);
      c.stroke();

      // Rotor pods & spinning blades
      const rotorW = 14 + wave * 6;
      for (const rx of [-24, 24]) {
        c.fillStyle = palette.droneBody;
        c.fillRect(rx - 2, -10, 4, 7);
        c.fillStyle = 'rgba(255, 252, 247, 0.85)';
        c.beginPath();
        c.ellipse(rx, -11, rotorW, 2.5, 0, 0, Math.PI * 2);
        c.fill();
      }

      // Central chassis & status beacon
      c.fillStyle = palette.droneBody;
      c.beginPath();
      c.roundRect(-14, -6, 28, 13, 6);
      c.fill();
      c.fillStyle = flyer.dropped ? palette.wave : palette.droneAccent;
      c.beginPath();
      c.arc(0, 0, 3.5, 0, Math.PI * 2);
      c.fill();
    }

    if (frozen) {
      c.strokeStyle = palette.fermata;
      c.lineWidth = 3;
      c.beginPath();
      c.arc(0, 2, flyer.kind === 'drone' ? 34 : 26, 0, Math.PI * 2);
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

    if (kind === 'acorn') {
      c.fillStyle = palette.acornBody;
      c.beginPath();
      c.ellipse(0, 4, 11, 13, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = palette.acornCap;
      c.beginPath();
      c.ellipse(0, -6, 13, 7, 0, Math.PI, Math.PI * 2);
      c.fill();
      c.fillRect(-13, -7, 26, 4);
      c.fillRect(-2, -16, 4, 7);
    } else if (kind === 'pinecone') {
      c.fillStyle = palette.pinecone;
      c.beginPath();
      c.ellipse(0, 0, 15, 20, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#d9b589';
      c.lineWidth = 2;
      for (const rowY of [-9, -1, 7]) {
        c.beginPath();
        c.moveTo(-10, rowY);
        c.quadraticCurveTo(0, rowY + 5, 10, rowY);
        c.stroke();
      }
    } else if (kind === 'egg') {
      c.fillStyle = palette.eggShell;
      c.strokeStyle = palette.ink;
      c.lineWidth = 2;
      c.beginPath();
      c.ellipse(0, 2, 11, 15, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.fillStyle = palette.eggSpeckle;
      for (const [sx, sy, sr] of [[-4, -3, 1.8], [4, 2, 2.1], [-2, 8, 1.5]] as const) {
        c.beginPath();
        c.arc(sx, sy, sr, 0, Math.PI * 2);
        c.fill();
      }
    } else if (kind === 'package') {
      const halfW = 24 * scale;
      const halfH = 20 * scale;
      c.fillStyle = palette.packageBox;
      c.strokeStyle = palette.ink;
      c.lineWidth = mega ? 2.8 : 2;
      c.beginPath();
      c.roundRect(-halfW, -halfH, halfW * 2, halfH * 2, 5 * scale);
      c.fill();
      c.stroke();
      c.fillStyle = palette.packageTape;
      c.fillRect(-5 * scale, -halfH + 1, 10 * scale, halfH * 2 - 2);
      c.strokeStyle = '#8b5e32';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(-halfW + 3, -halfH + 8 * scale);
      c.lineTo(halfW - 3, -halfH + 8 * scale);
      c.stroke();
    } else {
      // Variable-size falling branch (including giant mega mini-bosses)
      const isMega = mega || scale >= 1.5;
      const halfW = 42 * scale;
      const halfH = 13 * scale;
      c.fillStyle = palette.limb;
      c.beginPath();
      c.roundRect(-halfW, -halfH, halfW * 2, halfH * 2, 10 * scale);
      c.fill();
      c.strokeStyle = '#3e2716';
      c.lineWidth = isMega ? 3 : 2.5;
      c.stroke();

      // Right branch stub & leaf
      c.fillStyle = palette.limb;
      c.beginPath();
      c.moveTo(14 * scale, -halfH);
      c.lineTo(28 * scale, -26 * scale);
      c.lineTo(35 * scale, -20 * scale);
      c.lineTo(25 * scale, -10 * scale);
      c.fill();
      c.fillStyle = palette.canopyLight;
      c.beginPath();
      c.ellipse(34 * scale, -27 * scale, 9 * scale, 5 * scale, -0.4, 0, Math.PI * 2);
      c.fill();

      if (isMega) {
        // Extra forked left twig, leaf cluster, and subtle bark knots for giant limbs
        c.fillStyle = palette.limb;
        c.beginPath();
        c.moveTo(-18 * scale, -halfH);
        c.lineTo(-30 * scale, -24 * scale);
        c.lineTo(-22 * scale, -27 * scale);
        c.lineTo(-10 * scale, -halfH);
        c.fill();
        c.fillStyle = palette.canopyLight;
        c.beginPath();
        c.ellipse(-28 * scale, -26 * scale, 8 * scale, 4.5 * scale, 0.45, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = '#4c301c';
        c.lineWidth = 2;
        c.beginPath();
        c.ellipse(-6 * scale, 1 * scale, 9 * scale, 4 * scale, 0, 0, Math.PI * 2);
        c.moveTo(8 * scale, -2 * scale);
        c.lineTo(26 * scale, -2 * scale);
        c.moveTo(-28 * scale, 3 * scale);
        c.lineTo(-16 * scale, 3 * scale);
        c.stroke();
      }
    }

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
    handleEvents(events, game);
    updateEffects(dtMs);

    // Sync HTML Uno slots + smooth bone Patience meters
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i]!;
      const dogState = game.dogs[i]!;
      if (dogState.active) {
        s.retreatTimer = 0;
        s.slot.hidden = false;
        s.slot.classList.remove('is-retreating');
        s.bone.update(dogState.patience, dogState.maxPatience);
        s.stun.hidden = dogState.stunMs <= 0;
        s.slot.classList.toggle('is-stunned', dogState.stunMs > 0);
        if (game.phase === 'victory') s.dog.pose('wag');
        else if (dogState.stunMs > 0) s.dog.pose('rest');
        else s.dog.pose(dogState.patience / dogState.maxPatience < 0.4 ? 'beg' : 'happy');
      } else if (s.retreatTimer > 0) {
        s.retreatTimer = Math.max(0, s.retreatTimer - dtMs);
        s.stun.hidden = true;
        s.bone.update(0, dogState.maxPatience);
        if (s.retreatTimer === 0) {
          s.slot.hidden = true;
          s.slot.classList.remove('is-retreating');
        }
      } else {
        s.slot.hidden = true;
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

    for (const squirrel of game.squirrels) {
      drawSquirrel(ctx, squirrel.x, squirrel.y, squirrel.windupMs, squirrel.pendingKind, squirrel.targetX >= squirrel.x);
    }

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

    // Soundwaves & ricochet trails
    for (const proj of game.projectiles) {
      const bounced = proj.bouncesLeft < game.resonanceLevel;
      const color = bounced ? palette.ricochet : palette.wave;
      if (proj.trail.length > 1) {
        ctx.strokeStyle = color;
        ctx.lineWidth = bounced ? 5 : 4;
        ctx.lineCap = 'round';
        ctx.globalAlpha = bounced ? 0.65 : 0.45;
        ctx.beginPath();
        ctx.moveTo(proj.trail[0]!.x, sceneY(proj.trail[0]!.y));
        for (let i = 1; i < proj.trail.length; i++) ctx.lineTo(proj.trail[i]!.x, sceneY(proj.trail[i]!.y));
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.save();
      ctx.translate(proj.x, sceneY(proj.y));
      ctx.strokeStyle = color;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, 12, -Math.PI * 0.85, -Math.PI * 0.15);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.font = '700 20px Nunito, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('♪', 0, 2);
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
    resetVisuals() {
      effects.length = 0;
      slots.forEach((s, i) => {
        s.retreatTimer = 0;
        s.slot.hidden = i !== 0;
        s.slot.classList.remove('is-retreating', 'is-stunned', 'is-bonked');
        s.stun.hidden = true;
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
