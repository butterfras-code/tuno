import { breast } from './sternum.js';
import { contacts } from './bed.js';
import { throat as section } from './neck.js';
import { smooth } from './motion.js';
import { tr, rot, sc, g, p, limb } from './anatomy.js';
import { tag, shadows, defs, tail, rear, thigh } from './coat.js';
import { head } from './head.js';
import { faceColors } from './planes.js';

const tone = 'url(#body-tone)';
export function practice(m, prefix, bed) {
  const F = m.front,
    r = m.prone,
    q = m.chin;
  const x = m.dx - 91 * r,
    y = m.dy + 91 * r;
  const hx = x - 3 * q + 14 * m.yaw,
    hy = y + 39 * r + 95 * q;
  const a = -9 + 8 * F + m.angle - 38 * q;
  const headT = tr(hx, hy) + rot(a, 729, 634);
  // Spine runs through the rib cage into a grounded pelvis. A common
  // user-space coat gradient continues uninterrupted into the near arm.
  const near = limb(m, true, false, [750 + x + 3 * m.shoulder, 713 + y + 5.4 * m.shoulder]),
    far = limb(m, false, false, [682 + x + 15 * r, 711 + y - 4.5 * m.shoulder]);
  const dx = x + 12 * r,
    dy = y + 22 * r;
  const ring = section(m, false, x, y, g('expectant-tag', tag, tr(4, 22)));
  const { L, R, point } = ring;
  const ribs = breast(m, ring, near, far, false);
  // Let the nape flow back into the shoulder from the new strap tangent.
  const bow = ring.fold;
  const spine =
    'M' +
    [684 + hx, 576 + hy] +
    'Q' +
    [point(-48, -24), L] +
    ribs.path +
    'C' +
    [
      [ribs.keel[0] + 27, ribs.keel[1] + 18 - 6 * r],
      [735, 917 - 14 * m.load],
      [805, 901],
    ] +
    'Q847 887 845 840C' +
    [840, 773 + 15 * r, 816 + dx * 0.46, 732 + y * 0.33, 799 + dx + 28 * r, 683 + dy - 28 * r + 17 * q] +
    'C' +
    [
      [793 + dx + 9 * r, 656 + dy - 11 * r + 7 * q - 11 * bow],
      point(49 - 6 * bow, 27 + 9 * q - 11 * bow),
      R,
    ] +
    'Q' +
    [point(49, -24), [765 + hx - 64 * q, 565 + hy - 14 * q]];
  const side = g(
    'torso',
    p(spine, tone, 4) +
      '<clipPath id="ribcage"><path d="' +
      spine +
      '"/></clipPath>' +
      g(
        'rib-shading',
        p(
          'M' +
            [716 + dx, 761 + dy] +
            'Q' +
            [771 + dx, 768 + dy, 793 + dx, 724 + dy] +
            'C' +
            [773 + dx, 782 + dy, 791, 816, 802, 867] +
            'Q' +
            [735 + dx, 814 + dy, 716 + dx, 761 + dy],
          '#2b2228',
        ) +
          p(
            'M' +
              [797 + dx, 691 + dy + 13 * r] +
              'Q' +
              [828 + dx * 0.26, 760 + y * 0.46, 835, 817] +
              'Q' +
              [818 + dx * 0.24, 777 + y * 0.43, 797 + dx, 691 + dy + 13 * r],
            '#5a4c50',
          ),
        '',
        'clip-path="url(#ribcage)"',
      ),
  );
  const { chest } = ribs;
  const { neck: throat, collar } = ring;
  // Shift the upper thigh with the weight transfer, keeping the hock fixed.
  const loadThigh = thigh.replace(
    / d="([^"]+)"/g,
    (_, d) =>
      ' d="' +
      d.replace(/(\d+) (\d+)/g, (_, a, b) => {
        const w = 1 - smooth((+b - 785) / 93);
        return [
          +a + (m.body * 3 - m.load * 6 - m.lean * 2.8) * w,
          +b + (m.absorb * 3 - m.up * 6 + m.lean * 4) * w,
        ].join(' ');
      }) +
      '"',
  );
  const body =
    (m.wake ? contacts(m, false, near, far) : '') +
    g('hindquarters', rear) +
    far.svg +
    side +
    loadThigh +
    g('coat-details', throat + chest, '', 'clip-path="url(#ribcage)"') +
    // Keep one draw order throughout the floor sequence. The raised
    // shoulder covers the pendant as weight comes onto the forelegs.
    collar +
    near.svg;
  const face = g('head-motion', head(m), headT);
  const area = m.area;
  const stage = m.wake ? g('stage', bed(false), tr(428, 467) + sc(1.18, 1.06)) : '';
  const colors =
    faceColors +
    '<linearGradient id="body-tone" gradientUnits="userSpaceOnUse" x1="710" x2="763" y1="' +
    (602 + y) +
    '" y2="932"><stop stop-color="#50434a"/><stop offset=".55" stop-color="#342b30"/><stop offset="1" stop-color="#241d23"/></linearGradient>';
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' +
    area +
    '" role="img" aria-label="Uno · Storybook Practice">' +
    defs +
    '<defs>' +
    colors +
    '</defs><g stroke-linecap="round" stroke-linejoin="round">' +
    stage +
    g('ground', shadows) +
    g('dog', g('tail', tail, tr(-21, 0) + rot(-34 * m.wag, 829, 870)) + body + face) +
    '</g></svg>'
  )
    .replaceAll('id="', 'id="' + prefix + '-')
    .replaceAll('url(#', 'url(#' + prefix + '-');
}
