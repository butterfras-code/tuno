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
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    <g fill="none" stroke="#43251f" stroke-width="2.6">
      <ellipse cx="0" cy="13" rx="3.2" ry="6"/>
      <circle cx="0" cy="29" r="12.5" fill="#fff1cf"/>
      <ellipse cx="0" cy="29" rx="4.6" ry="6.4" stroke="${DEEP}" stroke-width="3"/>
    </g>
    <g transform="rotate(${angle}) scale(.94 .77)">
    ${wing}<g transform="scale(-1 1)">${wing}</g>
    <path d="M-9 -12Q0 -14 9 -12Q12 0 9 12Q0 14 -9 12Q-12 0 -9 -12Z" fill="${BLUE}" stroke="#40251f" stroke-width="2.6"/>
    <path d="M-9 -6H9V0H-9Z M-3 -11H2V12H-3Z" fill="#ea7138"/>
    <path d="M-8 7Q0 9 8 7V11Q0 13 -8 11Z" fill="${DEEP}" opacity=".7"/>
    </g>
  </g>`;
}
const looks = {
  Storybook: {
    part: 'Chest', before: '<g id="Storybook-Tail-curl"', ink: '#43251f', line: 2.4,
    band: 'M133 209C153 237 211 229 244 166C250 170 253 174 254 180C221 241 155 251 132 225C130 220 130 214 133 209Z',
    shade: 'M131 220C155 247 218 237 252 176L254 180C221 241 155 251 132 225Z',
    light: 'M141 221C162 236 205 230 236 189',
    asleep: 'M191 189C242 202 247 274 168 294L166 287C238 276 233 208 189 196Z',
  },
  Classic: {
    part: 'Throat', before: '<g id="Classic-Head"', ink: '#462217', line: 6,
    band: 'M127 272C151 302 232 301 290 232C297 236 302 242 304 248C243 316 152 317 130 289C127 284 126 278 127 272Z',
    shade: 'M128 283C152 311 240 311 302 243L304 248C243 316 152 317 130 289Z',
    light: 'M140 286C164 302 222 299 270 260',
    asleep: 'M217 179C271 193 281 286 211 315L207 305C266 281 259 201 213 189Z',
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
    `<g id="${style}-Bow">` + (style === 'Storybook' ? bow(171, 242, 1.02) : bow(184, 311, 1.2)) + '</g>' +
    '</g>';
  if (!svg.includes(before)) throw new Error('Nowhere to put his collar: ' + style);
  return svg.replace(before, art + before);
}

/** What shows of it behind his head when he is curled up. The bow is under his chin. */
export function asleep(flat) {
  const { asleep: d, ink, line } = looks[flat ? 'Classic' : 'Storybook'];
  return `<path id="Collar" d="${d}" fill="${BLUE}" stroke="${ink}" stroke-width="${line}" stroke-linejoin="round"/>`;
}
