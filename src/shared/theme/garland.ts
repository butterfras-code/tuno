import { el } from '../ui/components.ts';

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Vintage C9 big-bulb Christmas lights scaled to ~55% of the prototype size (~16px bulbs).
 * Uses a seamless 200px repeating SVG pattern so bulbs stay crisp and 1:1 from 320px phones to 4K classrooms.
 * Glow is static so decorative lights never distract or read as a rhythm timing cue.
 */
export function createFiresideGarland(): HTMLElement {
  const host = el('div', 'theme-garland theme-garland--fireside');
  host.setAttribute('aria-hidden', 'true');
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '30');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.innerHTML = `
    <defs>
      <radialGradient id="c9-glow-red"><stop offset="0%" stop-color="#ff4d57" stop-opacity="0.72"/><stop offset="100%" stop-color="#ff4d57" stop-opacity="0"/></radialGradient>
      <radialGradient id="c9-glow-gold"><stop offset="0%" stop-color="#ffd24c" stop-opacity="0.78"/><stop offset="100%" stop-color="#ffd24c" stop-opacity="0"/></radialGradient>
      <radialGradient id="c9-glow-green"><stop offset="0%" stop-color="#35c473" stop-opacity="0.68"/><stop offset="100%" stop-color="#35c473" stop-opacity="0"/></radialGradient>
      <radialGradient id="c9-glow-blue"><stop offset="0%" stop-color="#4ba0f2" stop-opacity="0.68"/><stop offset="100%" stop-color="#4ba0f2" stop-opacity="0"/></radialGradient>
      <radialGradient id="c9-glow-orange"><stop offset="0%" stop-color="#ff9338" stop-opacity="0.72"/><stop offset="100%" stop-color="#ff9338" stop-opacity="0"/></radialGradient>
      <g id="c9-socket">
        <rect x="-2.5" y="-0.6" width="5" height="2.9" rx="0.7" fill="#1e3c2c"/>
        <rect x="-3.1" y="1.8" width="6.2" height="2.8" rx="0.9" fill="#27503a" stroke="#162e21" stroke-width="0.5"/>
      </g>
      <path id="c9-glass" d="M-2.7 4.6 C-4.4 6.7 -5 10.2 -3.4 13.7 C-2.2 16.1 -0.9 17.3 0 17.6 C0.9 17.3 2.2 16.1 3.4 13.7 C5 10.2 4.4 6.7 2.7 4.6 Z"/>
      <path id="c9-shine" d="M-2 6.6 C-3 8.4 -3.1 10.9 -2.1 13.3" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" opacity="0.58"/>
      <circle id="c9-dot" cx="1.5" cy="8.1" r="0.7" fill="#ffffff" opacity="0.48"/>
      <pattern id="c9-garland-tile" width="200" height="30" patternUnits="userSpaceOnUse">
        <path d="M0 2 Q100 13 200 2" fill="none" stroke="#1f3b2c" stroke-width="2.1" stroke-linecap="round"/>
        <path d="M0 2.4 Q100 13.4 200 2.4" fill="none" stroke="#315a43" stroke-width="0.65" opacity="0.6"/>
        <g transform="translate(20 4.2) rotate(9)">
          <circle cx="0" cy="11.5" r="10" fill="url(#c9-glow-red)"/>
          <use href="#c9-glass" fill="#d42b38" stroke="#8a1822" stroke-width="0.6"/>
          <use href="#c9-shine"/><use href="#c9-dot"/><use href="#c9-socket"/>
        </g>
        <g transform="translate(60 6.8) rotate(3)">
          <circle cx="0" cy="11.5" r="10.5" fill="url(#c9-glow-gold)"/>
          <use href="#c9-glass" fill="#ebb02d" stroke="#9e6d0e" stroke-width="0.6"/>
          <use href="#c9-shine"/><use href="#c9-dot"/><use href="#c9-socket"/>
        </g>
        <g transform="translate(100 7.5) rotate(0)">
          <circle cx="0" cy="11.5" r="10" fill="url(#c9-glow-green)"/>
          <use href="#c9-glass" fill="#218c54" stroke="#115431" stroke-width="0.6"/>
          <use href="#c9-shine"/><use href="#c9-dot"/><use href="#c9-socket"/>
        </g>
        <g transform="translate(140 6.8) rotate(-3)">
          <circle cx="0" cy="11.5" r="10" fill="url(#c9-glow-blue)"/>
          <use href="#c9-glass" fill="#2d74b8" stroke="#1a4773" stroke-width="0.6"/>
          <use href="#c9-shine"/><use href="#c9-dot"/><use href="#c9-socket"/>
        </g>
        <g transform="translate(180 4.2) rotate(-9)">
          <circle cx="0" cy="11.5" r="10" fill="url(#c9-glow-orange)"/>
          <use href="#c9-glass" fill="#e56d29" stroke="#994010" stroke-width="0.6"/>
          <use href="#c9-shine"/><use href="#c9-dot"/><use href="#c9-socket"/>
        </g>
      </pattern>
    </defs>
    <rect width="100%" height="30" fill="url(#c9-garland-tile)"/>
  `;
  host.append(svg);
  return host;
}

const GARLAND_ATTR = 'data-theme-garland';

function makeSvg(width: string, height: string, markup: string, preserveAspectRatio = 'none'): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', width);
  svg.setAttribute('height', height);
  svg.setAttribute('preserveAspectRatio', preserveAspectRatio);
  svg.innerHTML = markup;
  return svg;
}

/**
 * Over-the-top North Pole pine swag garland with icicles, velvet bows, gold tinsel,
 * swaying ornaments, and twinkling multicolor C9 bulbs on a seamless 320px repeating tile.
 */
export function createWonderlandGarland(): HTMLElement {
  const host = el('div', 'theme-garland theme-garland--wonderland');
  host.setAttribute('aria-hidden', 'true');
  const svg = makeSvg('100%', '40', `
    <defs>
      <radialGradient id="wl-glow-red"><stop offset="0%" stop-color="#ff3048" stop-opacity="0.9"/><stop offset="100%" stop-color="#ff3048" stop-opacity="0"/></radialGradient>
      <radialGradient id="wl-glow-gold"><stop offset="0%" stop-color="#ffe14d" stop-opacity="0.95"/><stop offset="100%" stop-color="#ffe14d" stop-opacity="0"/></radialGradient>
      <radialGradient id="wl-glow-green"><stop offset="0%" stop-color="#2ee87a" stop-opacity="0.9"/><stop offset="100%" stop-color="#2ee87a" stop-opacity="0"/></radialGradient>
      <radialGradient id="wl-glow-blue"><stop offset="0%" stop-color="#48c6ff" stop-opacity="0.9"/><stop offset="100%" stop-color="#48c6ff" stop-opacity="0"/></radialGradient>
      <radialGradient id="wl-glow-pink"><stop offset="0%" stop-color="#ff52c2" stop-opacity="0.9"/><stop offset="100%" stop-color="#ff52c2" stop-opacity="0"/></radialGradient>
      <linearGradient id="wl-icicle" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.95"/>
        <stop offset="65%" stop-color="#cceeff" stop-opacity="0.82"/>
        <stop offset="100%" stop-color="#8bd6ff" stop-opacity="0.5"/>
      </linearGradient>
      <pattern id="wl-cane-orn" width="8" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
        <rect width="8" height="16" fill="#fffdf8"/>
        <rect width="4" height="16" fill="#d91632"/>
      </pattern>
      <g id="wl-socket">
        <rect x="-2.8" y="-0.8" width="5.6" height="3.2" rx="0.8" fill="#133822"/>
        <rect x="-3.4" y="2" width="6.8" height="3" rx="1" fill="#d4a428" stroke="#7d5909" stroke-width="0.6"/>
      </g>
      <path id="wl-glass" d="M-3.1 5 C-5 7.4 -5.6 11.2 -3.9 15.1 C-2.5 17.8 -1 19 0 19.3 C1 19 2.5 17.8 3.9 15.1 C5.6 11.2 5 7.4 3.1 5 Z"/>
      <path id="wl-shine" d="M-2.2 7.2 C-3.2 9.2 -3.3 12 -2.2 14.5" stroke="#ffffff" stroke-width="1.35" stroke-linecap="round" opacity="0.72"/>
      <g id="wl-bow">
        <path d="M0 4 C-9 -4 -17 -3 -16 4 C-15 11 -6 10 0 5 Z" fill="#d61532" stroke="#7a091a" stroke-width="0.9"/>
        <path d="M0 4 C9 -4 17 -3 16 4 C15 11 6 10 0 5 Z" fill="#d61532" stroke="#7a091a" stroke-width="0.9"/>
        <path d="M-3 6 L-9 19 L-3 16 L0 8 Z" fill="#b31029" stroke="#7a091a" stroke-width="0.8"/>
        <path d="M3 6 L9 19 L3 16 L0 8 Z" fill="#b31029" stroke="#7a091a" stroke-width="0.8"/>
        <circle cx="0" cy="4.5" r="3.4" fill="#ffd23f" stroke="#996d08" stroke-width="0.8"/>
      </g>
      <pattern id="wl-garland-tile" width="224" height="40" patternUnits="userSpaceOnUse">
        <g transform="scale(0.7)">
          <!-- Glistening ice-crystal icicles along top edge -->
          <path d="M6 0 L10 15 L14 0 M28 0 L31 11 L34 0 M54 0 L59 19 L64 0 M88 0 L91 12 L94 0 M118 0 L122 17 L126 0 M146 0 L149 10 L152 0 M174 0 L178 16 L182 0 M205 0 L208 11 L211 0 M236 0 L241 18 L246 0 M268 0 L271 12 L274 0 M296 0 L300 15 L304 0" fill="url(#wl-icicle)"/>
          <!-- Thick evergreen scalloped pine boughs -->
          <path d="M-8 6 Q80 34 160 6 Q240 34 328 6" fill="none" stroke="#0c4724" stroke-width="17" stroke-linecap="round"/>
          <path d="M-8 5 Q80 32 160 5 Q240 32 328 5" fill="none" stroke="#187840" stroke-width="11" stroke-linecap="round" stroke-dasharray="10 6"/>
          <path d="M-8 4 Q80 30 160 4 Q240 30 328 4" fill="none" stroke="#2fb063" stroke-width="5.5" stroke-linecap="round" stroke-dasharray="4 9"/>
          <!-- Snow frost dusting on the pine needles -->
          <path d="M8 7 Q80 28 152 7 M168 7 Q240 28 312 7" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="6 14" opacity="0.82"/>
          <!-- Shimmering gold tinsel loop -->
          <path d="M0 10 Q80 38 160 10 Q240 38 320 10" fill="none" stroke="#ffd23f" stroke-width="2.3" stroke-dasharray="3 4"/>
          <!-- Hanging ornaments -->
          <g transform="translate(46 21)" class="wl-sway">
            <line x1="0" y1="-6" x2="0" y2="5" stroke="#ffd23f" stroke-width="1.2"/>
            <rect x="-2.4" y="3.5" width="4.8" height="2.6" rx="0.6" fill="#ffd23f"/>
            <circle cx="0" cy="13" r="8.2" fill="#e01634" stroke="#850a1c" stroke-width="0.9"/>
            <path d="M-3.5 10 A5 5 0 0 1 1 8.5" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round" fill="none" opacity="0.72"/>
            <polygon points="0,9.5 1.1,12.2 4,12.4 1.7,14.2 2.4,17 0,15.4 -2.4,17 -1.7,14.2 -4,12.4 -1.1,12.2" fill="#ffe14d"/>
          </g>
          <g transform="translate(114 21)" class="wl-sway wl-sway--alt">
            <line x1="0" y1="-6" x2="0" y2="5" stroke="#ffd23f" stroke-width="1.2"/>
            <rect x="-2.4" y="3.5" width="4.8" height="2.6" rx="0.6" fill="#ffd23f"/>
            <circle cx="0" cy="13" r="8" fill="#12944a" stroke="#084d25" stroke-width="0.9"/>
            <path d="M-3.5 13 H3.5 M0 9.5 V16.5 M-2.4 10.6 L2.4 15.4 M-2.4 15.4 L2.4 10.6" stroke="#ffffff" stroke-width="1.1" stroke-linecap="round" opacity="0.9"/>
          </g>
          <g transform="translate(206 21)" class="wl-sway">
            <line x1="0" y1="-6" x2="0" y2="5" stroke="#ffd23f" stroke-width="1.2"/>
            <path d="M0 19 V9 A4.5 4.5 0 0 1 9 9" fill="none" stroke="url(#wl-cane-orn)" stroke-width="4.4" stroke-linecap="round"/>
          </g>
          <g transform="translate(274 21)" class="wl-sway wl-sway--alt">
            <line x1="0" y1="-6" x2="0" y2="5" stroke="#ffd23f" stroke-width="1.2"/>
            <polygon points="0,4 2.7,10.2 9.4,10.8 4.3,15.2 5.9,21.8 0,18.2 -5.9,21.8 -4.3,15.2 -9.4,10.8 -2.7,10.2" fill="#ffd23f" stroke="#a67205" stroke-width="0.9"/>
          </g>
          <!-- Twinkling multicolor C9 lights -->
          <g transform="translate(22 14) rotate(12)" class="wl-bulb-a">
            <circle cx="0" cy="12" r="12" fill="url(#wl-glow-red)"/><use href="#wl-glass" fill="#ff2640" stroke="#940a1b" stroke-width="0.7"/><use href="#wl-shine"/><use href="#wl-socket"/>
          </g>
          <g transform="translate(68 20) rotate(4)" class="wl-bulb-b">
            <circle cx="0" cy="12" r="12" fill="url(#wl-glow-gold)"/><use href="#wl-glass" fill="#ffd02b" stroke="#9e6d04" stroke-width="0.7"/><use href="#wl-shine"/><use href="#wl-socket"/>
          </g>
          <g transform="translate(92 20) rotate(-3)" class="wl-bulb-a">
            <circle cx="0" cy="12" r="12" fill="url(#wl-glow-blue)"/><use href="#wl-glass" fill="#32b5ff" stroke="#0c5c8f" stroke-width="0.7"/><use href="#wl-shine"/><use href="#wl-socket"/>
          </g>
          <g transform="translate(138 14) rotate(-12)" class="wl-bulb-b">
            <circle cx="0" cy="12" r="12" fill="url(#wl-glow-pink)"/><use href="#wl-glass" fill="#ff47bc" stroke="#991168" stroke-width="0.7"/><use href="#wl-shine"/><use href="#wl-socket"/>
          </g>
          <g transform="translate(182 14) rotate(12)" class="wl-bulb-a">
            <circle cx="0" cy="12" r="12" fill="url(#wl-glow-green)"/><use href="#wl-glass" fill="#23d468" stroke="#0a662e" stroke-width="0.7"/><use href="#wl-shine"/><use href="#wl-socket"/>
          </g>
          <g transform="translate(228 20) rotate(4)" class="wl-bulb-b">
            <circle cx="0" cy="12" r="12" fill="url(#wl-glow-red)"/><use href="#wl-glass" fill="#ff2640" stroke="#940a1b" stroke-width="0.7"/><use href="#wl-shine"/><use href="#wl-socket"/>
          </g>
          <g transform="translate(252 20) rotate(-3)" class="wl-bulb-a">
            <circle cx="0" cy="12" r="12" fill="url(#wl-glow-gold)"/><use href="#wl-glass" fill="#ffd02b" stroke="#9e6d04" stroke-width="0.7"/><use href="#wl-shine"/><use href="#wl-socket"/>
          </g>
          <g transform="translate(298 14) rotate(-12)" class="wl-bulb-b">
            <circle cx="0" cy="12" r="12" fill="url(#wl-glow-blue)"/><use href="#wl-glass" fill="#32b5ff" stroke="#0c5c8f" stroke-width="0.7"/><use href="#wl-shine"/><use href="#wl-socket"/>
          </g>
          <!-- Big red velvet bows at swag peaks -->
          <use href="#wl-bow" transform="translate(0 7)"/>
          <use href="#wl-bow" transform="translate(160 7)"/>
          <use href="#wl-bow" transform="translate(320 7)"/>
        </g>
      </pattern>
    </defs>
    <rect width="100%" height="40" fill="url(#wl-garland-tile)"/>
  `);
  host.append(svg);
  return host;
}

/** Three-depth CSS snowfall overlay shown only under Festive Wonderland. */
export function createWonderlandSnowfall(): HTMLElement {
  const host = el('div', 'theme-snowfall theme-snowfall--wonderland');
  host.setAttribute('aria-hidden', 'true');
  const layer = (depth: 'far' | 'mid' | 'near') => {
    const drift = el('div', `theme-snow-drift theme-snow-drift--${depth}`);
    drift.append(el('div', `theme-snow-layer theme-snow-layer--${depth}`));
    return drift;
  };
  host.append(layer('far'), layer('mid'), layer('near'));
  return host;
}

function createCornerTree(mirrored: boolean): SVGSVGElement {
  const svg = makeSvg('132', '152', `
    <g transform="${mirrored ? 'translate(132 0) scale(-1 1)' : ''}">
      <!-- Wrapped presents at base -->
      <rect x="64" y="120" width="28" height="24" rx="3" fill="#d4132f" stroke="#7a091a" stroke-width="1.5"/>
      <rect x="75" y="120" width="6" height="24" fill="#ffd23f"/>
      <rect x="64" y="129" width="28" height="6" fill="#ffd23f"/>
      <path d="M78 120 Q72 112 76 111 Q79 115 78 120 Q84 112 86 115 Q82 118 78 120" fill="#ffd23f"/>
      <rect x="88" y="127" width="22" height="17" rx="3" fill="#187840" stroke="#0b3b1e" stroke-width="1.5"/>
      <rect x="97" y="127" width="4" height="17" fill="#ff52c2"/>
      <!-- Tree trunk & snow mound -->
      <path d="M4 146 Q46 132 116 146 V154 H4 Z" fill="#f5fbff"/>
      <rect x="34" y="122" width="14" height="22" rx="2" fill="#6b4226"/>
      <!-- Three-tier snow-dusted Christmas tree -->
      <polygon points="41,66 8,125 74,125" fill="#0d5e31" stroke="#073b1e" stroke-width="1.4"/>
      <polygon points="41,40 14,92 68,92" fill="#13783f" stroke="#084a25" stroke-width="1.4"/>
      <polygon points="41,18 20,62 62,62" fill="#1c9450" stroke="#0a592d" stroke-width="1.4"/>
      <path d="M22 57 Q31 64 41 56 Q51 64 60 57" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>
      <path d="M16 88 Q28 96 41 87 Q54 96 66 88" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>
      <!-- Gold tinsel garland -->
      <path d="M26 51 Q41 61 57 48 M18 79 Q41 91 65 77 M12 110 Q41 124 71 107" fill="none" stroke="#ffd23f" stroke-width="2" stroke-dasharray="2 3"/>
      <!-- Twinkling ornaments/lights -->
      <circle cx="34" cy="46" r="3.4" fill="#ff2640" class="wl-bulb-a"/>
      <circle cx="48" cy="52" r="3.4" fill="#32b5ff" class="wl-bulb-b"/>
      <circle cx="29" cy="74" r="3.8" fill="#ffd23f" class="wl-bulb-a"/>
      <circle cx="44" cy="70" r="3.6" fill="#ff47bc" class="wl-bulb-b"/>
      <circle cx="55" cy="81" r="3.6" fill="#2ee87a" class="wl-bulb-a"/>
      <circle cx="22" cy="108" r="4" fill="#ff47bc" class="wl-bulb-b"/>
      <circle cx="39" cy="104" r="4" fill="#ff2640" class="wl-bulb-a"/>
      <circle cx="56" cy="112" r="4" fill="#32b5ff" class="wl-bulb-b"/>
      <!-- Glowing gold star topper -->
      <polygon points="41,3 44.3,11.2 53,11.9 46.3,17.6 48.3,26 41,21.5 33.7,26 35.7,17.6 29,11.9 37.7,11.2" fill="#ffe14d" stroke="#b37c05" stroke-width="1"/>
    </g>
  `, 'xMidYMid meet');
  svg.setAttribute('viewBox', '0 0 132 152');
  return svg;
}

/** Candy-cane viewport border + bottom-corner mini trees (shown on wide screens). */
export function createWonderlandFrame(): HTMLElement {
  const host = el('div', 'theme-frame theme-frame--wonderland');
  host.setAttribute('aria-hidden', 'true');
  const border = el('div', 'theme-frame-border');
  const left = el('div', 'theme-corner theme-corner--left');
  left.append(createCornerTree(false));
  const right = el('div', 'theme-corner theme-corner--right');
  right.append(createCornerTree(true));
  host.append(border, left, right);
  return host;
}

let toastTimer: number | undefined;

/** Show a brief celebratory banner when unlocking the Festive Wonderland Easter egg. */
export function showWonderlandToast() {
  if (typeof document === 'undefined' || !document.body) return;
  document.body.querySelector('.theme-toast--wonderland')?.remove();
  if (toastTimer !== undefined) window.clearTimeout(toastTimer);
  const toast = el('div', 'theme-toast--wonderland', '🎄✨ Festive Wonderland! ✨🎄');
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');
  document.body.append(toast);
  toastTimer = window.setTimeout(() => {
    toast.remove();
    toastTimer = undefined;
  }, 2700);
}

/** Mount decorative theme garlands once on document.body; CSS toggles visibility by html[data-theme]. */
export function ensureThemeGarland() {
  if (typeof document === 'undefined' || !document.body) return;
  if (!document.body.querySelector(`[${GARLAND_ATTR}="fireside"]`)) {
    const fireside = createFiresideGarland();
    fireside.setAttribute(GARLAND_ATTR, 'fireside');
    document.body.prepend(fireside);
  }
  if (!document.body.querySelector(`[${GARLAND_ATTR}="wonderland"]`)) {
    const wonderland = createWonderlandGarland();
    wonderland.setAttribute(GARLAND_ATTR, 'wonderland');
    const snow = createWonderlandSnowfall();
    snow.setAttribute(GARLAND_ATTR, 'wonderland-snow');
    const frame = createWonderlandFrame();
    frame.setAttribute(GARLAND_ATTR, 'wonderland-frame');
    document.body.prepend(snow, frame, wonderland);
  }
}
