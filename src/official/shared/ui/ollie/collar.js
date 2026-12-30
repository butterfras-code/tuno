// Original vector cloth, shared by the seated rig, Classic and the tiger.
// Draw the checks in each folded wing so they taper into the knot.
export const BLUE = '#83c9e3', DEEP = '#304a63', LIGHT = '#e2f6f6';
export function bow(x, y, scale, angle = -6) {
  const wing = `
    <path d="M5 -10Q36 -29 46 -24Q54 -4 46 23Q39 29 5 10Z" fill="${BLUE}" stroke="#40251f" stroke-width="3"/>
    <path d="M22 -17L37 -23Q43 0 37 24L22 17Q26 0 22 -17" fill="${DEEP}"/>
    <path d="M8 0L49 -4L48 12L9 7Z" fill="#1e3953" opacity=".63"/>
    <path d="M8 -7L47 -15L49 -6L8 -1Z" fill="#ee743a"/>
    <path d="M23 -10L39 -13L40 -5L24 -3Z" fill="#aa4429"/>
    <path d="M16 -13Q20 0 16 14M42 -22Q48 -2 42 21M10 -9L46 -17" fill="none" stroke="${LIGHT}" stroke-width="1.6" opacity=".86"/>
    <path d="M7 8Q16 4 35 5Q19 7 11 12Z" fill="#172e42" opacity=".8"/>`;
  return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})">
    ${wing}<g transform="scale(-1 1)">${wing}</g>
    <path d="M-9 -12Q0 -14 9 -12Q12 0 9 12Q0 14 -9 12Q-12 0 -9 -12Z" fill="${BLUE}" stroke="#40251f" stroke-width="2.6"/>
    <path d="M-9 -6H9V0H-9Z M-3 -11H2V12H-3Z" fill="#ea7138"/>
    <path d="M-8 7Q0 9 8 7V11Q0 13 -8 11Z" fill="${DEEP}" opacity=".7"/>
  </g>`;
}
const looks = {
  Storybook: {
    part: 'Chest', before: '<g id="Storybook-Tail-curl"', ink: '#43251f', line: 2.4,
    band: 'M133 206C152 235 210 227 242 163C250 167 256 175 257 185C224 246 155 259 132 231C128 224 129 213 133 206Z',
    shade: 'M130 221C156 249 220 236 254 176C256 179 257 182 257 185C224 246 155 259 132 231C130 228 130 224 130 221Z',
    light: 'M141 219C162 234 205 228 236 187',
    asleep: 'M192 186C246 200 252 274 168 297L166 285C236 276 230 210 188 198Z',
  },
  Classic: {
    part: 'Throat', before: '<g id="Classic-Head"', ink: '#462217', line: 6,
    band: 'M126 268C150 298 230 298 286 228C297 233 306 243 309 254C246 322 152 324 131 294C126 286 124 276 126 268Z',
    shade: 'M127 284C152 312 238 310 305 245C307 248 308 251 309 254C246 322 152 324 131 294C129 291 128 288 127 284Z',
    light: 'M140 284C164 300 222 297 270 258',
    asleep: 'M218 176C274 190 286 288 212 318L206 302C262 280 256 204 212 192Z',
  },
};
export function dress(svg, style) {
  const { part, before, ink, line, band, shade, light } = looks[style];
  const p = (name, d, rest) => `<path id="${style}-${part}-Collar-${name}" d="${d}" ${rest}/>`;
  const none = (color, width) => `fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round"`;
  const art =
    `<g id="${style}-Collar">` +
    p('band', band, `fill="${BLUE}" stroke="${ink}" stroke-width="${line}" stroke-linejoin="round"`) +
    p('shade', shade, `fill="${DEEP}"`) +
    p('light', light, none(LIGHT, line * 0.7)) +
    p('edge', band, `fill="none" stroke="${ink}" stroke-width="${line}" stroke-linejoin="round"`) +
    `<g id="${style}-Bow">` + (style === 'Storybook' ? bow(171, 250, 1.08) : bow(184, 318, 1.3)) + '</g>' +
    '</g>';
  if (!svg.includes(before)) throw new Error('Nowhere to put his collar: ' + style);
  return svg.replace(before, art + before);
}

/** What shows of it behind his head when he is curled up. The bow is under his chin. */
export function asleep(flat) {
  const { asleep: d, ink, line } = looks[flat ? 'Classic' : 'Storybook'];
  return `<path id="Collar" d="${d}" fill="${BLUE}" stroke="${ink}" stroke-width="${line}" stroke-linejoin="round"/>`;
}
