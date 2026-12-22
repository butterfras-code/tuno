import { ollie } from '../../shared/ui/ollie/index.js';
import unoStory from '../../assets/character/uno-welcome.svg' with { type: 'text' };
import percyStory from '../../assets/character/percy-welcome.svg' with { type: 'text' };
import trooperStory from '../../assets/character/trooper-welcome.svg' with { type: 'text' };
import daisyStory from '../../assets/character/daisy-welcome.svg' with { type: 'text' };

import unoClassicSit from '../../assets/character/classic/sit.svg' with { type: 'text' };
import unoClassicHappy from '../../assets/character/classic/happy.svg' with { type: 'text' };
import percyClassic from '../../assets/yard-pack/percy-beg.svg' with { type: 'text' };
import trooperClassic from '../../assets/yard-pack/trooper-beg.svg' with { type: 'text' };
import daisyClassic from '../../assets/yard-pack/daisy-beg.svg' with { type: 'text' };

import type { Buddy } from '../../../shared/theme/buddy.ts';
import type { CraftPathId } from '../../../apps/rhythm-craft/crafting.ts';

export type BuddyMood =
  | 'idle'
  | 'focused'
  | 'anticipate'
  | 'encourage'
  | 'happy'
  | 'excited'
  | 'celebrate';

/**
 * Construction tool geometry centered at (0, 0) where the dog's jaws grip the shaft.
 * The upper muzzle/lips are layered in front of this group, and the gripped lower jaw
 * is layered behind it so the tool passes physically through the mouth.
 */
function toolSvg(pathId: CraftPathId, classic: boolean): string {
  const stroke = classic ? '#231820' : '#2b1810';
  const sw = classic ? '4.8' : '4.4';

  if (pathId === 'house') {
    // Carpenter's claw hammer: warm oak handle gripped near center, steel head angled forward
    return `
      <g class="rcb-tool" data-tool="hammer" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round">
        <path d="M-118 -10 Q-128 -10 -128 0 Q-128 10 -118 10 L86 9 Q96 9 96 0 Q96 -9 86 -9 Z" fill="#d89248"/>
        <path d="M-114 -4.5 L80 -3.5" stroke="#f7d392" stroke-width="3" opacity=".84"/>
        <path d="M-114 5.5 L80 4.5" stroke="#8f511c" stroke-width="2.6" opacity=".62"/>
        <rect x="-28" y="-9.5" width="56" height="19" rx="4" fill="#21110c" opacity=".24" stroke="none"/>
        <g transform="translate(90 -1)">
          <path d="M-16 -36 L16 -36 L22 -15 L22 18 L16 35 L-16 35 Q-10 14 -10 0 Q-10 -14 -16 -36 Z" fill="#5e6d78"/>
          <path d="M-14 -36 Q-36 -33 -45 -14 Q-29 -16 -12 -19 Z" fill="#46535d"/>
          <rect x="7.5" y="-31" width="9" height="61" rx="2.5" fill="#9eb2bf" stroke="none"/>
          <path d="M-10 -31 L14 -31" stroke="#c3d3de" stroke-width="2.4" opacity=".76"/>
        </g>
      </g>`;
  }

  if (pathId === 'toy') {
    // Classic flat yellow carpenter's pencil with eraser, ferrule, shaved wood cone, and graphite tip
    return `
      <g class="rcb-tool" data-tool="pencil" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round">
        <path d="M-112 -10 L76 -10 L118 0 L76 10 L-112 10 Z" fill="#f7c438"/>
        <rect x="-124" y="-10" width="22" height="20" rx="5" fill="#eb7d73"/>
        <rect x="-104" y="-10" width="14" height="20" fill="#c7d1d8"/>
        <path d="M76 -10 L118 0 L76 10 Z" fill="#f5deb3"/>
        <path d="M100 -4.8 L118 0 L100 4.8 Z" fill="#272427" stroke="none"/>
        <path d="M-86 -4 L70 -4" stroke="#fff2a8" stroke-width="2.8" opacity=".82"/>
        <rect x="-26" y="-9.5" width="52" height="19" rx="4" fill="#21110c" opacity=".22" stroke="none"/>
      </g>`;
  }

  if (pathId === 'bed') {
    // Yellow measuring tape ribbon gripped in the jaws with compact slate/yellow reel & metal hook
    return `
      <g class="rcb-tool" data-tool="tape" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round">
        <path d="M-88 18 Q-42 -8 0 -4 Q48 2 108 -11 L112 7 Q48 20 0 13 Q-42 9 -82 32 Z" fill="#ffd447"/>
        <path d="M-64 12 L-61 20 M-40 5 L-38 14 M-16 0 L-15 9 M24 2 L23 11 M50 1 L49 10 M76 -4 L76 5 M96 -8 L97 2" stroke="#4a3319" stroke-width="2.8"/>
        <rect x="100" y="-11" width="14" height="18" rx="2.5" fill="#b4bec4"/>
        <g transform="translate(-94 24)">
          <rect x="-22" y="-19" width="38" height="38" rx="10" fill="#52606a"/>
          <circle cx="-3" cy="0" r="11" fill="#f6c438" stroke-width="3.2"/>
          <circle cx="-3" cy="0" r="3.8" fill="#52606a" stroke="none"/>
        </g>
        <rect x="-26" y="-6" width="52" height="18" rx="4" fill="#21110c" opacity=".2" stroke="none"/>
      </g>`;
  }

  // Feeding station (food) -> steel open-end/box-end spanner wrench
  return `
    <g class="rcb-tool" data-tool="wrench" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round">
      <path d="M-90 -9 L76 -9 L76 9 L-90 9 Z" fill="#b9c6cf"/>
      <path d="M-80 -3.5 L66 -3.5" stroke="#eef6fb" stroke-width="3" opacity=".86"/>
      <path d="M70 -26 C97 -30 119 -15 117 0 C119 15 97 30 70 26 L79 11 L99 11 L99 -11 L79 -11 Z" fill="#9fb0bc"/>
      <circle cx="-96" cy="0" r="19" fill="#9fb0bc"/>
      <circle cx="-96" cy="0" r="7.5" fill="#f7f4eb"/>
      <rect x="-26" y="-9" width="52" height="18" rx="4" fill="#21110c" opacity=".22" stroke="none"/>
    </g>`;
}

function hardHatDomeSvg(classic: boolean): string {
  const stroke = classic ? '#382218' : '#4a2614';
  const sw = classic ? '5.6' : '5.2';
  return `
    <g class="rcb-hardhat-dome" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round">
      <path d="M-122 8 C-120 -92 -52 -114 0 -114 C52 -114 120 -92 122 8 Q0 -16 -122 8 Z" fill="#f6ae1c"/>
      ${classic ? '' : '<path d="M-120 6 Q0 -18 120 6 L116 -13 Q0 -34 -116 -13 Z" fill="#df8e10" opacity=".44" stroke="none"/>'}
      ${classic ? '' : '<path d="M-96 -10 C-90 -70 -56 -90 -26 -94 L-54 -8 Z" fill="#fff29a" stroke="none" opacity=".78"/>'}
      <path d="M-23 -16 L-27 -110 Q0 -122 27 -110 L23 -16 Q0 -24 -23 -16 Z" fill="#ffd952"/>
    </g>`;
}

function hardHatBrimSvg(classic: boolean): string {
  const stroke = classic ? '#382218' : '#4a2614';
  const sw = classic ? '5.6' : '5.2';
  return `
    <g class="rcb-hardhat-brim" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round">
      <path d="M-130 14 Q0 -12 130 14 Q0 2 -130 14 Z" fill="#120c0e" opacity="${classic ? '.22' : '.34'}" stroke="none"/>
      <path d="M-142 12 Q0 -26 142 12 Q137 29 122 27 Q0 -1 -122 27 Q-137 29 -142 12 Z" fill="#ffdb5e"/>
      <path d="M-122 11 Q0 -18 122 11" fill="none" stroke="#fff5b8" stroke-width="3.4" opacity=".76"/>
    </g>`;
}

/**
 * Yellow construction hard hat centered at (0, 0) along the brow line.
 * Dome spans roughly x=[-124..124], y=[-116..10]; brim spans x=[-144..144], y=[-14..28].
 */
function hardHatSvg(classic: boolean): string {
  return `<g class="rcb-hardhat">${hardHatDomeSvg(classic)}${hardHatBrimSvg(classic)}</g>`;
}

/**
 * Gripped lower-jaw replacement inside the mouth layer when holding a tool.
 * Gives each dog a believable closed-bite chin behind the tool shaft instead of
 * overlaying a tool across a wide-open tongue/mouth.
 */
function grippedLowerJawStory(buddy: Buddy): string {
  if (buddy === 'Uno') {
    return `
      <g class="rcb-grip-jaw">
        <path fill="#22191c" stroke="#130e10" stroke-width="7" d="M-74 114 Q0 186 78 112 Q0 128 -74 114 Z"/>
        <path fill="#3b2626" d="M-64 118 Q0 156 68 116 Q0 132 -64 118 Z"/>
        <path fill="#6d6468" opacity=".48" d="M-42 152 Q0 174 44 150 Q0 163 -42 152 Z"/>
      </g>`;
  }
  if (buddy === 'Percy') {
    // Preserve Percy's broad chin and signature friendly slight underbite teeth
    return `
      <g class="rcb-grip-jaw">
        <path fill="#201820" stroke="#171317" stroke-width="2.8" d="M-38 22 Q2 66 42 20 Q2 32 -38 22 Z"/>
        <path fill="#4a262c" d="M-32 25 Q2 48 36 24 Q2 34 -32 25 Z"/>
        <path fill="#ffecd5" stroke="#171317" stroke-width="1.3" d="M-21 38 L-15 31 L-11 40 Z M17 39 L22 30 L27 37 Z"/>
      </g>`;
  }
  if (buddy === 'Trooper') {
    return `
      <g class="rcb-grip-jaw">
        <path fill="#f7e4cf" stroke="#321f19" stroke-width="2.4" d="M-32 34 Q2 66 35 34 Q2 44 -32 34 Z"/>
        <path fill="#382224" d="M-27 36 Q2 52 30 36 Q2 43 -27 36 Z"/>
      </g>`;
  }
  // Daisy: delicate golden-cream chin
  return `
    <g class="rcb-grip-jaw">
      <path fill="#f7e4cf" stroke="#45281b" stroke-width="2.2" d="M-20 44 Q2 65 23 44 Q2 50 -20 44 Z"/>
      <path fill="#472824" d="M-16 45 Q2 55 19 45 Z"/>
    </g>`;
}

function grippedLowerJawClassic(buddy: Buddy): string {
  if (buddy === 'Uno') {
    return `
      <g class="rcb-grip-jaw">
        <path d="M136 144 Q160 166 184 144 Q160 150 136 144 Z" fill="#2c2429" stroke="#1d1921" stroke-width="2.2"/>
        <path d="M142 146 Q160 157 178 146 Z" fill="#44232a"/>
      </g>`;
  }
  if (buddy === 'Percy') {
    // Percy's broad jaw + signature little underbite teeth
    return `
      <g class="rcb-grip-jaw">
        <path d="M-26 6 Q-4 32 24 6 Q-2 15 -26 6 Z" fill="#251a24" stroke="#1c151c" stroke-width="2.6"/>
        <path d="M-18 17 L-13 11 L-10 19 Z M8 17 L13 10 L16 17 Z" fill="#ffedd7" stroke="#1c151c" stroke-width="1.1"/>
      </g>`;
  }
  if (buddy === 'Trooper') {
    return `
      <g class="rcb-grip-jaw">
        <path d="M-22 9 Q-2 29 24 8 Q0 16 -22 9 Z" fill="#46262a" stroke="#371e1c" stroke-width="2.2"/>
        <path d="M-16 18 Q-1 26 16 17 Q0 22 -16 18 Z" fill="#edd3b3"/>
      </g>`;
  }
  // Daisy: delicate golden chin
  return `
    <g class="rcb-grip-jaw">
      <path d="M-22 11 Q-5 25 14 11 Q-4 16 -22 11 Z" fill="#b48966" stroke="#412522" stroke-width="2"/>
    </g>`;
}

interface StorybookSpec {
  readonly raw: string;
  readonly headId: string;
  readonly earsId: string;
  readonly eyesId: string;
  readonly mouthId: string;
  readonly muzzleId: string;
  readonly hatBeforeEars: boolean;
  readonly hatTransform: string;
  readonly toolTransform: string;
  readonly viewBox: string;
  readonly headPivot: string;
  readonly sparkleCoords: readonly [number, number, number, number];
}

const STORYBOOK_SPECS: Record<Exclude<Buddy,'Ollie'>, StorybookSpec> = {
  Uno: {
    raw: unoStory,
    headId: 'head',
    earsId: 'ears',
    eyesId: 'eyes',
    mouthId: 'smile',
    muzzleId: 'muzzle',
    hatBeforeEars: false,
    hatTransform: 'translate(-2 -130) rotate(2) scale(1.22 1.06)',
    toolTransform: 'translate(16 138) rotate(5) scale(1.28)',
    viewBox: '-22 -64 636 696',
    headPivot: '0 180',
    sparkleCoords: [42, 46, 540, 56],
  },
  Percy: {
    raw: percyStory,
    headId: 'percy-welcome-head',
    earsId: 'percy-welcome-ears',
    eyesId: 'percy-welcome-eyes',
    mouthId: 'percy-welcome-mouth',
    muzzleId: 'percy-welcome-muzzle',
    hatBeforeEars: false,
    hatTransform: 'translate(1 -58) rotate(2) scale(0.52 0.45)',
    toolTransform: 'translate(4 36) rotate(4) scale(0.52)',
    viewBox: '-12 -38 648 648',
    headPivot: '0 57',
    sparkleCoords: [48, 52, 564, 58],
  },
  Trooper: {
    raw: trooperStory,
    headId: 'trooper-welcome-head',
    earsId: 'trooper-welcome-ears',
    eyesId: 'trooper-welcome-eyes',
    mouthId: 'trooper-welcome-mouth',
    muzzleId: 'trooper-welcome-muzzle',
    hatBeforeEars: false,
    hatTransform: 'translate(0 -57) rotate(3) scale(0.49 0.43)',
    toolTransform: 'translate(4 44) rotate(5) scale(0.48)',
    viewBox: '-4 -36 620 626',
    headPivot: '0 57',
    sparkleCoords: [52, 54, 544, 56],
  },

  Daisy: {
    raw: daisyStory,
    headId: 'daisy-welcome-head',
    earsId: 'daisy-welcome-ears',
    eyesId: 'daisy-welcome-eyes',
    mouthId: 'daisy-welcome-mouth',
    muzzleId: 'daisy-welcome-muzzle',
    // Upright ears: place hard hat before #daisy-welcome-ears so her tall golden ears
    // emerge naturally around the hard hat crown without being chopped or buried.
    hatBeforeEars: true,
    hatTransform: 'translate(1 -48) rotate(4) scale(0.45 0.40)',
    toolTransform: 'translate(6 49) rotate(6) scale(0.42)',
    viewBox: '-2 74 568 574',
    headPivot: '0 57',
    sparkleCoords: [44, 148, 496, 152],
  },
};

interface ClassicPackSpec {
  readonly raw: string;
  readonly jawId: string;
  readonly hatBeforeNearEar: boolean;
  readonly hatTransform: string;
  readonly toolTransform: string;
  readonly viewBox: string;
  readonly sparkleCoords: readonly [number, number, number, number];
}

const CLASSIC_PACK_SPECS: Record<Exclude<Buddy, 'Uno'|'Ollie'>, ClassicPackSpec> = {
  Percy: {
    raw: percyClassic,
    jawId: 'open-grin',
    hatBeforeNearEar: false,
    // Inside #portrait (local skull: x=-58..56, y=-54..52; eyes y=-26..+15)
    hatTransform: 'translate(1 -47) rotate(-4) scale(0.49 0.42)',
    // Inside #muzzle (when whole dog is flipped horizontally to face right, tool head points right!)
    toolTransform: 'translate(-2 15) scale(-1 1) rotate(6) scale(0.39)',
    viewBox: '40 -28 248 238',
    sparkleCoords: [74, 10, 258, 18],
  },
  Trooper: {
    raw: trooperClassic,
    jawId: 'smile',
    hatBeforeNearEar: false,
    hatTransform: 'translate(1 -46) rotate(2) scale(0.46 0.40)',
    toolTransform: 'translate(-3 16) scale(-1 1) rotate(6) scale(0.37)',
    viewBox: '50 -14 230 218',
    sparkleCoords: [78, 16, 250, 22],
  },

  Daisy: {
    raw: daisyClassic,
    jawId: 'lower-jaw',
    // Upright ears: insert hat inside #portrait AFTER #skull and BEFORE #ear-near
    // so far ear sits behind hat crown and near ear sits cleanly in front of hat side.
    hatBeforeNearEar: true,
    hatTransform: 'translate(-2 -43) rotate(-6) scale(0.41 0.36)',
    toolTransform: 'translate(-4 15) scale(-1 1) rotate(6) scale(0.33)',
    viewBox: '38 -6 232 220',
    sparkleCoords: [64, 24, 242, 26],
  },
};

let uidCounter = 0;

function namespaceSvgIds(svgText: string, prefix: string): string {
  const ids = new Set<string>();
  svgText.replace(/\bid="([^"]+)"/g, (_, id: string) => {
    ids.add(id);
    return _;
  });
  let out = svgText;
  for (const id of ids) {
    const next = `${prefix}_${id}`;
    out = out.replaceAll(`id="${id}"`, `id="${next}"`);
    out = out.replaceAll(`url(#${id})`, `url(#${next})`);
    out = out.replaceAll(`href="#${id}"`, `href="#${next}"`);
    out = out.replaceAll(`aria-labelledby="${id}"`, `aria-labelledby="${next}"`);
  }
  return out;
}

function sparkleMarkup(coords: readonly [number, number, number, number], scale: number): string {
  const [x1, y1, x2, y2] = coords;
  return `<g class="rcb-sparkles" fill="#ffd359" stroke="#8f5b14" stroke-width="${(2.6 * scale).toFixed(1)}">
    <path transform="translate(${x1} ${y1}) scale(${(1.1 * scale).toFixed(2)})" d="M0-14Q2-2 12 0Q2 2 0 14Q-2 2-12 0Q-2-2 0-14Z"/>
    <path transform="translate(${x2} ${y2}) scale(${(0.9 * scale).toFixed(2)})" d="M0-14Q2-2 12 0Q2 2 0 14Q-2 2-12 0Q-2-2 0-14Z"/>
  </g>`;
}

export function renderConstructionBuddy(
  buddy: Buddy,
  pathId: CraftPathId,
  theme: string,
  mood: BuddyMood = 'idle',
): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'rc-buddy-stage';
  wrap.dataset.buddy = buddy;
  wrap.dataset.tool = pathId;
  wrap.dataset.mood = mood;
  wrap.dataset.family = theme === 'classic' ? 'classic' : 'storybook';
  wrap.setAttribute('aria-hidden', 'true');

  const prefix = `rcb${++uidCounter}`;
  const classic = theme === 'classic';

  if (buddy==='Ollie') {
    const {root,id}=ollie(classic);
    root.classList.add('rc-buddy-svg');
    root.setAttribute('viewBox',classic?'0 6 440 464':'0 -26 465 506');
    const head=id('Head');
    head.classList.add('rcb-head');
    for (const side of ['Far','Near']) {
      const eye=document.createElementNS('http://www.w3.org/2000/svg','g');
      eye.classList.add('rcb-eyes');
      id('Head-Eyes-'+side+'-iris').before(eye);
      for(const part of ['iris','pupil','glint','lid']) eye.append(id('Head-Eyes-'+side+'-'+part));
    }
    const hat=classic?'translate(171 128) scale(.84 .77)':'translate(156 91) scale(.73 .68)';
    head.insertAdjacentHTML('beforeend','<g class="rcb-hat-mount" transform="'+hat+'">'+hardHatSvg(classic)+'</g>');
    const grip=classic?'translate(153 246)':'translate(145 194)';
    id('Head-Muzzle-and-jaw-Mouth').insertAdjacentHTML('afterend','<g class="rcb-tool-mount" transform="'+grip+' rotate(6) scale(-.68 .68)">'+toolSvg(pathId,classic)+'</g>');
    root.querySelector('g[id]')!.setAttribute('transform','translate(440 0) scale(-1 1)');
    if (['excited','celebrate','happy'].includes(mood)) root.insertAdjacentHTML('beforeend',sparkleMarkup([54,76,383,86],.7));
    wrap.append(root);
    return wrap;
  }
  if (!classic) {
    const spec = STORYBOOK_SPECS[buddy];
    const namespaced = namespaceSvgIds(spec.raw, prefix);
    const doc = new DOMParser().parseFromString(namespaced, 'image/svg+xml');
    const svg = doc.documentElement as unknown as SVGSVGElement;
    svg.setAttribute('viewBox', spec.viewBox);
    svg.removeAttribute('width');
    svg.removeAttribute('height');
    svg.classList.add('rc-buddy-svg');

    const head = svg.querySelector(`#${prefix}_${spec.headId}`);
    const ears = svg.querySelector(`#${prefix}_${spec.earsId}`);
    const eyes = svg.querySelector(`#${prefix}_${spec.eyesId}`);
    const mouth = svg.querySelector(`#${prefix}_${spec.mouthId}`);
    const muzzle = svg.querySelector(`#${prefix}_${spec.muzzleId}`);

    if (head) {
      head.classList.add('rcb-head');
      if (eyes) eyes.classList.add('rcb-eyes');

      // Replace wide-open mouth with anatomically gripped lower jaw so the tool sits
      // physically between lower jaw (behind) and upper muzzle/lips (in front).
      if (mouth) {
        mouth.innerHTML = grippedLowerJawStory(buddy);
      }
      if (muzzle) {
        muzzle.insertAdjacentHTML(
          'beforebegin',
          `<g class="rcb-tool-mount" transform="${spec.toolTransform}">${toolSvg(pathId, false)}</g>`,
        );
      }

      if (spec.hatBeforeEars && ears) {
        // Split dome (behind upright ears) and brim (in front of forehead, above eyes)
        ears.insertAdjacentHTML(
          'beforebegin',
          `<g class="rcb-hat-mount" transform="${spec.hatTransform}">${hardHatDomeSvg(false)}</g>`,
        );
        ears.insertAdjacentHTML(
          'afterend',
          `<g class="rcb-hat-mount rcb-hat-brim-mount" transform="${spec.hatTransform}">${hardHatBrimSvg(false)}</g>`,
        );
      } else {
        head.insertAdjacentHTML(
          'beforeend',
          `<g class="rcb-hat-mount" transform="${spec.hatTransform}">${hardHatSvg(false)}</g>`,
        );
      }
    }

    if (mood === 'excited' || mood === 'celebrate' || mood === 'happy') {
      svg.insertAdjacentHTML('beforeend', sparkleMarkup(spec.sparkleCoords, 1.35));
    }

    wrap.append(svg);
    return wrap;
  }

  // --- Classic Family ---
  if (buddy === 'Uno') {
    const rawClassic = mood === 'celebrate' || mood === 'excited' ? unoClassicHappy : unoClassicSit;
    const namespaced = namespaceSvgIds(rawClassic, prefix);
    const doc = new DOMParser().parseFromString(namespaced, 'image/svg+xml');
    const svg = doc.documentElement as unknown as SVGSVGElement;
    svg.setAttribute('viewBox', '38 -6 244 236');
    svg.removeAttribute('width');
    svg.removeAttribute('height');
    svg.classList.add('rc-buddy-svg');

    const head = svg.querySelector(`#${prefix}_head`);
    const eyes = svg.querySelector(`#${prefix}_eyes`);
    const jaw = svg.querySelector(`#${prefix}_jaw`);
    const muzzle = svg.querySelector(`#${prefix}_muzzle`);
    const tail = svg.querySelector(`#${prefix}_tail`);
    if (tail) tail.setAttribute('display', 'none');

    if (head) {
      head.classList.add('rcb-head');
      if (eyes) eyes.classList.add('rcb-eyes');
      if (jaw) {
        jaw.innerHTML = grippedLowerJawClassic('Uno');
      }
      if (muzzle) {
        // Insert tool between #jaw (behind) and #muzzle (foreground upper lips & nose)
        muzzle.insertAdjacentHTML(
          'beforebegin',
          `<g class="rcb-tool-mount" transform="translate(160 150) rotate(5) scale(0.45)">${toolSvg(pathId, true)}</g>`,
        );
      }
      // Properly proportioned hard hat fitted to Uno's skull (x=95..225, y=44..170) above eyes (y=78+)
      head.insertAdjacentHTML(
        'beforeend',
        `<g class="rcb-hat-mount" transform="translate(160 56) rotate(-3) scale(0.55 0.47)">${hardHatSvg(true)}</g>`,
      );
    }

    if (mood === 'excited' || mood === 'celebrate' || mood === 'happy') {
      svg.insertAdjacentHTML('beforeend', sparkleMarkup([66, 22, 254, 24], 0.6));
    }

    wrap.append(svg);
    return wrap;
  }

  // Classic Percy, Trooper, Daisy (yard-pack illustrations, flipped horizontally as a whole to face right toward workspace)
  const spec = CLASSIC_PACK_SPECS[buddy];
  const namespaced = namespaceSvgIds(spec.raw, prefix);
  const doc = new DOMParser().parseFromString(namespaced, 'image/svg+xml');
  const svg = doc.documentElement as unknown as SVGSVGElement;
  svg.setAttribute('viewBox', spec.viewBox);
  svg.removeAttribute('width');
  svg.removeAttribute('height');
  svg.classList.add('rc-buddy-svg');

  const flipWrap = doc.createElementNS('http://www.w3.org/2000/svg', 'g');
  flipWrap.setAttribute('class', 'rcb-flip');
  flipWrap.setAttribute('transform', 'translate(300 0) scale(-1 1)');
  for (const child of Array.from(svg.childNodes)) {
    if (child.nodeType === 1) {
      const tag = (child as Element).tagName.toLowerCase();
      if (tag === 'defs' || tag === 'title') continue;
    }
    flipWrap.appendChild(child);
  }
  svg.appendChild(flipWrap);

  const head = svg.querySelector(`#${prefix}_head`);
  const portrait = svg.querySelector(`#${prefix}_portrait`);
  const nearEar = svg.querySelector(`#${prefix}_ear-near`);
  const farEye = svg.querySelector(`#${prefix}_far-eye`);
  const nearEye = svg.querySelector(`#${prefix}_near-eye`);
  const muzzle = svg.querySelector(`#${prefix}_muzzle`);
  const quietJaw = svg.querySelector(`#${prefix}_${spec.jawId}`);

  if (head) head.classList.add('rcb-head');
  for (const eye of [farEye, nearEye]) {
    if (!eye) continue;
    // Blink inside the eye so CSS animation preserves its authored placement.
    const lid = doc.createElementNS('http://www.w3.org/2000/svg', 'g');
    lid.classList.add('rcb-eyes');
    lid.append(...Array.from(eye.childNodes));
    eye.append(lid);
  }

  // Attach tool INSIDE #muzzle, right after the gripped lower jaw and BEFORE the upper muzzle/lips
  if (quietJaw) {
    quietJaw.innerHTML = grippedLowerJawClassic(buddy);
    quietJaw.insertAdjacentHTML(
      'afterend',
      `<g class="rcb-tool-mount" transform="${spec.toolTransform}">${toolSvg(pathId, true)}</g>`,
    );
  } else if (muzzle) {
    muzzle.insertAdjacentHTML(
      'afterbegin',
      `<g class="rcb-tool-mount" transform="${spec.toolTransform}">${toolSvg(pathId, true)}</g>`,
    );
  }

  // Attach hard hat INSIDE #portrait so it moves rigidly with #head during animations
  if (portrait) {
    const hatMarkup = `<g class="rcb-hat-mount" transform="${spec.hatTransform}">${hardHatSvg(true)}</g>`;
    if (spec.hatBeforeNearEar && nearEar) {
      nearEar.insertAdjacentHTML('beforebegin', hatMarkup);
    } else {
      portrait.insertAdjacentHTML('beforeend', hatMarkup);
    }
  }

  if (mood === 'excited' || mood === 'celebrate' || mood === 'happy') {
    svg.insertAdjacentHTML('beforeend', sparkleMarkup(spec.sparkleCoords, 0.55));
  }

  wrap.append(svg);
  return wrap;
}
