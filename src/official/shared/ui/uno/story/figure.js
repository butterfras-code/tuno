// Storybook Uno, drawn from complete, separate parts (study r21, approved by the owner).
// uno(pose) returns an SVG string. Every pose has the same elements in the same order,
// so the actor only has to patch the attributes that changed.
import { whip, bendy, taper, fallen, TAIL } from './tail.js';
export const S = '#140f11';
export const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : +(x * x * (3 - 2 * x)).toFixed(2));
const nums = /-?\d*\.?\d+/g;
const parsedPaths = new Map();
function parsePath(d) {
  let cached = parsedPaths.get(d);
  if (cached) return cached;
  const parts = [];
  const raw = [];
  let last = 0;
  nums.lastIndex = 0;
  let m;
  while ((m = nums.exec(d))) {
    parts.push(d.slice(last, m.index));
    raw.push(+m[0]);
    last = m.index + m[0].length;
  }
  parts.push(d.slice(last));
  cached = { parts, vals: Float64Array.from(raw) };
  if (parsedPaths.size < 512) parsedPaths.set(d, cached);
  return cached;
}
const mixCache = new Map();
export const mix = (a, b, t) => {
  const key = t === 0 ? a : t === 1 ? a + '\0' + b : a + '\0' + b + '\0' + t;
  const hit = mixCache.get(key);
  if (hit !== undefined) return hit;
  let out;
  if (t === 0) {
    const { parts, vals } = parsePath(a);
    out = parts[0];
    for (let i = 0; i < vals.length; i++) out += ' ' + +vals[i].toFixed(1) + parts[i + 1];
  } else if (t === 1) {
    const { parts, vals } = parsePath(a);
    const bv = parsePath(b).vals;
    out = parts[0];
    for (let i = 0; i < vals.length; i++) out += ' ' + +bv[i].toFixed(1) + parts[i + 1];
  } else {
    const { parts, vals: av } = parsePath(a);
    const bv = parsePath(b).vals;
    out = parts[0];
    for (let i = 0; i < av.length; i++) {
      const v = av[i];
      out += ' ' + +(v + (bv[i] - v) * t).toFixed(1) + parts[i + 1];
    }
  }
  if (mixCache.size >= 1024) mixCache.clear();
  mixCache.set(key, out);
  return out;
};
const P = (d, f, x = '') => `<path d="${d}" fill="${f}" ${x}/>`,
  L = (d, w = 9, c = S) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
// The shoulder stays put and the leg bends more toward the wrist, so a lifted paw never tears.
const bendCache = new Map();
const bend = (d, [dx, dy], up = 0, beg = 0, bow = 0) => {
  if (!dx && !dy && !up && !bow) return d;
  const key = d + '\0' + dx + ',' + dy + ',' + up + ',' + beg + ',' + bow;
  const hit = bendCache.get(key);
  if (hit !== undefined) return hit;
  const { parts, vals } = parsePath(d);
  let out = parts[0];
  for (let i = 0; i < vals.length; i += 2) {
    const x = vals[i];
    const y = vals[i + 1];
    const t = Math.max(0, Math.min(1, (y - 640) / 320));
    const w = t * t * (3 - 2 * t);
    const k = Math.max(0, Math.min(1, (y - 600) / 370));
    const nx = x + dx * w + bow * 4 * k * (1 - k);
    const ny = y + dy * w + up * (1 - k * (1 - beg));
    out += ' ' + +nx.toFixed(1) + parts[i + 1] + ' ' + +ny.toFixed(1) + parts[i + 2];
  }
  if (bendCache.size >= 256) bendCache.clear();
  bendCache.set(key, out);
  return out;
};
// deep, broad chest over a lean waist
const broadCache = new Map();
const broad = (d) => {
  let cached = broadCache.get(d);
  if (cached !== undefined) return cached;
  const v = d.match(nums).map(Number),
    e = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  for (let i = 0; i < v.length; i += 2)
    v[i] = 293 + (v[i] - 293) * (1 + 0.1 * e((v[i + 1] - 330) / 130) * (1 - e((v[i + 1] - 640) / 200)));
  let i = 0;
  cached = d.replace(nums, () => ' ' + +v[i++].toFixed(1));
  if (broadCache.size < 256) broadCache.set(d, cached);
  return cached;
};
export const rest = {
  roll: 0,
  throat: '',
  jawDrop: 0,
  tailArt: '',
  legArt: '',
  hat: '',
  prop: '',
  behind: '',
  front: '',
  defs: '',
  treat: [0, 0, 0, 0],
  crumbs: [0, 0, 0, 0],
  hold: 0,
  lean: 0,
  eaten: 0,
  press: [0, 0],
  turn: 0,
  beg: 0,
  down: 0,
  breath: 0,
  chin: 0,
  bed: '',
  // his head against the study r21 drawing: 11% smaller, chosen by the owner beside Trooper
  size: 0.89,
  head: 0,
  headX: 0,
  headY: 0,
  face: [0, 0],
  earL: 0,
  earR: 0,
  gaze: [0, 0],
  blink: 0,
  browL: 0,
  browR: 0,
  mouth: 1,
  tail: 0,
  liftL: [0, 0],
  liftR: [0, 0],
  pawL: 0,
  pawR: 0,
  tag: 0,
};
// Where the head sits for a pose, and where the biscuit meets his teeth. The bite is in head coordinates.
export function headPlace(pose) {
  const q = { ...rest, ...pose },
    u = smooth(q.turn),
    D = q.down,
    upY = -222 * smooth(q.beg) + 274 * D - 3 * q.breath,
    angle = -10 + q.head + 9 * u + q.roll,
    // Lying down, his head comes toward us and is drawn full size.
    size = +(q.size + (1 - q.size) * D).toFixed(3),
    // It shrinks toward the point where it meets his neck.
    pin = [40 + 130 * u, 150 - 35 * u].map((v) => v * (1 - size)),
    a = (angle * Math.PI) / 180;
  return {
    x: +(
      292 +
      q.headX -
      14 * u +
      q.roll * 1.15 +
      pin[0] * Math.cos(a) -
      pin[1] * Math.sin(a)
    ).toFixed(2),
    y: +(
      313 +
      q.headY +
      upY -
      (56 + 14 * u) * (1 - 0.3 * D) -
      14 * D +
      284 * q.chin -
      q.roll * 0.35 +
      pin[0] * Math.sin(a) +
      pin[1] * Math.cos(a)
    ).toFixed(2),
    angle: +angle.toFixed(2),
    size,
    bite: [16 - 158 * u, 184 + 24 * u - 10 * (1 - (q.treat[3] || 1))],
    lean: q.lean,
    shift: -30 * D,
  };
}
// `drawing` names a live drawing. Every pose under one name keeps the same elements, order and attributes.
export function uno(pose = {}, title = '', box = '-385 -210 1430 1430', drawing = '') {
  const q = { ...rest, ...pose };
  const G = (id, body, pivot, t = '') =>
    `<g id="uno-${id}"${pivot ? ` data-pivot="${pivot}"` : ''}${t ? ` transform="${t}"` : ''}>${body}</g>\n`;
  // Always present, so a joint returns all the way to zero.
  const turn = (a, p) => `rotate(${+(+a).toFixed(2)} ${p})`;
  const u = smooth(q.turn),
    B = smooth(q.beg),
    D = q.down,
    h0 = Math.max(0, Math.min(1, (q.down - 0.45) / 0.55)),
    H = h0 * h0 * (3 - 2 * h0),
    upY = -222 * B + 274 * D - 3 * q.breath,
    fadeB = (1 - B).toFixed(2),
    showB = B.toFixed(2);
  // tail: from the end of his spine to the floor, with the tip curled up. Lying down, his hips roll out to his left and it follows.
  const tail = q.tailArt
    ? ''
    : whip(
        bendy(TAIL[0] + 128 * H, TAIL[1] + 16 * H, 344, (s) => fallen(s) - 74 * s ** 2.2 + q.tail * (0.4 + 0.9 * s)),
        taper,
      ) + '\n';
  // haunch and hind paw
  const thighL = mix(
    mix(
      'M146 664C108 716 92 786 112 846Q124 880 156 896L200 900C244 896 268 864 262 820C256 776 206 706 146 664Z',
      'M168 656C104 660 80 770 102 846Q118 882 152 896L200 900C248 896 268 858 262 802C254 726 226 654 168 656Z',
      B,
    ),
    'M 296  664C 258  716  242  786  262  846Q 274  880  306  896L 350  900C 394  896  418  864  412  820C 406  776  356  706  296  664Z',
    H,
  );
  const thighR = mix(
    mix(
      'M446 664C482 712 502 780 492 838C484 876 454 898 420 898C384 896 362 868 366 826C370 782 402 712 446 664Z',
      'M444 656C508 658 528 770 506 842C492 878 456 898 416 898C372 894 350 858 354 802C362 726 386 654 444 656Z',
      B,
    ),
    'M520 712C578 726 608 782 604 842C598 890 550 908 488 908C444 904 424 880 434 842C448 790 480 738 520 712Z',
    H,
  );
  const bellyD = mix(
    mix(
      'M160 720C160 720 160 720 160 720C170 770 190 850 206 882Q306 898 416 882C430 850 440 770 450 720C450 720 450 720 450 720Z',
      'M112 380C114 500 160 580 166 690C166 780 176 850 200 884Q306 904 410 884C436 850 444 780 444 690C450 580 480 500 480 380Z',
      B,
    ),
    'M160 720C160 720 160 720 160 720C170 770 190 850 206 882Q306 898 440 902C530 900 588 870 588 812C580 756 536 706 440 676C340 660 240 690 160 720Z',
    H,
  );
  const belly =
    P(bellyD, '#1a1619', `stroke="${S}" stroke-width="9"`) +
    `<g opacity="${showB}">` +
    P(bellyD, '#241f25') +
    P(
      'M120 430C130 520 184 600 188 690C190 780 204 850 230 884L200 882C176 830 170 760 170 690C164 610 128 530 120 430Z',
      '#3a343a',
    ) +
    P('M124 440C150 570 230 640 306 646C376 640 452 570 472 440Z', '#1c181c') +
    `` +
    L(bellyD) +
    '</g>';
  const hind =
    belly +
    G(
      'haunch-right',
      P(thighR, '#292327') +
        P(
          mix(
            mix(
              'M488 780C500 838 474 886 432 896C466 872 482 834 474 776C470 742 460 712 448 690C468 712 482 744 488 780Z',
              'M510 774C518 838 486 886 432 896C474 872 494 834 490 772C486 724 472 688 454 660C490 676 504 730 510 774Z',
              B,
            ),
            'M603 822C606 876 570 906 516 908C566 890 590 850 582 804C574 766 556 740 530 718C574 734 600 774 603 822Z',
            H,
          ),
          '#574036',
        ) +
        L(thighR),
      '440 790',
    ) +
    G(
      'haunch-left',
      P(thighL, '#292327') +
        P(
          mix(
            mix(
              'M104 800Q100 742 134 692Q124 724 130 752Q110 766 104 800',
              'M98 800Q100 704 150 672Q130 712 130 754Q108 768 98 800',
              B,
            ),
            'M 254  800Q 250  742  284  692Q 274  724  280  752Q 260  766  254  800',
            H,
          ),
          '#423b40',
        ) +
        P(
          mix(
            mix(
              'M136 706Q134 782 176 850L184 898L200 900C244 896 268 864 262 820L220 740Z',
              'M192 662Q230 768 200 852L192 898L200 900C248 896 268 858 262 802L236 700Z',
              B,
            ),
            'M 286  706Q 284  782  326  850L 334  898L 350  900C 394  896  418  864  412  820L 370  740Z',
            H,
          ),
          '#1e191c',
        ) +
        L(thighL),
      '160 790',
    ) +
    G(
      'paw-hind-left',
      P('M113 825C87 868 98 906 129 900C152 917 193 882 199 848Q160 818 113 825Z', '#292327') +
        L('M113 825C87 868 98 906 129 900C152 917 193 882 199 848') +
        P('M105 877Q106 811 159 849Q118 841 105 877', '#423b40') +
        P(
          'M112 815Q141 817 160 852Q139 833 112 830M128 901Q118 881 131 863Q124 884 135 901M152 902Q143 877 158 864Q150 883 160 898',
          '#171315',
        ),
      '166 906',
      `translate(${(12 + 356 * H).toFixed(1)} ${(60 + 44 * H - 320 * H * (1 - H)).toFixed(1)})`,
    ) +
    G(
      'paw-hind-right',
      `<g transform="translate(${(612 + 98 * H).toFixed(1)} ${(56 + 8 * H).toFixed(1)}) scale(-1 1)">` +
        P('M113 825C87 868 98 906 129 900C152 917 193 882 199 848Q160 818 113 825Z', '#292327') +
        P('M104 862Q110 834 148 838Q122 842 113 872Z', '#574036') +
        P('M199 848Q160 822 128 826Q164 838 176 856L196 868Z', '#171315') +
        L('M113 825C87 868 98 906 129 900C152 917 193 882 199 848') +
        P('M128 901Q118 881 131 863Q124 884 135 901M152 902Q143 877 158 864Q150 883 160 898', '#171315') +
        '</g>',
      '456 902',
    );
  // chest: broad at the shoulder, narrow at the breastbone
  const torsoD = mix(
    broad(
      mix(
        mix(
          'M172 318C172 392 170 440 134 486C104 528 98 562 110 598C128 658 168 706 232 728C272 748 336 748 374 728C436 700 476 640 476 568C476 516 454 472 436 432C430 400 426 366 424 318Z',
          'M172 318C172 392 168 440 132 486C104 528 98 562 110 598C128 658 168 706 232 728C272 748 336 748 374 728C436 700 476 640 476 568C478 520 472 484 466 440C462 404 460 340 458 262Z',
          u,
        ),
        'M170 470C160 474 146 478 134 486C104 528 98 562 110 598C128 658 168 706 232 728C272 748 336 748 374 728C436 700 476 640 476 568C476 530 462 500 444 482C438 476 432 472 424 470Z',
        q.chin,
      ),
    ),
    mix(
      mix(
        'M172 318C172 392 150 424 108 456C76 490 58 540 68 598C74 660 150 712 232 728C272 744 336 744 374 728C452 712 512 660 519 590C526 540 516 488 478 452C440 424 424 396 424 318Z',
        'M172 318C172 392 150 424 108 456C76 490 58 540 68 598C74 660 150 712 232 728C272 744 336 744 374 728C452 712 512 660 519 590C526 540 516 488 486 446C466 404 458 340 458 262Z',
        u,
      ),
      'M366 326C268 308 146 362 104 446C76 490 58 540 68 598C74 660 150 712 232 728C272 744 336 744 374 728C452 712 512 660 519 590C526 540 516 488 512 450C500 386 446 338 366 326Z',
      q.chin,
    ),
    D,
  );
  const torso = G(
    'torso',
    `<g transform="translate(0 ${upY.toFixed(1)})"><clipPath id="uno-torso-clip"><path d="${torsoD}"/></clipPath>` +
      P(torsoD, 'url(#uno-coat)') +
      '<g clip-path="url(#uno-torso-clip)">' +
      P(
        mix(
          'M112 590Q98 530 152 474Q176 446 186 400C186 470 170 540 196 590Q146 572 144 520Q118 550 112 590',
          'M74 594Q60 530 114 474Q150 446 176 400C176 470 146 540 168 594Q118 574 108 520Q82 550 74 594',
          D,
        ),
        '#423c43',
      ) +
      P('M146 424Q164 590 294 636Q395 660 452 505Q471 443 417 387Z', '#1d191c') +
      P('M200 650C240 706 280 716 306 716C340 716 380 700 410 640L400 760L210 760Z', '#1a1619') +
      P(
        mix(
          'M462 452Q500 540 462 640Q474 590 462 562Q452 604 428 620Q474 524 462 452',
          'M494 462Q552 550 504 650Q518 596 506 566Q492 610 466 626Q514 534 494 462',
          D,
        ),
        '#574036',
      ) +
      '</g>' +
      `<path d="M${torsoD.match(nums).slice(0, 2).join(' ')}L${torsoD.match(nums).slice(-2).join(' ')}" fill="none" stroke="${S}" stroke-width="9" opacity="${smooth(q.chin * 4)}"/>` +
      L(
        mix(
          broad(
            mix(
              'M172 318C172 392 170 440 134 486C104 528 98 562 110 598',
              'M170 470C160 474 146 478 134 486C104 528 98 562 110 598',
              q.chin,
            ),
          ),
          mix(
            'M172 318C172 392 150 424 108 456C76 490 58 540 68 598',
            'M366 326C268 308 146 362 104 446C76 490 58 540 68 598',
            q.chin,
          ),
          D,
        ),
      ) +
      L(
        mix(
          broad(
            mix(
              mix(
                'M424 318C426 366 430 400 436 432C452 472 476 516 476 568L475 580',
                'M458 262C460 340 462 404 466 440C472 484 478 520 476 568L475 580',
                u,
              ),
              'M424 470C432 472 438 476 444 482C462 500 476 530 476 568L475 580',
              q.chin,
            ),
          ),
          mix(
            mix(
              'M424 318C424 396 440 424 478 452C516 488 526 540 519 590L518 602',
              'M458 262C458 340 466 404 486 446C516 488 526 540 519 590L518 602',
              u,
            ),
            'M366 326C446 338 500 386 512 450C516 488 526 540 519 590L518 602',
            q.chin,
          ),
          D,
        ),
      ) +
      `<path d="M232 728C272 748 336 748 374 728" fill="none" stroke="${S}" stroke-width="9" opacity="${(1 - 0.75 * B).toFixed(2)}"/>` +
      G(
        'blaze',
        P(
          'M258 576Q277 615 276 634L282 625Q300 651 289 675L300 670Q319 698 293 725Q335 715 339 676L345 685Q333 631 360 580Z',
          '#ead4b9',
          'transform="translate(26 8) scale(.92 .97)"',
        ) +
          P(
            'M258 576L276 621Q321 636 344 619L360 580Z',
            '#b99b82',
            'transform="translate(26 8) scale(.92 .97)"',
          ),
      ) +
      '</g>',
    '280 720',
  );
  // forelegs grow out of the shoulders, so nothing cuts across them
  // standing, then elbows bend, then the forearms fold up to the chest
  const f1 = Math.min(1, B / 0.75),
    f2 = smooth((B - 0.5) / 0.5),
    fold = (a, b, c) => mix(mix(a, b, f1), c, f2);
  const at = (d, lift, bow) =>
    bend(broad(d), lift, upY - 274 * D, B, bow)
      .match(nums)
      .map(Number);
  const wl = at(fold('M212 982', 'M172 758', 'M171 599'), q.liftL, -20 * D),
    wr = at(fold('M392 982', 'M440 755', 'M441 601'), q.liftR, 20 * D);
  const reach = (d, [x, y]) => {
    if (!x && !y) return d;
    const v = d.match(nums).map(Number);
    for (let i = 0; i < v.length; i += 2) {
      const w = smooth((v[i + 1] - 880) / 150);
      v[i] += x * w;
      v[i + 1] += y * w;
    }
    let i = 0;
    return d.replace(nums, () => ' ' + +v[i++].toFixed(1));
  };
  const near = B * 0.42,
    near1 = 1 + 0.24 * D + near,
    ink = (t) =>
      near
        ? t.replace(
            /stroke-width="([\d.]+)"/g,
            (_, w) => `stroke-width="${((w * (1 + 0.24 * D)) / near1).toFixed(2)}"`,
          )
        : t;
  const pawLs =
    `<g id="uno-near-wrist" transform="translate(${(wl[0] + q.press[0] - 212 - 26 * D).toFixed(1)} ${(wl[1] + q.press[1] - 912 + 84 * D).toFixed(1)}) rotate(${(5 * B).toFixed(1)} 212 915) translate(${(-212 * (near1 - 1)).toFixed(1)} ${(-912 * (near1 * (1 - 0.12 * f2) - 1)).toFixed(1)}) scale(${near1.toFixed(3)} ${(near1 * (1 - 0.12 * f2)).toFixed(3)})">` +
    ink(
      G(
        'paw-left',
        P(
          'M177 909C174 927 148 958 163 983Q171 1000 189 997Q207 1010 225 998C252 1001 265 972 253 943Q248 930 246 912Q212 896 177 909Z',
          '#31292b',
        ) +
          P(
            mix(
              'M207 929Q229 921 251 944Q247 932 246 912Q230 902 211 899Z',
              'M230 914Q240 922 251 944Q247 932 246 906Q246 892 238 878Z',
              B,
            ),
            '#1e191c',
          ) +
          L(
            `M177 909C174 927 148 958 163 983Q171 1000 189 997Q207 1010 225 998C252 1001 265 972 253 943Q248 930 246 908L244 896`,
          ) +
          P('M164 971Q176 907 233 941Q187 931 164 971', '#45383a') +
          P('M186 998Q172 978 193 952Q183 980 195 998ZM222 1000Q211 991 218 958Q221 989 231 997Z', S),
        '212 915',
        turn(q.pawL, '212 915'),
      ),
    ) +
    '</g>';
  const legL = G(
    'leg-left',
    P(
      mix(
        bend(
          broad(
            fold(
              'M110 598C124 660 152 730 164 800C176 870 180 930 177 979Q180 994 212 996Q243 994 246 982C240 900 252 812 250 736C246 690 222 640 180 604Q140 590 110 598Z',
              'M108.5  542C99.4  592  83  632  81.1  668C75.6  710  101.8  738  129.6  753Q131.8  799  173  804Q212.9  799  218.6  760C224.7  714  211.5  676  162.9  650C172.1  634  183  618  190.3  600Q148.5  572  108.5  542Z',
              'M108.5  542 C93.9  588  77.5  630  77.1  672 C72.6  718  109.7  736  150.4  728 Q167.6  726  176.7  706 Q204.5  662  214.8  584 C203  532  163  528  137.5  562 C132.1  558  124.8  552  119.4  549 Q113.9  545  108.5  542 Z',
            ),
          ),
          q.liftL,
          upY - 274 * D,
          B,
          -20 * D,
        ),
        reach(
          'M68 872C76 914 90 950 93 988C106 1012 132 1036 141 1070Q148 1086 186 1090Q224 1086 229 1068C224 1006 214 946 206 906C194 886 170 874 140 872Q104 860 68 872Z',
          q.press,
        ),
        D,
      ),
      'url(#uno-leg-coat)',
    ) +
      `<g opacity="${fadeB}" transform="translate(0 ${(434.9 * B).toFixed(1)}) scale(1 ${(1 - 0.72 * B).toFixed(3)})">` +
      P(
        mix(
          bend(
            broad(
              'M192 640C226 720 222 860 209 995Q241 994 246 982C240 900 252 812 250 736C246 700 226 664 192 640Z',
            ),
            q.liftL,
            upY - 274 * D,
            B,
            -20 * D,
          ),
          reach(
            'M152 876C164 930 154 972 108 994Q168 1018 219 1004C219 984 214 946 206 906C198 890 178 878 152 876Z',
            q.press,
          ),
          D,
        ),
        '#1e191c',
      ) +
      P(
        mix(
          bend(
            broad('M182 981C196 890 178 780 134 670C164 730 200 830 193 976Z'),
            q.liftL,
            upY - 274 * D,
            B,
            -20 * D,
          ),
          reach('M144 1066C132 1036 110 1012 95 992C120 1002 152 1022 168 1058Z', q.press),
          D,
        ),
        '#52403a',
      ) +
      '</g>' +
      `<g opacity="${smooth((B - 0.9) / 0.1)}" transform="translate(0 ${(upY + 222).toFixed(1)})">` +
      P('M58 462C62 500 100 514 142 506L150 490C112 494 80 484 58 462Z', '#1c171a') +
      P('M122 420C126 380 236 376 240 430C244 486 210 506 180 504C140 500 120 470 122 420Z', '#171316') +
      P('M112 392C122 350 174 332 204 354C176 350 138 364 112 392Z', '#463b3d') +
      '</g>' +
      L(
        mix(
          bend(
            broad(
              fold(
                'M110 598C124 660 152 730 164 800C176 870 180 930 177 979',
                'M108.5  542C99.4  592  83  632  81.1  668C75.6  710  101.8  738  129.6  753',
                'M108.5  542 C93.9  588  77.5  630  77.1  672 C72.6  718  109.7  736  150.4  728 ',
              ),
            ),
            q.liftL,
            upY - 274 * D,
            B,
            -20 * D,
          ),
          reach('M68 872C76 914 90 950 93 988C106 1012 132 1036 141 1070', q.press),
          D,
        ),
      ) +
      `<path d="${mix(bend(broad(fold('M250 736C252 812 240 900 246 982', 'M162.9  650C211.5  676  224.7  714  218.6  760', 'M124.8  598 C132.1  540  201.2  528  214.8  583 ')), q.liftL, upY - 274 * D, B, -20 * D), reach('M206 906C214 946 224 1006 229 1068', q.press), D)}" fill="none" stroke="${S}" stroke-width="9"/>` +
      pawLs,
    '170 640',
  );
  const pawRs =
    `<g id="uno-far-wrist" transform="translate(${(wr[0] - q.press[0] - 392 + 36 * D).toFixed(1)} ${(wr[1] + q.press[1] - 912 + 92 * D).toFixed(1)}) rotate(${(-5 * B).toFixed(1)} 392 890) translate(${(-392 * (near1 - 1)).toFixed(1)} ${(-890 * (near1 * (1 - 0.12 * f2) - 1)).toFixed(1)}) scale(${near1.toFixed(3)} ${(near1 * (1 - 0.12 * f2)).toFixed(3)})">` +
    ink(
      G(
        'paw-right',
        P(
          'M354 888C344 921 344 982 379 979Q400 990 415 979C452 983 453 942 432 911Q427 900 426 886Q390 878 354 888Z',
          '#31292b',
        ) +
          P(
            mix(
              'M377 913Q364 918 352 936Q350 910 354 888L383 881Z',
              'M364 904Q358 914 352 936Q350 910 354 884L360 856Z',
              B,
            ),
            '#1e191c',
          ) +
          L('M354 888C344 921 344 982 379 979Q400 990 415 979C452 983 453 942 432 911Q427 900 426 886') +
          P('M356 951Q363 905 426 926Q378 918 356 951', '#45383a') +
          P(
            mix('M404 902L426 906Q423 893 422 878L408 876Z', 'M417 884L430 914Q427 897 425 886L421 882Z', B),
            '#52403a',
          ) +
          P('M376 979Q369 954 380 941Q377 965 384 980ZM412 981Q414 963 402 941Q422 955 420 980Z', S),
        '396 900',
        turn(q.pawR, '396 900'),
      ),
    ) +
    '</g>';
  const legR = G(
    'leg-right',
    P(
      mix(
        bend(
          broad(
            fold(
              'M476 568C470 652 450 736 440 810C432 870 422 920 426 966L352 995L354 958C364 880 370 800 364 736C368 690 390 640 426 604Q452 586 476 568Z',
              'M474.8  532C490.3  588  523  628  526.7  666C532.8  710  509  739  479.6  754L438.8  804L384.9  762C378.2  716  398.4  676  446.7  650C455.7  634  463  618  466.6  598Q473.9  570  474.8  532Z',
              'M474.8  528 C488.5  566  528.5  610  529.7  654 C533.2  700  498.1  716  457.9  708 L428.7  692 L392.1  584 C404.8  512  452.1  508  473.9  546 C471.2  539  473  535  473.9  533 Q474.8  530  474.8  528 Z',
            ),
          ),
          q.liftR,
          upY - 274 * D,
          B,
          20 * D,
        ),
        reach(
          'M519 864C513 904 505 938 503 974C493 998 478 1024 471 1060L382 1088L380 1056C382 996 388 936 394 896C406 878 430 864 464 858Q494 848 519 864Z',
          [-q.press[0], q.press[1]],
        ),
        D,
      ),
      'url(#uno-leg-coat)',
    ) +
      `<g opacity="${fadeB}" transform="translate(0 ${(434.9 * B).toFixed(1)}) scale(1 ${(1 - 0.72 * B).toFixed(3)})">` +
      P(
        mix(
          bend(
            broad(
              'M364 736C370 800 364 880 354 958L352 1000L377 983L383 951C388 850 396 740 416 640C386 670 368 700 364 736Z',
            ),
            q.liftR,
            upY - 274 * D,
            B,
            20 * D,
          ),
          reach(
            'M394 896C388 936 388 962 388 984L389 992L426 1000L492 982C442 960 436 910 450 862C426 866 406 880 394 896Z',
            [-q.press[0], q.press[1]],
          ),
          D,
        ),
        '#1e191c',
      ) +
      P(
        mix(
          bend(
            broad('M404 972C410 880 430 770 466 640C458 740 420 860 422 948L426 976Z'),
            q.liftR,
            upY - 274 * D,
            B,
            20 * D,
          ),
          reach('M446 1052C458 1018 482 998 502 978C494 1000 478 1022 470 1058L468 1062Z', [
            -q.press[0],
            q.press[1],
          ]),
          D,
        ),
        '#52403a',
      ) +
      '</g>' +
      `<g opacity="${smooth((B - 0.9) / 0.1)}" transform="translate(0 ${(upY + 222).toFixed(1)})">` +
      P('M552 436C552 478 512 494 470 486L478 476C512 480 540 464 552 436Z', '#574036') +
      P('M382 402C386 362 496 356 500 410C502 460 470 486 440 484C400 480 380 450 382 402Z', '#171316') +
      P('M428 330C458 322 490 336 499 372C482 348 456 336 428 330Z', '#574036') +
      '</g>' +
      L(
        mix(
          bend(
            broad(
              fold(
                'M364 736C370 800 364 880 354 958',
                'M446.7  650C398.4  676  378.2  716  384.9  762',
                'M486.6  574 C475.7  520  406.6  508  392.1  582 ',
              ),
            ),
            q.liftR,
            upY - 274 * D,
            B,
            20 * D,
          ),
          reach('M394 896C388 936 382 996 380 1056', [-q.press[0], q.press[1]]),
          D,
        ),
      ) +
      L(
        mix(
          bend(
            broad(
              fold(
                'M476 568C470 652 450 736 440 810C432 870 422 920 426 966',
                'M474.8  532C490.3  588  523  628  526.7  666C532.8  710  509  739  479.6  754',
                'M474.8  528 C488.5  566  528.5  610  529.7  654 C533.2  700  498.1  716  457.9  708 ',
              ),
            ),
            q.liftR,
            upY - 274 * D,
            B,
            20 * D,
          ),
          reach('M519 864C513 904 505 938 503 974C493 998 478 1024 471 1060', [-q.press[0], q.press[1]]),
          D,
        ),
      ) +
      pawRs,
    '430 640',
  );
  const collar =
    `<g transform="translate(${(28 - 13 * u).toFixed(1)} ${(60 + upY).toFixed(1)}) rotate(${(-5 * u).toFixed(1)} 170 420) scale(${(0.883 + 0.097 * u).toFixed(3)} .84)">` +
    G(
      'collar',
      P(
        'M154 424C181 649 456 685 453 409Q322 534 154 424Z',
        'url(#uno-leather)',
        'stroke="#160f11" stroke-width="6"',
      ) +
        P(
          q.throat
            ? 'M154 422Q204 547 271 556Q387 604 448 479L456 404Q300 330 154 422Z'
            : // The shade under his jaw climbs behind the cheek, so a lifted head never shows its top.
              // It folds down again as he lies down, or it would rise behind his head.
              mix(
                'M154 422Q204 547 271 556Q387 604 448 479L457 402C456 360 440 318 412 284Q300 330 154 422Z',
                'M154 422Q204 547 271 556Q387 604 448 479L456 404C446 397 430 389 412 382Q290 344 154 422Z',
                smooth(Math.max(D, q.chin) * 2),
              ),
          '#171315',
        ) +
        P('M160 430Q206 543 271 555Q300 566 330 560Q252 520 226 410Z', '#29242a') +
        q.throat +
        P(
          q.throat
            ? 'M216 420L228 484L236 478Q242 520 266 547L300 556L342 548L332 535L346 524L322 512L332 420Z'
            : 'M216 420L228 484L236 478Q242 520 266 547L300 556L342 548L332 535L346 524L326 508C340 486 330 474 346 456C340 432 352 404 356 372Q280 372 216 420Z',
          '#ead4b9',
        ) +
        (q.throat
          ? ''
          : P(
              'M216 420L228 484L236 478L240 496Q288 514 331 498C336 484 333 472 346 456C340 432 352 404 356 372Q280 372 216 420Z',
              '#b99b82',
            )) +
        P('M180 493Q225 551 264 561L264 569Q212 545 180 493', '#ff7445') +
        P('M256 554L286 563L281 602L250 591Z', '#392821', 'stroke="#191215" stroke-width="5"') +
        G(
          'tag',
          `<path stroke="#e2b792" stroke-width="6" fill="none" d="M378 583Q385 595 374 608Q353 620 376 636M374 608Q389 610 390 622"/><ellipse cx="388" cy="653" rx="21" ry="32" transform="rotate(-27 388 653)" fill="url(#uno-leather)" stroke="#201214" stroke-width="5"/>` +
            P('M386 627Q408 638 402 663Q400 641 386 627', '#ffb480') +
            `<circle cx="378" cy="636" r="6" fill="#171315"/><path fill="none" stroke="#ffe0b2" stroke-width="4" d="M367 628L378 636"/>`,
          '378 585',
          `translate(${(-62 * u).toFixed(1)} ${(10 * u).toFixed(1)}) ` + turn(q.tag, '378 585'),
        ),
      '306 500',
    ) +
    '</g>';
  // head: turn 0 meets the student, turn 1 watches the music at screen left.
  // Each point of the approved front drawing sits on a simple solid, so the face turns as one piece.
  const headAt = headPlace(q);
  const Y = q.turn * 0.47,
    co = Math.cos(Y),
    si = Math.sin(Y);
  const zSkull = (x, y) => Math.sqrt(Math.max(0, 212 * 212 - x * x - (y * 0.55) ** 2)) - 48;
  const zMuz = (x, y) => {
    const e = Math.min(1, Math.abs(x - 10) / 128);
    return 120 + 132 * (1 - e * e) * Math.min(1, Math.max(0.25, (y + 70) / 130));
  };
  const zEar = () => -26;
  const warp =
    (z, sy = 0) =>
    (d) => {
      if (!Y) return d;
      const v = d.match(nums).map(Number);
      for (let k = 0; k < v.length; k += 2) {
        const x = v[k],
          y = v[k + 1];
        v[k] = x * co - z(x, y) * si;
        v[k + 1] = y + sy * u;
      }
      let k = 0;
      return d.replace(nums, () => ' ' + +v[k++].toFixed(1));
    };
  const ws = warp(zSkull),
    wm = warp(zMuz),
    we = warp(zEar);
  const key = (a, b) => mix(a, b, u);
  const crown = (d) => {
    const f = 1 - 0.05 * D - 0.11 * q.chin;
    if (f === 1) return d;
    const v = d.match(nums).map(Number);
    for (let k = 1; k < v.length; k += 2) if (v[k] < -40) v[k] = -40 + (v[k] + 40) * f;
    let k = 0;
    return d.replace(nums, () => ' ' + +v[k++].toFixed(1));
  };
  const skullD = crown(
    key(
      'M-179-50C-193-145-116-221-4-218C117-221 181-143 172-56Q169-30 181-4Q183 47 152 78Q151 96 115 129Q14 172-86 145Q-140 116-155 80Q-187 31-179-50Z',
      'M-162-64C-166-136-116-184-20-192C84-198 176-166 188-84Q190-44 190-4Q198 60 152 108Q120 138 84 146Q20 154-60 124Q-110 100-128 40Q-152 6-162-64Z',
    ),
  );
  const skull = G(
    'skull',
    `<clipPath id="uno-skull-clip"><path d="${skullD}"/></clipPath>` +
      P(skullD, 'url(#uno-head-coat)', `stroke="${S}" stroke-width="8"`) +
      '<g clip-path="url(#uno-skull-clip)">' +
      P(
        crown(
          key(
            'M-175-63Q-159-195-34-212Q32-220 91-182Q15-209-44-181L-32-192Q-129-171-175-63',
            'M-152-76Q-138-168-24-188Q46-196 104-172Q26-184-34-160L-22-172Q-112-146-152-76',
          ),
        ),
        '#514a51',
      ) +
      P(ws('M-171-45Q-164 38-105 42Q-129 56-113 93Q-145 84-171-45'), '#201b1f') +
      P(
        key(
          'M135-142Q161-73 126-7Q112 24 151 86Q171 39 168-35Q176-91 135-142',
          'M132-150Q156-84 142-26Q172 26 136 82Q108 118 56 132Q154 146 198 40Q208-80 132-150',
        ),
        '#201b1f',
      ) +
      P(ws('M-174-15Q-160 44-120 65Q-117 97-91 136Q-162 85-174-15'), '#574238') +
      P(
        key(
          'M168-48Q178 54 124 113Q144 67 138 34Q165-9 168-48',
          'M188-40Q198 56 138 120Q166 70 164 34Q184 0 188-40',
        ),
        '#574238',
      ) +
      '</g>' +
      `<path d="${skullD}" fill="none" stroke="${S}" stroke-width="8"/>`,
  );
  const ear = (id, d, hi, dk, pv, a) => {
    const at = pv;
    return G(
      'ear-' + id,
      P(crown(d), '#221e21', `stroke="${S}" stroke-width="8"`) +
        P(crown(hi), '#51484a') +
        P(crown(dk), '#110f12'),
      at,
      turn(a, at),
    );
  };
  // The far ear lives behind the skull. A second copy in front fades as he turns, so nothing pops.
  const earShow = 1 - smooth((q.turn - 0.26) / 0.1);
  const farEar = (id) =>
    ear(
      id,
      key(
        'M-107-171Q-135-197-184-162C-211-148-238-152-234-127Q-230-71-190-28Q-173-12-171-49Q-172-136-129-155',
        'M-60-188Q-100-196-128-178C-150-166-176-160-175-138Q-174-104-160-78Q-148-66-144-86Q-140-134-90-168',
      ),
      key(
        'M-222-130Q-217-139-195-141Q-152-180-121-168Q-169-153-190-87Q-191-117-183-129Q-215-120-218-101Z',
        'M-168-138Q-166-146-150-150Q-124-176-104-172Q-138-156-152-110Q-154-126-149-138Q-164-132-166-120Z',
      ),
      key(
        'M-186-35Q-193-116-137-150Q-174-123-174-56Q-173-22-186-35',
        'M-156-82Q-158-130-118-158Q-142-138-146-92Q-146-72-156-82',
      ),
      '-126 -160',
      q.earL,
    );
  const earBack = farEar('left-behind'),
    earFar = `<g opacity="${earShow}">${farEar('left')}</g>`;
  const earNear = ear(
    'right',
    key(
      'M110-171Q144-184 169-159Q185-144 211-139C237-131 214-75 191-42Q174-20 170-56Q165-132 135-151',
      'M 87.4 -183.5Q 129.7 -200.2  164.2 -179Q 193 -162.2  223.8 -150.1C 252.6 -136.4  239.1 -78.6  212.2  -34.6Q 191.1  -10.2  173.8  -39.1Q 148.9 -90.8  108.6 -153.1',
    ),
    key(
      'M127-168Q150-172 172-147L209-124Q214-113 210-104L184-125L187-103Q168-149 127-168',
      'M 112.4 -182Q 143.1 -186.6  168.1 -166.8L 218 -140.2Q 229.5 -125.8  224.7 -99.9L 193 -131.8L 196.9 -103Q 164.2 -154.6  112.4 -182',
    ),
    key(
      'M178-43Q192-88 152-130Q171-92 178-43',
      'M 182.5  -39.1Q 198.8 -83.2  131.6 -144Q 154.6 -92.3  182.5  -39.1',
    ),
    '130 -160',
    q.earR,
  );
  const eye = (id, o) => {
    const t = q.blink,
      inset = id === 'left' ? 17 * u : 0,
      wi = warp((x, y) => zSkull(x, y) - (si ? inset / si : 0)),
      F = Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? wi(v) : v])),
      now = mix(F.top, F.shut, t);
    const px = o.x * co - zSkull(o.x, o.y) * si + inset,
      squash = Math.max(0.66, Math.min(1, co + (si * o.x) / Math.sqrt(212 * 212 - o.x * o.x))),
      at = (b) =>
        `translate(${(px + q.gaze[0]).toFixed(1)} ${o.y + q.gaze[1]}) scale(${squash.toFixed(3)} 1)`;
    const line = (d, w, c, x = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" ${x}/>`,
      back = id === 'left' ? 'L-50-130L-140-130Z' : 'L135-130L45-130Z';
    return G(
      'eye-' + id,
      P(F.socket, '#1c181b') +
        `<clipPath id="uno-opening-${id}"><path d="${F.open}"/></clipPath>` +
        P(F.open, '#a77a58', 'stroke="#100c10" stroke-width="6"') +
        `<g clip-path="url(#uno-opening-${id})">` +
        G(
          'gaze-' + id,
          `<circle r="23" fill="url(#uno-iris)" stroke="#231210" stroke-width="4"/><circle cy="-5" r="16" fill="#171315"/>`,
          `${px.toFixed(1)} ${o.y}`,
          at(),
        ) +
        P(now + wi(back), '#2f292e', `opacity="${t ? 1 : 0}"`) +
        '</g>' +
        P(
          F.open,
          t > 0.85 ? '#262125' : 'none',
          t > 0.85
            ? 'stroke="#1c181b" stroke-width="7" opacity="1"'
            : `stroke="#100c10" stroke-width="6" opacity="${t ? 1 : 0}"`,
        ) +
        line(now, 8, '#0c090b', `opacity="${t ? 1 : 0}"`) +
        P(mix(F.lash, F.lashShut, t), '#100d0f') +
        P(F.light, '#6c554a') +
        `<g id="uno-catchlight-${id}" opacity="${t < 0.5 ? 1 : 0}" transform="${at()}" fill="#fff1d9"><circle cx="-7" cy="-9" r="5"/><circle cx="8" cy="-1" r="2"/></g>`,
      `${px.toFixed(1)} ${o.y}`,
    );
  };
  const eyes = G(
    'eyes',
    eye('left', {
      x: -90,
      y: -47,
      socket: 'M-144-26C-119-119-38-88-46-16Q-82 24-144-26',
      open: 'M-131-39Q-91-104-54-35Q-92-5-131-39Z',
      top: 'M-131-39Q-91-104-54-35',
      shut: 'M-131-37Q-92-5-54-33',
      lash: 'M-145-36Q-132-39-121-56Q-78-103-51-27Q-85-87-126-35Z',
      lashShut: 'M-143-42Q-134-36-122-30Q-88-8-50-34Q-86 1-126-28Z',
      light: 'M-139-26Q-111 1-77-11Q-115 7-139-26',
    }) +
      eye('right', {
        x: 87,
        y: -53,
        socket: 'M47-25C28-87 113-128 137-31Q97 2 47-25',
        open: 'M54-38Q83-108 127-47Q97-14 54-38Z',
        top: 'M54-38Q83-108 127-47',
        shut: 'M54-36Q97-12 127-45',
        lash: 'M48-28Q69-106 119-59L138-46L124-42Q77-94 48-28Z',
        lashShut: 'M46-41Q88-16 121-42L139-52L125-36Q88-6 46-41Z',
        light: 'M84-15Q114-16 129-36Q120-14 84-15',
      }),
    null,
    'translate(0 -12)',
  );
  const brows =
    G(
      'brow-left',
      P(crown(ws('M-145-103Q-119-142-78-126Q-118-131-145-103')), '#151114') +
        `<g transform="translate(0 -12)">${P(crown(ws('M-128-89Q-110-123-67-95Q-92-103-107-94L-103-101Z')), '#897367')}</g>`,
      '-100 -110',
      `translate(0 ${-q.browL})`,
    ) +
    G(
      'brow-right',
      P(crown(ws('M57-133Q90-152 127-122Q88-141 57-133')), '#151114') +
        `<g transform="translate(0 -12)">${P(crown(ws('M68-105Q100-139 127-99Q113-110 100-111L103-105Q90-113 68-105')), '#897367')}</g>`,
      '98 -118',
      `translate(0 ${-q.browR})`,
    );
  // jaw: every outline has a closed partner with the same points, so it can open by any amount
  const m = q.mouth,
    // A bark swings the jaw from its hinge below the ear: the chin goes down and
    // back, and his lips draw back into the cheek, so the open mouth is a wedge with its point at the hinge.
    K = smooth(q.jawDrop / 12) * u,
    J = (shut, open, s1, o1, bark) => mix(mix(mix(shut, open, m), mix(s1, o1, m), u), bark, K);
  const jaw = G(
    'jaw',
    P(
      J(
        'M-92 100L-86 128Q-44 190 24 190C72 188 100 164 115 122L117 90Z',
        'M-92 100L-86 145Q-50 262 24 251C79 246 96 201 115 129L117 90Z',
        'M -182.2  140L -176.6  174Q -144.6  206 -93.8  202C -30  198  62  180  108  140L 70  106.8Z',
        'M -182.2  140L -170.9  192Q -142.7  264 -86.3  258C -30  250  40  206  108  140L 70  106.8Z',
        'M -150 150L -146 178Q -122 340 -61.6 317.5C 8 292 72 170 118 137L 70 106.8Z',
      ),
      'url(#uno-head-coat)',
    ) +
      L(
        J(
          'M-80 150Q-44 190 24 190C72 188 100 164 115 126',
          'M-86 145Q-50 262 24 251C79 246 96 201 115 129',
          'M -180.3  168Q -144.6  206 -93.8  202C -30  198  62  180  110  139',
          'M -178.4  174Q -142.7  264 -86.3  258C -30  250  40  206  110  139',
          'M -146 178Q -122 340 -61.6 317.5C 8 292 72 170 120 136',
        ),
        8,
      ) +
      P(
        J(
          'M-91 111Q-60 186 24 184Q96 180 114 95Z',
          'M-91 111Q-76 261 34 237Q111 228 114 95Z',
          'M -180.3  150Q -142.7  200 -93.8  197Q -34  192 -2  140Z',
          'M -180.3  150Q -155.9  260 -82.6  248Q -26  234  4  128.4Z',
          'M  -138  212Q  -116  328  -58.4  304.5Q  15  252.7  82  54Z',
        ),
        'url(#uno-silver)',
      ) +
      G(
        'mouth',
        P(
          J(
            'M-88 98C-60 126-40 134 20 132C80 130 96 114 112 90Z',
            'M-91 110C-38 170-46 229 26 224C96 222 90 155 117 95Z',
            'M -178.4  137.9C -154  156 -125.8  160 -88.2  158C -50  154 -30  144 -14  125.8Z',
            'M -180.3  146C -157.8  186 -152.1  234 -93.8  234C -46  232 -28  176 -6  117.7Z',
            'M  -172  146C  -122  206  -116  298  -67.7  288.3C  -32.5  276.6  27.5  154.8  67.8  56.4Z',
          ),
          '#391e20',
          'stroke="#130e10" stroke-width="8"',
        ) +
          P(
            J(
              'M-56 112L-40 114Q-39 118-48 117Z',
              'M-56 136L-40 141Q-39 156-48 149Z',
              'M -144.6  148L -135.2  150Q -135.2  154 -140.8  152Z',
              'M -165.3  170L -155.9  174Q -154.9  184 -161.5  180Z',
              'M -99 280L -83 282.5Q -91.4 263.9 -104.2 248.4Z',
            ) +
              J(
                'M81 110L94 106Q89 114 81 110Z',
                'M81 130L94 121Q89 142 81 130Z',
                'M -50  144L -42  140Q -46  146 -50  144Z',
                'M -42  160L -30  152Q -34  172 -42  160Z',
                'M -52 244L -42 228Q -46 220 -52 214Z',
              ),
            '#fff0d5',
            `opacity="${smooth((m - 0.25) / 0.2)}"`,
          ) +
          G(
            'tongue',
            P(
              J(
                'M-30 112Q-14 106 18 110Q48 104 66 110C66 118 54 124 26 124C-8 125-20 120-30 112Z',
                'M-40 157Q-20 141 20 151Q55 132 78 150C78 184 64 213 29 211C-14 215-26 185-40 157Z',
                'M -144.6  144Q -125.8  137.9 -97.6  142Q -69.4  135.7 -56  140C -56  148 -69.4  152 -93.8  152C -125.8  153 -137.1  150 -144.6  144Z',
                'M -150.2  182Q -135.2  168 -101.4  178Q -69.4  158 -44  170C -48  200 -60  222 -92  221C -129.6  224 -140.8  206 -150.2  182Z',
                'M  -94.9  261.7Q  -97.8  225.6  -70.4  224.3Q  -34.6  165.2  23.3  118.6C  10.3  172.1  -21.8  242.5  -56.9  269.5C  -79.7  279.3  -93.9  275.8  -94.9  261.7Z',
              ),
              'url(#uno-tongue-fill)',
              'stroke="#431f1f" stroke-width="4"',
            ) +
              `<g opacity="${smooth((m - 0.45) / 0.3)}">` +
              P(
                J(
                  'M-24 112Q-14 108 2 114Q-10 112-14 116Q-3 120 20 122Q-10 122-24 112Z',
                  'M-31 163Q-16 156 2 175Q-12 169-17 175Q-3 201 23 209Q-12 207-31 163Z',
                  'M -140.8  146Q -129.6  142 -116.4  146Q -125.8  145 -129.6  148Q -120.2  150 -97.6  151Q -125.8  151 -140.8  146Z',
                  'M -142.7  188Q -129.6  180 -116.4  198Q -129.6  192 -133.3  198Q -120.2  214 -97.6  219Q -125.8  217 -142.7  188Z',
                  'M -88 259Q -88 238 -71 238Q -80 244 -81 252Q -74 263 -58 263Q -79 272 -88 259Z',
                ),
                '#f4967d',
              ) +
              P(
                J(
                  'M14 110L25 118L23 110Z',
                  'M14 150L25 184L23 150Z',
                  'M -105.1  144L -97.6  150L -99.5  144Z',
                  'M -105.1  176L -95.7  206L -97.6  176Z',
                  'M  -38.9  202.4L  -53.9  245.2L  -29.7  197.7Z',
                ),
                '#963f36',
              ) +
              '</g>',
            '20 150',
          ),
      ),
    '12 105',
    `translate(0 ${(q.jawDrop * 1.2 * (1 - u)).toFixed(1)})`,
  );
  // the far edge of the muzzle, which only shows once he turns
  const into = (d, f = 1) => {
    const v = d.match(nums).map(Number);
    for (let k = 0; k < v.length; k += 2) {
      v[k] = (v[k] - 1.5) / 0.93;
      v[k + 1] -= 9;
      if (f !== 1) v[k] = (v[k] + 0.75) / f;
    }
    let k = 0;
    return d.replace(nums, () => ' ' + +v[k++].toFixed(1));
  };
  const km = (a, b, bark) => mix(key(a, into(b)), into(bark || b), bark ? K : 0),
    kn = (a, b) => key(a, into(b, 1.05));
  const bridgeD = mix(
    key(
      'M-34 2C-46 14-90 34-104 70C-114 100-108 130-84 147C-50 164-20 156 14 136C60 156 108 146 120 104C124 70 74 26 40 2Z',
      'M-139-16C-144 10-176 20-202 36C-222 54-228 136-216 164C-202 188-172 190-148 180C-84 194-22 176 0 134C18 88-4 24-40-16Z',
    ),
    'M -139 -16C -144  10 -176  20 -202  36C -222  54 -228  136 -216  164C -202  188 -172  190 -148  180C -82.8  193.3  41.7  125.2  82  54C 82  20  10.9  13 -40 -16Z',
    K,
  );
  const far = P(bridgeD, 'url(#uno-head-coat)', `stroke="${S}" stroke-width="8"`),
    cover = P(bridgeD, 'url(#uno-head-coat)', `opacity="${smooth(q.turn * 4)}"`);
  const muzzle = G(
    'muzzle',
    cover +
      `<g transform="translate(1.5 9) scale(.93 1)">` +
      P(
        km(
          'M-47-55C-46 18-89 37-99 88C-99 153-22 164 14 133C65 156 127 125 122 79Q118 43 70 20Q44-3 44-58Q1-35-47-55Z',
          'M-112-40C-122 6-192 22-210 68C-220 156-190 186-148 168C-90 174-8 158 0 110Q6 60-20 20Q-40-10-40-50Q-80-36-116-40Z',
          'M -112 -40C -122  6 -192  22 -210  68C -220  156 -190  186 -148  168C -89.2  176.1  41.7  105.2  88  46Q 79.6  10  4.7  11.9Q -34 -10 -40 -50Q -80 -36 -116 -40Z',
        ),
        'url(#uno-bridge)',
      ) +
      P(
        km(
          'M-41 51Q-31 27-26-19Q-20-36-5-41Q-16-24-13-2Q-6-15 8-13Q-13-6-20 27Z',
          'M-178 36Q-152 18-120 9Q-114-16-92-34Q-100-8-102 12Q-88 3-70 4Q-104 18-134 38Z',
        ),
        '#484146',
      ) +
      P(
        km(
          'M-101 91Q-98 83-87 74L-89 84Q-77 79-70 65Q-71 95-39 107L-45 100Q-14 119 14 121Q70 111 82 82L86 90Q98 78 93 58Q119 74 113 102Q84 146 15 132Q-70 181-101 91',
          'M -216  131Q -215.1  120.5 -210.4  109.5L -210.4  123.2Q -206.6  117.7 -202.9  106.8Q -202.9  135.7 -189.7  144L -193.5  137.9Q -180.3  150 -167.2  150Q -107  144 -84.4  101.6L -80.7  116.4Q -61.9  99 -61.9  70Q -20  94.3 -12  135.7Q -60  186 -159.6  166Q -199.1  198 -216  131',
          'M  -216  131Q  -215.1  120.5  -210.4  109.5L  -210.4  123.2Q  -206.6  117.7  -202.9  106.8Q  -202.9  135.7  -189.7  144L  -193.5  137.9Q  -180.3  150  -167.2  150Q  -99.8  141.5  -66.7  90.6L  -59.8  102.5Q  -31.5  72.6  -29.1  41.7Q  37.2  28.4  61.5  59.2Q  -32.3  164.4  -159.6  166Q  -199.1  198  -216  131',
        ),
        'url(#uno-silver)',
      ) +
      P(
        km(
          'M-115 74Q-104 77-93 105Q-54 166 12 127L9 104L16 99L19 126Q109 153 124 78Q134 65 140 75Q132 72 127 91Q105 154 15 136Q-68 176-106 95Q-112 81-115 87Z',
          'M -218.9  125.8Q -216  135.7 -209.5  158Q -191.6  188 -170  163L -176.6  137.9L -170  135.7L -163.4  161Q -60  180 -14  133.4Q -4  115  4  124.5Q -5  125.8 -9  140Q -56  192 -166.2  171Q -193.5  198 -215.1  162Q -219.8  144 -218.9  135.7Z',
          'M  -218.9  125.8Q  -216  135.7  -209.5  158Q  -191.6  188  -170  163L  -176.6  137.9L  -170  135.7L  -163.4  161Q  -36.6  159.2  59.3  57.5Q  74  38  84  46Q  75  49  67.8  64.4Q  -28  169.8  -166.2  171Q  -193.5  198  -215.1  162Q  -219.8  144  -218.9  135.7Z',
        ),
        '#211517',
      ) +
      G(
        'nose',
        P(
          kn(
            'M-41 67C-39 34-5 42 15 40C43 36 67 35 68 65C68 93 30 117 13 117C-1 117-45 95-41 67Z',
            'M -219  79C -219  47 -197  43 -173  43C -145  41 -121  49 -123  77C -125  101 -155  125 -175  125C -193  123 -217  105 -219  79Z',
          ),
          'url(#uno-nose-fill)',
          'stroke="#181113" stroke-width="6"',
        ) +
          P(
            kn(
              'M-31 67Q-30 45 4 49L31 46Q48 44 53 55Q4 52-31 67',
              'M -209  73Q -205  52 -179  52L -155  51Q -137  51 -132  62Q -173  56 -209  73',
            ),
            '#70676a',
          ) +
          P(
            kn(
              'M-38 75Q-35 85-22 82C-21 62 4 73-3 86Q-17 100-38 75M64 66Q60 79 51 78C45 62 25 67 29 81Q45 95 64 66M8 96L16 116L17 92L13 104Z',
              'M -215  83Q -213  92 -205  90C -203  75 -189  81 -193  94Q -203  105 -215  83M -127  74Q -131  89 -140  87C -146  71 -167  76 -163  91Q -147  106 -127  74M -185  103L -178  124L -176  99L -181  111Z',
            ),
            '#171112',
          ),
        '13 78',
        'translate(-.75 0) scale(1.05 1)',
      ) +
      `<path stroke="#513b34" stroke-width="4" fill="none" d="${km(
        'M-77 99M-65 110M-47 119M99 92M86 103M98 104',
        'M -208.5  144M -201.9  155M -192.5  162M -56  131M -75  141M -58  148',
        'M -208.5 144M -201.9 155M -192.5 162M -54 112M -75 122M -57 129',
      )
        .replace(/M/g, 'M')
        .replace(/(M\s*\S+\s+[\d.-]+)/g, '$1h0')}"/></g>`,
    '12 60',
    `translate(${q.face.map((v) => v * 1.6).join(' ')})`,
  );
  // the biscuit rides inside the head, so it stays with his mouth. treat: x, y from the bite, turn, size left
  const [tx, ty, tr, left] = q.treat,
    [bx, by] = headAt.bite,
    flying = Math.hypot(tx, ty) > 14;
  const xr = 75 - 138 * q.eaten,
    mid = q.eaten ? (((63 - xr) / 2) * 2.55) / headAt.size : 0,
    jag = [
      [0, -52],
      [-7, -31],
      [4, -20],
      [-6, -7],
      [3, 5],
      [-6, 17],
      [2, 29],
      [0, 52],
    ]
      .map(([x, y], i) => `${i ? 'L' : 'M'}${(xr + x).toFixed(1)} ${y}`)
      .join('');
  const biscuit = (id, on) =>
    `<g transform="translate(${bx.toFixed(1)} ${by.toFixed(1)})"><g class="treat" display="${left > 0.02 ? 'inline' : 'none'}" opacity="${on ? 1 : 0}" transform="translate(${+(tx + mid).toFixed(1)} ${+ty.toFixed(1)})">` +
    G(
      id,
      `<clipPath id="uno-${id}-left"><path d="${jag}L-90 52L-90-52Z"/></clipPath><clipPath id="uno-${id}-bone"><path d="M-31-11C-40-34-63-13-51 0C-63 15-40 35-31 12H31C40 35 63 15 51 0C63-13 40-34 31-11Z"/></clipPath><g clip-path="url(#uno-${id}-left)">` +
        P(
          'M-31-11C-40-34-63-13-51 0C-63 15-40 35-31 12H31C40 35 63 15 51 0C63-13 40-34 31-11Z',
          '#e08c3a',
          'stroke="#4b2015" stroke-width="3.6"',
        ) +
        P(
          'M-54 7C-54 22-38 25-31 9H31C38 25 54 22 54 7C52 24 40 28 31 12H-31C-40 28-52 24-54 7Z',
          '#a9571f',
        ) +
        P(
          'M-53-9C-50-25-37-24-32-8H32C36-22 48-24 53-12C46-19 40-15 35-3H-35C-40-16-48-19-53-9Z',
          '#ffd98a',
        ) +
        P('M-19 2a3.4 3.4 0 1 0 .1 0ZM0 2a3.4 3.4 0 1 0 .1 0ZM19 2a3.4 3.4 0 1 0 .1 0Z', '#8f4a22') +
        `<g clip-path="url(#uno-${id}-bone)"><path d="${jag}" fill="none" stroke="#ffe3a6" stroke-width="17"/></g></g><g clip-path="url(#uno-${id}-bone)"><path d="${jag}" fill="none" stroke="#4b2015" stroke-width="4"/></g>`,
      null,
      `rotate(${tr.toFixed(1)}) scale(${((2.55 * Math.max(0.01, left)) / headAt.size).toFixed(3)} ${((2.75 * Math.max(0.01, left ** 0.35)) / headAt.size).toFixed(3)})`,
    ) +
    '</g></g>';
  // crumbs: how far through the burst, where it starts, how wide it throws
  const [c, cx, cy, cw] = q.crumbs,
    crumb = G(
      'crumbs',
      [
        [-1, -0.9, 11],
        [-0.62, -0.2, 7],
        [-0.3, -1.2, 9],
        [0.12, -0.5, 12],
        [0.45, -1.1, 7],
        [0.72, -0.3, 10],
        [1, -0.8, 8],
      ]
        .map(
          ([x, v, w]) =>
            `<circle cx="${(cx + x * (54 + cw * c)).toFixed(1)}" cy="${(cy + v * 150 * c + 330 * c * c).toFixed(1)}" r="${(w * (1 - 0.35 * c)).toFixed(1)}" fill="#e08c3a" stroke="#4b2015" stroke-width="3.6"/>`,
        )
        .join(''),
    ).replace('<g ', `<g opacity="${c > 0 && c < 1 ? (c < 0.7 ? 1 : (1 - c) / 0.3).toFixed(2) : 0}" `);
  const head = G(
    'head',
    earBack +
      far +
      skull +
      earFar +
      earNear +
      `<g id="uno-face" transform="translate(${q.face.join(' ')})">` +
      '<g clip-path="url(#uno-skull-clip)">' +
      brows +
      eyes +
      '</g></g>' +
      `<g transform="translate(${q.face.map((v) => v * 1.2).join(' ')})">${jaw}</g>` +
      `<g id="uno-bite-point" transform="translate(${bx.toFixed(1)} ${by.toFixed(1)})"/>` +
      biscuit('biscuit', !flying) +
      q.prop +
      muzzle +
      q.hat +
      biscuit('biscuit-flying', flying),
    '10 130',
    `translate(${headAt.x} ${headAt.y}) rotate(${headAt.angle} 0 0) scale(${headAt.size})`,
  );
  if (q.parts) return { tail, hind, torso, legL, legR, collar, head, jaw, muzzle };
  const lift = ((q.liftL[1] < 0 ? 0.6 : 1) * (1 - B)).toFixed(2);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg"${drawing ? ` data-drawing="${drawing}"` : ''} viewBox="${box}" role="img">${title ? `<title>${title}</title>` : ''}
<defs><linearGradient id="uno-coat" x2=".4" y2="1"><stop stop-color="#3c373c"/><stop offset=".56" stop-color="#262228"/><stop offset="1" stop-color="#211c1c"/></linearGradient><linearGradient id="uno-leg-coat" gradientTransform="translate(0 ${upY.toFixed(1)})" gradientUnits="userSpaceOnUse" x1="0" y1="600" x2="0" y2="780"><stop stop-color="#262228"/><stop offset="1" stop-color="#31292b"/></linearGradient><linearGradient id="uno-head-coat" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2=".4" y2="1" gradientTransform="matrix(363 0 0 470 -181 -218)"><stop stop-color="#3c373c"/><stop offset=".56" stop-color="#262228"/><stop offset="1" stop-color="#211c1c"/></linearGradient><linearGradient id="uno-bridge" x2="0" y2="1"><stop stop-color="#322c30" stop-opacity="0"/><stop offset=".5" stop-color="#322c30"/></linearGradient><linearGradient id="uno-silver" x2=".85" y2=".45"><stop stop-color="#8f7564"/><stop offset=".38" stop-color="#ccb09a"/><stop offset=".68" stop-color="#998070"/><stop offset="1" stop-color="#b99e87"/></linearGradient><linearGradient id="uno-leather" x2="0" y2="1"><stop stop-color="#ff5a32"/><stop offset=".5" stop-color="#d93d23"/><stop offset="1" stop-color="#912516"/></linearGradient><linearGradient id="uno-nose-fill" x2=".25" y2="1"><stop stop-color="#59463d"/><stop offset="1" stop-color="#251b19"/></linearGradient><linearGradient id="uno-tongue-fill" x2="0" y2="1"><stop stop-color="#884637"/><stop offset="1" stop-color="#ff9580"/></linearGradient><radialGradient id="uno-iris" cy=".9"><stop stop-color="#ec9b47"/><stop offset=".65" stop-color="#a65021"/><stop offset="1" stop-color="#542c1b"/></radialGradient><radialGradient id="uno-shade"><stop stop-color="#1d1010" stop-opacity=".4"/><stop offset="1" stop-color="#201818" stop-opacity="0"/></radialGradient>${q.defs}</defs>
<g stroke-linejoin="round" stroke-linecap="round">
` +
    (q.bed || '') +
    G(
      'shadow',
      `<ellipse cx="306" cy="${(926 + 84 * D).toFixed(1)}" rx="${(310 + 80 * D).toFixed(1)}" ry="${(72 + 20 * D).toFixed(1)}" fill="url(#uno-shade)"/><ellipse cx="${(210 - 56 * D).toFixed(1)}" cy="${(1065 + 62 * D).toFixed(1)}" rx="${(105 + 45 * D).toFixed(1)}" ry="${(26 + 30 * D).toFixed(1)}" fill="url(#uno-shade)" opacity="${lift}"/><ellipse cx="${(401 + 6 * D).toFixed(1)}" cy="${(1046 + 76 * D).toFixed(1)}" rx="${(96 + 50 * D).toFixed(1)}" ry="${(25 + 30 * D).toFixed(1)}" fill="url(#uno-shade)" opacity="${(1 - B).toFixed(2)}"/>`,
    ) +
    q.behind +
    (q.tailArt || tail) +
    hind +
    `<g id="uno-front" transform="translate(${(-30 * D).toFixed(1)} 0) rotate(${(+q.lean).toFixed(2)} 306 900)">` +
    torso +
    (q.legArt ? '' : legL + legR) +
    collar +
    crumb +
    head +
    q.legArt +
    `<g opacity="${q.hold}">` +
    (q.legArt ? '' : pawLs + pawRs)
      .replace(/id="uno-/g, 'id="uno-over-')
      .replace(
        /(<g id="uno-over-paw-left"[^>]*>)/,
        '$1' + P('M177 911C172 868 250 866 246 911Z', '#31292b', `stroke="${S}" stroke-width="9"`),
      )
      .replace(
        /(<g id="uno-over-paw-right"[^>]*>)/,
        '$1' + P('M354 890C350 846 430 844 426 890Z', '#31292b', `stroke="${S}" stroke-width="9"`),
      ) +
    '</g></g>' +
    q.front +
    '</g></svg>'
  );
}
