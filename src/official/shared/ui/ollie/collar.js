// Ollie's collar: teal, with a cream tag and an O on it. It is added to the drawings when they load, because the SVG files are
// regenerated from Studio. Every piece is a path named for his chest or throat, so the rig bends it with his neck.
export const TEAL = '#23918b', DEEP = '#14605f', LIGHT = '#7fd0c2', CREAM = '#fff1cf';
/** An oval as curves, which the rig can bend. */
const oval = (x, y, r, t = r) => {
  const k = r * 0.5523, l = t * 0.5523, p = (...n) => n.map((v) => Math.round(v * 100) / 100).join(' ');
  return `M${p(x, y - t)}C${p(x + k, y - t, x + r, y - l, x + r, y)}C${p(x + r, y + l, x + k, y + t, x, y + t)}C${p(x - k, y + t, x - r, y + l, x - r, y)}C${p(x - r, y - l, x - k, y - t, x, y - t)}Z`;
};
const looks = {
  Storybook: {
    part: 'Chest', before: '<g id="Storybook-Tail-curl"', ink: '#43251f', line: 2.4,
    band: 'M133 206C152 235 210 227 242 163C250 167 256 175 257 185C224 246 155 259 132 231C128 224 129 213 133 206Z',
    shade: 'M130 221C156 249 220 236 254 176C256 179 257 182 257 185C224 246 155 259 132 231C130 228 130 224 130 221Z',
    light: 'M141 219C162 234 205 228 236 187',
    tag: [168, 268, 18], ring: [167, 249, 5], o: [6.6, 9.4], stroke: 4.2,
    asleep: 'M192 186C246 200 252 274 168 297L166 285C236 276 230 210 188 198Z',
  },
  Classic: {
    part: 'Throat', before: '<g id="Classic-Head"', ink: '#462217', line: 6,
    band: 'M126 268C150 298 230 298 286 228C297 233 306 243 309 254C246 322 152 324 131 294C126 286 124 276 126 268Z',
    shade: 'M127 284C152 312 238 310 305 245C307 248 308 251 309 254C246 322 152 324 131 294C129 291 128 288 127 284Z',
    light: 'M140 284C164 300 222 297 270 258',
    tag: [180, 334, 23], ring: [180, 312, 5], o: [8, 11.4], stroke: 5.8,
    asleep: 'M218 176C274 190 286 288 212 318L206 302C262 280 256 204 212 192Z',
  },
};
export function dress(svg, style) {
  const { part, before, ink, line, band, shade, light, tag, ring, o, stroke } = looks[style];
  const p = (name, d, rest) => `<path id="${style}-${part}-Collar-${name}" d="${d}" ${rest}/>`;
  const none = (color, width) => `fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round"`;
  const art =
    `<g id="${style}-Collar">` +
    p('band', band, `fill="${TEAL}" stroke="${ink}" stroke-width="${line}" stroke-linejoin="round"`) +
    p('shade', shade, `fill="${DEEP}"`) +
    p('light', light, none(LIGHT, line * 0.7)) +
    p('edge', band, `fill="none" stroke="${ink}" stroke-width="${line}" stroke-linejoin="round"`) +
    p('ring', oval(...ring), none(ink, line * 1.1)) +
    p('tag', oval(...tag), `fill="${CREAM}" stroke="${ink}" stroke-width="${line}"`) +
    p('letter', oval(tag[0], tag[1], ...o), none(DEEP, stroke)) +
    '</g>';
  if (!svg.includes(before)) throw new Error('Nowhere to put his collar: ' + style);
  return svg.replace(before, art + before);
}

/** What shows of it behind his head when he is curled up. The tag is under his chin. */
export function asleep(flat) {
  const { asleep: d, ink, line } = looks[flat ? 'Classic' : 'Storybook'];
  return `<path id="Collar" d="${d}" fill="${TEAL}" stroke="${ink}" stroke-width="${line}" stroke-linejoin="round"/>`;
}
