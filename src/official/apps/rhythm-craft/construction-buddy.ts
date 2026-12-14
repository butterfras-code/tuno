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

export type BuddyMood = 'idle' | 'happy' | 'excited' | 'celebrate';

function toolSvg(pathId: CraftPathId, classic: boolean): string {
  const stroke = classic ? '#2c1e28' : '#2d1a12';
  if (pathId === 'house') {
    return `
      <g class="rcb-tool" stroke="${stroke}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
        <path d="M-112 -14 Q-122 -14 -122 0 Q-122 14 -112 14 L84 11 Q94 11 94 0 Q94 -11 84 -11 Z" fill="#d89248"/>
        <path d="M-108 -7 L76 -5" stroke="#f7cf8b" stroke-width="3.5" opacity=".82"/>
        <path d="M-108 8 L76 6" stroke="#995b22" stroke-width="3" opacity=".6"/>
        <ellipse cx="0" cy="0" rx="46" ry="12" fill="#23120d" opacity=".32" stroke="none"/>
        <g transform="translate(88 0)">
          <path d="M-18 -38 L16 -38 L22 -16 L22 18 L16 36 L-18 36 Q-12 14 -12 0 Q-12 -14 -18 -38 Z" fill="#5e6d77"/>
          <path d="M-16 -38 Q-38 -34 -46 -14 Q-30 -16 -14 -19 Z" fill="#46535c"/>
          <rect x="8" y="-32" width="9" height="62" rx="2.5" fill="#95a9b5" stroke="none"/>
          <path d="M-12 -32 L14 -32" stroke="#b6c7d1" stroke-width="2.5" opacity=".7"/>
        </g>
        <path d="M-36 -11 L-29 1 L-21 -11 Z M34 -11 L41 1 L49 -11 Z" fill="#fff4dd" stroke="${stroke}" stroke-width="2.8"/>
      </g>`;
  }
  if (pathId === 'toy') {
    return `
      <g class="rcb-tool" stroke="${stroke}" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round">
        <path d="M-104 -11 L70 -11 L108 0 L70 11 L-104 11 Z" fill="#f7c43b"/>
        <rect x="-114" y="-11" width="20" height="22" rx="5" fill="#ee857a"/>
        <rect x="-96" y="-11" width="14" height="22" fill="#c9d2d8"/>
        <path d="M70 -11 L108 0 L70 11 Z" fill="#f5deb3"/>
        <path d="M92 -5 L108 0 L92 5 Z" fill="#2c292b" stroke="none"/>
        <path d="M-76 -4 L64 -4" stroke="#fff0a6" stroke-width="3" opacity=".8"/>
        <ellipse cx="0" cy="0" rx="42" ry="10" fill="#23120d" opacity=".28" stroke="none"/>
        <path d="M-34 -10 L-28 0 L-21 -10 Z M32 -10 L38 0 L45 -10 Z" fill="#fff4dd" stroke="${stroke}" stroke-width="2.5"/>
      </g>`;
  }
  if (pathId === 'bed') {
    return `
      <g class="rcb-tool" stroke="${stroke}" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round">
        <path d="M-96 24 Q-54 -16 0 -7 Q54 4 102 -12 L106 8 Q54 24 0 13 Q-54 3 -88 38 Z" fill="#ffd447"/>
        <path d="M-68 15 L-64 24 M-44 6 L-42 16 M-20 1 L-19 10 M24 4 L22 13 M48 4 L47 13 M72 -1 L72 9 M90 -6 L92 4" stroke="#4a3319" stroke-width="3"/>
        <rect x="92" y="-12" width="14" height="20" rx="2.5" fill="#b4bec4"/>
        <ellipse cx="0" cy="3" rx="38" ry="10" fill="#23120d" opacity=".25" stroke="none"/>
      </g>`;
  }
  return `
    <g class="rcb-tool" stroke="${stroke}" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round">
      <path d="M-82 -10 L70 -10 L70 10 L-82 10 Z" fill="#b9c6cf"/>
      <path d="M-72 -4 L60 -4" stroke="#edf5fa" stroke-width="3.2" opacity=".85"/>
      <path d="M64 -26 C90 -30 112 -15 110 0 C112 15 90 30 64 26 L73 11 L92 11 L92 -11 L73 -11 Z" fill="#9fb0bc"/>
      <circle cx="-86" cy="0" r="18" fill="#9fb0bc"/>
      <circle cx="-86" cy="0" r="7" fill="#f7f4eb"/>
      <ellipse cx="0" cy="0" rx="40" ry="10" fill="#23120d" opacity=".28" stroke="none"/>
    </g>`;
}

function hardHatSvg(classic: boolean): string {
  const stroke = classic ? '#3c251c' : '#4a2614';
  return `
    <g class="rcb-hardhat" stroke="${stroke}" stroke-width="5.5" stroke-linejoin="round" stroke-linecap="round">
      <path d="M-136 16 Q0 -12 136 16 Q0 4 -136 16 Z" fill="#120c0e" opacity="${classic ? '.22' : '.36'}" stroke="none"/>
      <path d="M-126 10 C-124 -94 -54 -116 0 -116 C54 -116 124 -94 126 10 Q0 -16 -126 10 Z" fill="#f6ae1c"/>
      ${classic ? '' : '<path d="M-124 8 Q0 -18 124 8 L120 -12 Q0 -34 -120 -12 Z" fill="#df8e10" opacity=".45" stroke="none"/>'}
      ${classic ? '' : '<path d="M-100 -10 C-94 -72 -58 -92 -28 -96 L-56 -8 Z" fill="#fff29a" stroke="none" opacity=".78"/>'}
      <path d="M-24 -16 L-28 -112 Q0 -124 28 -112 L24 -16 Q0 -24 -24 -16 Z" fill="#ffd952"/>
      <path d="M-148 14 Q0 -26 148 14 Q142 32 126 30 Q0 0 -126 30 Q-142 32 -148 14 Z" fill="#ffdb5e"/>
      <path d="M-128 13 Q0 -18 128 13" fill="none" stroke="#fff5b8" stroke-width="3.5" opacity=".75"/>
    </g>`;
}

interface StorybookSpec {
  readonly raw: string;
  readonly headId: string;
  readonly mouthId: string;
  readonly muzzleId: string;
  readonly hatTransform: string;
  readonly toolTransform: string;
  readonly jawTightenTransform: string;
  readonly viewBox: string;
}

const STORYBOOK_SPECS: Record<Buddy, StorybookSpec> = {
  Uno: {
    raw: unoStory,
    headId: 'head',
    mouthId: 'smile',
    muzzleId: 'muzzle',
    hatTransform: 'translate(-2 -128) rotate(-2) scale(1.48 1.24)',
    toolTransform: 'translate(22 154) rotate(-6) scale(1.62)',
    jawTightenTransform: 'translate(0 18) scale(1 0.84)',
    viewBox: '24 24 530 530',
  },
  Percy: {
    raw: percyStory,
    headId: 'percy-welcome-head',
    mouthId: 'percy-welcome-mouth',
    muzzleId: 'percy-welcome-muzzle',
    hatTransform: 'translate(1 -50) rotate(-1) scale(0.58 0.49)',
    toolTransform: 'translate(6 40) rotate(-5) scale(0.62)',
    jawTightenTransform: 'translate(0 4) scale(1 0.85)',
    viewBox: '42 2 332 332',
  },
  Trooper: {
    raw: trooperStory,
    headId: 'trooper-welcome-head',
    mouthId: 'trooper-welcome-mouth',
    muzzleId: 'trooper-welcome-muzzle',
    hatTransform: 'translate(1 -50) rotate(-1) scale(0.58 0.49)',
    toolTransform: 'translate(6 38) rotate(-5) scale(0.62)',
    jawTightenTransform: 'translate(0 4) scale(1 0.85)',
    viewBox: '42 2 332 332',
  },
  Daisy: {
    raw: daisyStory,
    headId: 'daisy-welcome-head',
    mouthId: 'daisy-welcome-mouth',
    muzzleId: 'daisy-welcome-muzzle',
    hatTransform: 'translate(1 -52) rotate(-1) scale(0.56 0.48)',
    toolTransform: 'translate(6 42) rotate(-6) scale(0.58)',
    jawTightenTransform: 'translate(0 4) scale(1 0.85)',
    viewBox: '40 12 332 332',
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

export function renderConstructionBuddy(
  buddy: Buddy,
  pathId: CraftPathId,
  theme: string,
  mood: BuddyMood = 'idle',
): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'rc-buddy-stage';
  wrap.dataset.buddy = buddy;
  wrap.dataset.mood = mood;
  wrap.dataset.family = theme === 'classic' ? 'classic' : 'storybook';
  wrap.setAttribute('aria-hidden', 'true');

  const prefix = `rcb${++uidCounter}`;
  const classic = theme === 'classic';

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
    const mouth = svg.querySelector(`#${prefix}_${spec.mouthId}`);
    const muzzle = svg.querySelector(`#${prefix}_${spec.muzzleId}`);

    if (head) {
      if (mouth && mood !== 'celebrate') {
        const existing = mouth.getAttribute('transform') ?? '';
        mouth.setAttribute('transform', `${existing} ${spec.jawTightenTransform}`.trim());
      }
      if (muzzle && mood !== 'celebrate') {
        muzzle.insertAdjacentHTML(
          'beforebegin',
          `<g transform="${spec.toolTransform}">${toolSvg(pathId, false)}</g>`,
        );
      }
      head.insertAdjacentHTML(
        'beforeend',
        `<g transform="${spec.hatTransform}">${hardHatSvg(false)}</g>`,
      );
    }

    if (mood === 'excited' || mood === 'celebrate') {
      svg.insertAdjacentHTML(
        'beforeend',
        `<g class="rcb-sparkles" fill="#ffd359" stroke="#8f5b14" stroke-width="3">
          <path transform="translate(88 106) scale(1.15)" d="M0-14Q2-2 12 0Q2 2 0 14Q-2 2-12 0Q-2-2 0-14Z"/>
          <path transform="translate(468 98) scale(0.95)" d="M0-14Q2-2 12 0Q2 2 0 14Q-2 2-12 0Q-2-2 0-14Z"/>
        </g>`,
      );
    }

    wrap.append(svg);
    return wrap;
  }

  const rawClassic = buddy === 'Uno'
    ? (mood === 'celebrate' || mood === 'excited' ? unoClassicHappy : unoClassicSit)
    : buddy === 'Percy'
      ? percyClassic
      : buddy === 'Trooper'
        ? trooperClassic
        : daisyClassic;

  const namespaced = namespaceSvgIds(rawClassic, prefix);
  const doc = new DOMParser().parseFromString(namespaced, 'image/svg+xml');
  const svg = doc.documentElement as unknown as SVGSVGElement;
  svg.setAttribute('viewBox', buddy === 'Uno' ? '36 14 248 244' : '24 12 252 248');
  svg.removeAttribute('width');
  svg.removeAttribute('height');
  svg.classList.add('rc-buddy-svg');

  if (buddy === 'Uno') {
    const head = svg.querySelector(`#${prefix}_head`);
    if (head) {
      if (mood !== 'celebrate') {
        head.insertAdjacentHTML(
          'beforeend',
          `<g transform="translate(158 134) rotate(-6) scale(0.38)">${toolSvg(pathId, true)}</g>`,
        );
      }
      head.insertAdjacentHTML(
        'beforeend',
        `<g transform="translate(158 64) rotate(-3) scale(0.36 0.31)">${hardHatSvg(true)}</g>`,
      );
    }
  } else {
    const rootGroup = svg.querySelector('g');
    if (rootGroup) {
      rootGroup.setAttribute(
        'transform',
        `translate(300 0) scale(-1 1) ${rootGroup.getAttribute('transform') ?? ''}`,
      );
    }
    svg.insertAdjacentHTML(
      'beforeend',
      `<g transform="translate(168 68) rotate(4) scale(0.37 0.31)">${hardHatSvg(true)}</g>`,
    );
    if (mood !== 'celebrate') {
      svg.insertAdjacentHTML(
        'beforeend',
        `<g transform="translate(198 128) rotate(-8) scale(0.35)">${toolSvg(pathId, true)}</g>`,
      );
    }
  }

  wrap.append(svg);
  return wrap;
}
