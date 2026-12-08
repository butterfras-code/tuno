const SVG_NS = 'http://www.w3.org/2000/svg';

function svgGroup(className: string, markup: string): SVGGElement {
  const group = document.createElementNS(SVG_NS, 'g');
  group.setAttribute('class', className);
  group.innerHTML = markup;
  return group;
}

/**
 * Attach theme-scoped holiday SVG costume layers to articulated Uno.
 * Layers are hidden by default in CSS and revealed solely by html[data-theme='...'],
 * so switching themes never interrupts head nod, tail wag, or bone catch animations.
 */
export function attachUnoCostumes(parts: {
  frontHead: SVGGElement;
  leftHead: Element;
  sitBody: SVGGElement;
  restRoot: Element;
}) {
  // Fireside front head: Reindeer antlers + holly headband (300×300 sitting coordinate space).
  parts.frontHead.append(holidayAntlers());
  // Wonderland front head: Santa hat + golden-tinsel fairy-light antlers + glowing Rudolph nose.
  parts.frontHead.append(wonderlandHeadCrown(), wonderlandFrontNose());

  // Fireside left-looking head: Reindeer antlers + holly headband aligned to 160×146 left head pose.
  parts.leftHead.append(svgGroup('uno-costume uno-costume--fireside', `
    <path d="M68 14 C60 0 53 -10 45 -22 M57 -3 C50 -5 43 -4 38 -8 M61 -9 C64 -15 67 -19 69 -24" stroke="#7c4e2d" stroke-width="7.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M110 15 C119 1 126 -9 135 -21 M122 -2 C129 -4 136 -3 141 -7 M117 -8 C115 -14 112 -18 110 -23" stroke="#7c4e2d" stroke-width="7.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M49 23 C73 8 106 8 129 24" stroke="#8c2f39" stroke-width="8.2" stroke-linecap="round" fill="none"/>
    <path d="M89 13 C80 5 72 8 70 15 C76 18 83 17 89 13 Z" fill="#245e4b"/>
    <path d="M89 13 C98 5 106 8 108 15 C102 18 95 17 89 13 Z" fill="#245e4b"/>
    <circle cx="89" cy="13" r="4.2" fill="#d42b38"/>
    <circle cx="84" cy="15.8" r="3.2" fill="#a62632"/>
    <circle cx="94" cy="15.8" r="3.2" fill="#a62632"/>
  `));
  parts.leftHead.append(wonderlandLeftHead());

  // Fireside sitting body: Pine-and-gold knitted scarf + gold jingle bell over Uno's collar.
  parts.sitBody.append(holidayScarf(), wonderlandSweater());

  // Fireside & Wonderland resting pose (218×218).
  attachRestCostume(parts.restRoot);
}

export function attachRestCostume(restRoot: Element) {
  restRoot.append(svgGroup('uno-costume uno-costume--fireside', `
    <path d="M124 89 C119 77 114 69 109 61 M116 74 C111 73 106 74 102 70 M120 70 C122 65 125 62 126 58" stroke="#7c4e2d" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M145 87 C150 75 155 68 161 60 M153 73 C158 72 163 72 167 69 M149 69 C148 64 146 61 145 57" stroke="#7c4e2d" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M111 94 C126 83 144 82 159 93" stroke="#8c2f39" stroke-width="6" stroke-linecap="round" fill="none"/>
    <path d="M135 86 C129 80 123 82 122 87 C126 89 131 89 135 86 Z" fill="#245e4b"/>
    <path d="M135 86 C141 80 147 82 148 87 C144 89 139 89 135 86 Z" fill="#245e4b"/>
    <circle cx="135" cy="86" r="3" fill="#d42b38"/>
    <circle cx="131.5" cy="88" r="2.3" fill="#a62632"/>
    <circle cx="138.5" cy="88" r="2.3" fill="#a62632"/>
  `));
  restRoot.append(svgGroup('uno-costume uno-costume--wonderland', `
    <path d="M124 89 C119 77 114 69 109 61 M116 74 C111 73 106 74 102 70 M120 70 C122 65 125 62 126 58" stroke="#c99522" stroke-width="5.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M145 87 C150 75 155 68 161 60 M153 73 C158 72 163 72 167 69 M149 69 C148 64 146 61 145 57" stroke="#c99522" stroke-width="5.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <circle cx="109" cy="61" r="2.7" fill="#ff2640" class="wl-bulb-a"/>
    <circle cx="102" cy="70" r="2.5" fill="#32b5ff" class="wl-bulb-b"/>
    <circle cx="126" cy="58" r="2.5" fill="#ffd23f" class="wl-bulb-a"/>
    <circle cx="161" cy="60" r="2.7" fill="#2ee87a" class="wl-bulb-b"/>
    <circle cx="167" cy="69" r="2.5" fill="#ff47bc" class="wl-bulb-a"/>
    <circle cx="145" cy="57" r="2.5" fill="#ffd23f" class="wl-bulb-b"/>
    <path d="M113 92 C116 70 130 61 146 66 C154 68 158 75 161 81 C154 81 150 85 152 91 Z" fill="#d4132f" stroke="#7d0919" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M109 94 C124 83 144 82 158 92" stroke="#ffffff" stroke-width="7.5" stroke-linecap="round" fill="none"/>
    <circle cx="162" cy="82" r="4.8" fill="#ffffff" stroke="#dde7ee" stroke-width="1"/>
    <path d="M112 122 C118 135 128 146 141 154" stroke="#0d7a3e" stroke-width="8" stroke-linecap="round" fill="none"/>
    <path d="M113 123 C119 135 128 145 140 153" stroke="#d4132f" stroke-width="3.2" stroke-dasharray="6 5" stroke-linecap="round" fill="none"/>
    <circle cx="131" cy="147" r="5" fill="#ffd23f" stroke="#8b6518" stroke-width="1.2"/>
    <circle cx="193" cy="130" r="9" fill="#ff2640" opacity="0.35" class="wl-nose-glow"/>
    <circle cx="193" cy="130" r="5.5" fill="#e61630" stroke="#7a091a" stroke-width="1"/>
    <circle cx="191.5" cy="128.2" r="1.6" fill="#ffffff" opacity="0.85"/>
  `));
}

function holidayAntlers() {
  return svgGroup('uno-costume uno-costume--fireside', `
    <path d="M122 46 C113 30 105 18 96 4 M109 25 C101 23 93 24 87 19 M114 19 C117 12 121 7 123 1" stroke="#7c4e2d" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M176 46 C185 30 193 18 202 4 M189 25 C197 23 205 24 211 19 M184 19 C181 12 177 7 175 1" stroke="#7c4e2d" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M102 54 C128 40 170 40 196 54" stroke="#8c2f39" stroke-width="9" stroke-linecap="round" fill="none"/>
    <path d="M149 45 C139 36 130 39 128 47 C135 50 143 49 149 45 Z" fill="#245e4b"/>
    <path d="M149 45 C159 36 168 39 170 47 C163 50 155 49 149 45 Z" fill="#245e4b"/>
    <circle cx="149" cy="45" r="4.5" fill="#d42b38"/>
    <circle cx="143.5" cy="48" r="3.5" fill="#a62632"/>
    <circle cx="154.5" cy="48" r="3.5" fill="#a62632"/>
  `);
}

function holidayScarf() {
  return svgGroup('uno-costume uno-costume--fireside', `
    <path d="M167 160 L189 154 L196 204 L173 209 Z" fill="#245e4b"/>
    <path d="M170 174 H192 M172 190 H194" stroke="#c99a3b" stroke-width="4.5"/>
    <path d="M175 209 V216 M183 208 V215 M191 205 V213" stroke="#f5e3b9" stroke-width="3" stroke-linecap="round"/>
    <path d="M100 144 C132 163 163 163 193 144 L197 161 C164 179 131 179 96 160 Z" fill="#245e4b"/>
    <path d="M107 154 C135 169 162 169 189 153" stroke="#8c2f39" stroke-width="5.5" stroke-dasharray="11 9" fill="none"/>
    <circle cx="147.2" cy="173" r="9.5" fill="#d9aa43" stroke="#8b6518" stroke-width="1.8"/>
    <path d="M141 174 Q147.2 178 153.4 174" stroke="#6f4d0e" stroke-width="2" stroke-linecap="round" fill="none"/>
    <circle cx="147.2" cy="175.5" r="2" fill="#6f4d0e"/>
  `);
}

function wonderlandHeadCrown() {
  return svgGroup('uno-costume uno-costume--wonderland', `
    <!-- Golden-tinsel reindeer antlers wrapped in fairy lights -->
    <path d="M122 46 C112 29 102 15 92 1 M108 24 C99 22 90 23 84 18 M113 18 C117 10 121 5 124 -1" stroke="#c99522" stroke-width="8.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M176 46 C186 29 196 15 206 1 M190 24 C199 22 208 23 214 18 M185 18 C181 10 177 5 174 -1" stroke="#c99522" stroke-width="8.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M92 2 Q111 21 122 42 M176 42 Q187 21 206 2" stroke="#187840" stroke-width="2.2" fill="none"/>
    <!-- Plush crimson Santa hat with fluffy white trim & dangling pom-pom -->
    <path d="M107 49 C112 18 134 3 158 7 C179 11 190 25 198 37 C189 35 182 39 180 49 Z" fill="#d4132f" stroke="#7d0919" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M101 51 C128 38 168 38 195 51" stroke="#ffffff" stroke-width="12.5" stroke-linecap="round" fill="none"/>
    <path d="M106 51 C130 40 166 40 190 51" stroke="#eef5f8" stroke-width="2" stroke-dasharray="1 7" stroke-linecap="round" fill="none"/>
    <circle cx="199" cy="39" r="8.5" fill="#ffffff" stroke="#d5e2ea" stroke-width="1.5"/>
    <!-- Holly sprig & berries -->
    <path d="M148 42 C138 33 129 36 127 44 C134 47 142 46 148 42 Z" fill="#0d7a3e"/>
    <path d="M148 42 C158 33 167 36 169 44 C162 47 154 46 148 42 Z" fill="#0d7a3e"/>
    <circle cx="148" cy="42" r="4.5" fill="#ff2640"/>
    <circle cx="142.5" cy="45" r="3.4" fill="#c8102e"/>
    <circle cx="153.5" cy="45" r="3.4" fill="#c8102e"/>
    <!-- Twinkling fairy lights along the antlers -->
    <circle cx="92" cy="1" r="4.6" fill="#ff2640" class="wl-bulb-a"/>
    <circle cx="84" cy="18" r="4.2" fill="#32b5ff" class="wl-bulb-b"/>
    <circle cx="124" cy="-1" r="4.2" fill="#ffd23f" class="wl-bulb-a"/>
    <circle cx="105" cy="24" r="4" fill="#2ee87a" class="wl-bulb-b"/>
    <circle cx="206" cy="1" r="4.6" fill="#2ee87a" class="wl-bulb-b"/>
    <circle cx="214" cy="18" r="4.2" fill="#ff47bc" class="wl-bulb-a"/>
    <circle cx="174" cy="-1" r="4.2" fill="#32b5ff" class="wl-bulb-b"/>
    <circle cx="193" cy="24" r="4" fill="#ffd23f" class="wl-bulb-a"/>
  `);
}

function wonderlandFrontNose() {
  return svgGroup('uno-costume uno-costume--wonderland', `
    <circle cx="150" cy="123" r="18" fill="#ff2640" opacity="0.36" class="wl-nose-glow"/>
    <ellipse cx="150" cy="123" rx="14.5" ry="10.2" fill="#e61630" stroke="#7d0919" stroke-width="1.6"/>
    <ellipse cx="145" cy="119.5" rx="4.5" ry="2.2" fill="#ffffff" opacity="0.82"/>
  `);
}

function wonderlandLeftHead() {
  return svgGroup('uno-costume uno-costume--wonderland', `
    <path d="M68 14 C60 0 53 -10 45 -22 M57 -3 C50 -5 43 -4 38 -8 M61 -9 C64 -15 67 -19 69 -24" stroke="#c99522" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M110 15 C119 1 126 -9 135 -21 M122 -2 C129 -4 136 -3 141 -7 M117 -8 C115 -14 112 -18 110 -23" stroke="#c99522" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M54 18 C61 -12 81 -24 104 -18 C121 -13 128 -2 134 9 C125 8 119 12 118 20 Z" fill="#d4132f" stroke="#7d0919" stroke-width="2" stroke-linejoin="round"/>
    <path d="M49 21 C73 6 106 6 129 22" stroke="#ffffff" stroke-width="11" stroke-linecap="round" fill="none"/>
    <circle cx="135" cy="10" r="7.5" fill="#ffffff" stroke="#d5e2ea" stroke-width="1.4"/>
    <path d="M89 11 C80 3 72 6 70 13 C76 16 83 15 89 11 Z" fill="#0d7a3e"/>
    <path d="M89 11 C98 3 106 6 108 13 C102 16 95 15 89 11 Z" fill="#0d7a3e"/>
    <circle cx="89" cy="11" r="4" fill="#ff2640"/>
    <circle cx="45" cy="-22" r="4" fill="#ff2640" class="wl-bulb-a"/>
    <circle cx="38" cy="-8" r="3.6" fill="#32b5ff" class="wl-bulb-b"/>
    <circle cx="69" cy="-24" r="3.6" fill="#ffd23f" class="wl-bulb-a"/>
    <circle cx="135" cy="-21" r="4" fill="#2ee87a" class="wl-bulb-b"/>
    <circle cx="141" cy="-7" r="3.6" fill="#ff47bc" class="wl-bulb-a"/>
    <circle cx="110" cy="-23" r="3.6" fill="#ffd23f" class="wl-bulb-b"/>
    <circle cx="42" cy="97" r="17" fill="#ff2640" opacity="0.36" class="wl-nose-glow"/>
    <ellipse cx="42" cy="97" rx="14" ry="9.8" fill="#e61630" stroke="#7d0919" stroke-width="1.5"/>
    <ellipse cx="38" cy="93.5" rx="4.2" ry="2" fill="#ffffff" opacity="0.82"/>
  `);
}

function wonderlandSweater() {
  return svgGroup('uno-costume uno-costume--wonderland', `
    <!-- Ugly Fair Isle Christmas sweater over chest & collar -->
    <path d="M104 146 C133 163 163 163 191 146 L202 195 C172 214 125 214 96 196 Z" fill="#c8102e" stroke="#7d0919" stroke-width="1.8" stroke-linejoin="round"/>
    <!-- Emerald raglan sleeves & hem -->
    <path d="M104 146 L117 153 L109 199 L96 196 Z" fill="#0d7a3e"/>
    <path d="M191 146 L178 153 L187 199 L202 195 Z" fill="#0d7a3e"/>
    <path d="M98 191 C128 206 168 206 199 190 L202 197 C169 214 126 214 96 197 Z" fill="#0d7a3e"/>
    <!-- Fair Isle white zigzag & gold polka knit -->
    <path d="M111 171 L121 163 L131 171 L141 163 L151 171 L161 163 L171 171 L181 163 L187 169" fill="none" stroke="#fffef7" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="121" cy="183" r="2.2" fill="#ffd23f"/>
    <circle cx="176" cy="183" r="2.2" fill="#ffd23f"/>
    <!-- Candy-cane collar cuff -->
    <path d="M101 144 C132 163 163 163 193 144 L196 158 C164 176 131 176 98 158 Z" fill="#ffffff" stroke="#c8102e" stroke-width="1.6"/>
    <path d="M104 151 C133 168 162 168 191 150" stroke="#c8102e" stroke-width="6.5" stroke-dasharray="9 8" stroke-linecap="round" fill="none"/>
    <!-- Central golden Christmas star emblem -->
    <polygon points="148,176 151.6,184.8 161,185.6 153.8,191.8 156,201 148,196 140,201 142.2,191.8 135,185.6 144.4,184.8" fill="#ffd23f" stroke="#8b6518" stroke-width="1.3"/>
    <!-- Red bow + shiny golden jingle bell -->
    <path d="M147.2 167 C136 158 128 161 130 169 C134 173 142 171 147.2 167 Z" fill="#ff2640" stroke="#7d0919" stroke-width="1.2"/>
    <path d="M147.2 167 C158 158 166 161 164 169 C160 173 152 171 147.2 167 Z" fill="#ff2640" stroke="#7d0919" stroke-width="1.2"/>
    <circle cx="147.2" cy="171" r="8.5" fill="#ffd23f" stroke="#8b6518" stroke-width="1.7"/>
    <path d="M142 172 Q147.2 175.5 152.4 172" stroke="#6f4d0e" stroke-width="1.8" stroke-linecap="round" fill="none"/>
    <circle cx="147.2" cy="173.8" r="1.8" fill="#6f4d0e"/>
  `);
}

export function attachBegCostume(sprite: SVGSVGElement) {
  const antlers = holidayAntlers();
  antlers.setAttribute('transform', 'translate(24 2) scale(.85)');
  const headCrown = wonderlandHeadCrown();
  headCrown.setAttribute('transform', 'translate(24 2) scale(.85)');
  const begNose = svgGroup('uno-costume uno-costume--wonderland', `
    <circle cx="96" cy="102" r="14" fill="#ff2640" opacity="0.36" class="wl-nose-glow"/>
    <ellipse cx="96" cy="102" rx="11.5" ry="7.8" fill="#e61630" stroke="#7d0919" stroke-width="1.4"/>
    <ellipse cx="92.5" cy="99.5" rx="3.4" ry="1.6" fill="#ffffff" opacity="0.82"/>
  `);
  sprite.querySelector('.pack-head-art')!.append(antlers, headCrown, begNose);
  const scarf = holidayScarf();
  scarf.setAttribute('transform', 'translate(48 24) scale(.69 .78)');
  const sweater = wonderlandSweater();
  sweater.setAttribute('transform', 'translate(48 24) scale(.69 .78)');
  sprite.querySelector('.pack-raised-paws')!.before(scarf, sweater);
}
