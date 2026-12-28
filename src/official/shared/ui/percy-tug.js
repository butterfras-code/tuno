export const rig = (() => {
  const { PI, sin, cos, abs, max, min, hypot, atan2 } = Math,
    deg = PI / 180;
  const dark = '#191419',
    black = '#120f14',
    none = 'none';
  const grad = (k, c, radial = false, a = '25%', b = '23%', d = '80%') =>
    '<' +
    (radial ? 'radialGradient' : 'linearGradient') +
    ' id="' +
    k +
    '" ' +
    (radial ? 'cx="' + a + '" cy="' + b + '" r="' + d + '"' : 'x1="0%" y1="0%" x2="25%" y2="99%"') +
    '>' +
    c
      .split(' ')
      .map((s, i, l) => '<stop offset="' + (100 * i) / (l.length - 1) + '%" stop-color="#' + s + '"/>')
      .join('') +
    '</' +
    (radial ? 'radialGradient' : 'linearGradient') +
    '>';
  const defs =
    grad('silk', '514750 393137 2e272d 211c20', true) +
    grad('fur', '453c44 322c33 211b20', true, '38%', '26%', '74%') +
    grad('chest-paint', '463d44 352e35 241e22 1b1519', true, '56%', '38%', '74%') +
    grad('paw', '474046 312a30 241e23') +
    grad('ear', '251e25 362f36 463c40') +
    grad('gray', '60545c 433b43 2c252b') +
    grad('warm', '31292e 211c21 171316') +
    grad('nose-paint', '806963 4c3936 291d1e', true) +
    grad('toe', '886f67 664e48 4e3835') +
    grad('pink', 'ffa8a1 f98f87 ed7a79 d35963', true, '37%', '29%', '73%') +
    grad('rose', 'ff9f99 eb7c7c c54d58') +
    grad('rim', 'ffba00 ff8b00 f45906') +
    grad('eye', '743816 ca6920 feb553') +
    grad('mouth', '241216 4c2125') +
    grad('tongue', 'd65964 ff9890') +
    '<radialGradient id="shadow"><stop stop-color="#9b5633"/><stop offset="1" stop-color="#934020" stop-opacity="0"/></radialGradient>' +
    grad('bg', 'fff9ed fff1e1 f9e3d1', true, '48%', '38%', '82%');
  const fill = (c) => (c[0] === '@' ? 'url(#' + c.slice(1) + ')' : c);
  const p = (d, f = '@fur', s = dark, w = 9, o = 1) =>
    '<path d="' + d + '" fill="' + fill(f) + '" stroke="' + s + '" stroke-width="' + w + '" opacity="' + o + '"/>';
  const q = (d, f, o = 1) => p(d, f, none, 0, o);
  const e = (x, y, a, b, f, s = none, w = 1, o = 1) =>
    '<ellipse cx="' +
    x +
    '" cy="' +
    y +
    '" rx="' +
    a +
    '" ry="' +
    b +
    '" fill="' +
    fill(f) +
    '" stroke="' +
    s +
    '" stroke-width="' +
    w +
    '" opacity="' +
    o +
    '"/>';
  const g = (t, b) => '<g transform="' + t + '">' + b + '</g>';
  const T = (x, y) => 'translate(' + x + ' ' + y + ') ',
    R = (a, x = 0, y = 0) => 'rotate(' + a + ' ' + x + ' ' + y + ') ',
    S = (x, y = x) => 'scale(' + x + ' ' + y + ') ';
  const pin = (x, y, a, s = 1, j = s) => T(x, y) + R(a) + S(s, j) + T(-x, -y);
  const turn = ([x, y], [i, j], a, s = 1, z = s) => [
    i + s * (x - i) * cos(a * deg) - z * (y - j) * sin(a * deg),
    j + s * (x - i) * sin(a * deg) + z * (y - j) * cos(a * deg),
  ];
  const move = ([x, y], [i, j]) => [x + i, y + j];
  const shadow = (x, y, w, h, op = 0.44) => e(x, y, w, h, '@shadow', none, 0, op);
  // Percy • Storybook. All motion inputs are dimensionless except seconds and beat.
  const tag = (id, body, transform = '', pivot = '') =>
    '<g id="' +
    id +
    '" transform="' +
    transform +
    '"' +
    (pivot ? ' data-pivot="' + pivot + '"' : '') +
    '>' +
    body +
    '</g>';
  const clamp = (n) => min(1, max(0, n));
  const smooth = (n) => ((n = clamp(n)), n * n * (3 - 2 * n));
  const ramp = (t, start, end) => smooth((t - start) / (end - start));
  const span = (t, a, b, c, d) => ramp(t, a, b) - ramp(t, c, d);
  const tau = PI * 2;
  const line = (d, w = 6, c = dark) => p(d, none, c, w);
  const coat = (d, f = '@fur', w = 7) => p(d, f, dark, w);
  const shine = (d, o = 0.45) => q(d, '#746975', o);
  const deep = (d, o = 0.55) => q(d, '#120e14', o);
  const ink = '#191318';
  const blend =
    '<linearGradient id="limb" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#342e33" stop-opacity="0"/><stop offset=".31" stop-color="#362f35"/><stop offset=".92" stop-color="#292329"/></linearGradient>';
  const extra =
    blend +
    grad('velvet', '534952 393238 2b252b 1e181d', true, '35%', '20%', '84%') +
    grad('satin', '51474e 372f36 2b242b 1b171c', true, '54%', '39%', '75%') +
    grad('ruff', '4b4149 352e35 292329 181419', true, '38%', '27%', '78%') +
    grad('foot', '443b41 2e272d 211b21') +
    grad('iris', '4a2017 9a4e25 da8432 ffc368') +
    grad('orange', 'ffbf36 ff9707 ff7200 f45700');
  function eyePart(far, blink, look, down, alert) {
    const x = far ? 275 : 181,
      y = far ? 75 : 111,
      s = far ? 0.72 : 1;
    const lid = 1 - 0.985 * blink;
    const iris = (far ? -3 : -2) + look * 6,
      cy = -3 + down * 6;
    const brow = far ? 'M-35 -19Q-28 -39 8 -30Q-28 -55 -35 -32Z' : 'M-24 -26Q-12 -49 19 -39C6 -55 -19 -50 -24 -26Z';
    const edge = 'M-23 11Q-19 -13 -4 -15 Q14 -18 25 3 Q3 15 -23 11Z';
    const side = far ? 'right' : 'left';
    const cp = 'lid-' + side;
    return tag(
      'eye-' + side,
      g(T(0, -3 * alert + 3 * blink), q(brow, '#ac8a74', far ? 0.56 : 0.72)) +
        deep('M-30 14C-25 -20 -9 -34 12 -24L6 -23Q19 -20 31 5Q15 -6 -30 14Z', 0.65) +
        g(
          T(0, 6 * blink) + S(1, lid),
          '<clipPath id="' +
            cp +
            '">' +
            q(edge, 'white') +
            '</clipPath>' +
            '<g clip-path="url(#' +
            cp +
            ')">' +
            q(edge, '#ffeddb') +
            g(
              T(iris, cy),
              e(0, 0, 15.3, 17.5, '@iris', '#331c16', 2.5) +
                e(0, -2, 10.8, 12, '#1d100f') +
                e(-4, -8, 4.2, 4.2, '#fff8ec') +
                e(6, -2, 1.6, 1.6, '#fff1de'),
            ) +
            '</g>' +
            line(edge, 3.5, ink),
        ) +
        line(
          'M-24 ' +
            (11 - 4 * blink) +
            ' Q-19 ' +
            (-13 + 24 * blink) +
            ' -4 ' +
            (-15 + 26 * blink) +
            ' Q14 ' +
            (-18 + 29 * blink) +
            ' 26 ' +
            (3 + 3 * blink),
          4.7,
          black,
        ) +
        shine('M-16 16Q4 20 16 10Q5 23 -16 16Z', 0.36),
      T(x, y) + R(far ? 10 : -11) + S(s, far ? 0.85 : 1),
    );
  }
  // The jaw rotates about the cheek. The upper lip stays with the skull.
  function portrait(o) {
    const { blink, look, down, open, ear, joy, prop } = o;
    const bottom = 179 + 62 * open;
    const jaw =
      'M141 242 Q194 266 195 191 C251 234 283 ' +
      (175 + 66 * open) +
      ' 316 ' +
      (167 + 64 * open) +
      ' Q344 ' +
      bottom +
      ' 317 ' +
      (207 + 59 * open) +
      ' C298 ' +
      (229 + 52 * open) +
      ' 267 ' +
      (228 + 39 * open) +
      ' 233 ' +
      (255 + 14 * open) +
      ' Q175 282 130 218';
    const roof = 'M193 191 Q229 223 275 196 C300 182 309 159 327 170';
    const throat =
      roof +
      ' C330 ' +
      (172 + 71 * open) +
      ' 314 ' +
      (175 + 81 * open) +
      ' 283 ' +
      (194 + 56 * open) +
      ' Q231 ' +
      (224 + 30 * open) +
      ' 195 191Z';

    const tongue =
      joy > 0.005
        ? g(
            T(270, 205 + 18 * open) + R(-12) + S(0.91, joy * 0.91),
            p('M-27 -3Q-5 -17 23 -9C24 4 36 32 14 39Q-4 44 -17 33Q-29 22 -27 -3Z', '@tongue', '#341920', 4) +
              q(
                'M-19 6 Q-10 0 -8 9Q-7 13 -13 15Q-19 16 -19 6M4 -6Q18 -8 15 3Q12 11 3 7Q-4 2 4 -6M8 24 Q18 16 17 27Q12 32 8 24Z',
                '#8f404d',
              ) +
              line('M-3 0L0 17', 2.5, '#a54652'),
          )
        : '';
    return (
      tag('ear-right', coat('M253 74Q305 30 323 116Q334 161 296 157Z', '@warm'), R(-0.4 * ear, 277, 83), '277 83') +
      coat(
        'M115 209Q77 159 109 97 Q139 44 193 31 C229 15 280 28 301 75 Q309 89 310 108 L302 200Q254 254 205 264Q129 271 115 209Z',
        '@velvet',
      ) +
      shine('M118 99 Q150 43 208 32 Q247 23 276 50 Q211 8 118 99Z', 0.38) +
      deep('M104 181 C135 238 166 241 226 247 Q197 281 133 240Z', 0.6) +
      tag(
        'jaw',
        q(jaw, '@fur') +
          line(jaw.slice(jaw.indexOf('Q344')).replace('Q344', 'M316 ' + (167 + 64 * open) + ' Q344'), 5.5) +
          q(throat, '@mouth') +
          line(throat, 5, black) +
          (open > 0.08
            ? g(T(295, 193 + 49 * open) + S(1, open), p('M-9 4 Q-10 -27 -4 -23 L6 0Z', '#ffe7c9', dark, 2.8))
            : '') +
          tongue,
        '',
        '195 191',
      ) +
      q('M123 173Q138 229 197 187Q179 220 236 246Q152 268 123 173Z', '@silk', 0.33) +
      eyePart(true, blink, look, down, joy) +
      eyePart(false, blink, look, down, joy) +
      (prop || '') +
      q(
        'M183 178 Q225 137 243 110 Q258 83 303 84Q346 85 349 131 Q353 158 332 181 Q327 164 312 169 Q250 234 193 190Z',
        '@silk',
      ) +
      shine('M239 127Q249 85 303 88Q254 93 239 127Z', 0.38) +
      deep('M190 191Q199 179 215 185Q196 187 190 204Z', 0.93) +
      line('M299 85C347 73 367 152 332 181 Q327 157 309 173 C270 208 232 224 195 191', 6.8, black) +
      line('M318 132 Q322 151 317 168', 4, black) +
      [
        [278, 153],
        [288, 163],
        [267, 162],
        [292, 149],
      ]
        .map(([x, y]) => e(x, y, 1.9, 1.9, ink, none, 0, 0.6))
        .join('') +
      tag(
        'nose',
        p(
          'M271 113C277 91 308 79 327 86C354 96 342 124 334 135C322 151 298 147 290 134Q262 136 271 113Z',
          '@nose-paint',
          black,
          5,
        ) +
          q('M277 114Q287 87 325 91Q299 93 277 114Z', '#d4b5a4', 0.84) +
          e(286, 104, 3, 2.8, '#fff3eb') +
          q(
            'M276 126Q287 132 290 121C294 99 319 114 305 128Q297 136 291 131Q279 133 276 126 M340 114Q334 115 333 108C328 94 318 106 324 118Q329 128 340 114Z',
            black,
          ) +
          line('M317 145L315 124', 3, '#261a1a'),
      ) +
      tag(
        'ear-left',
        p('M122 89C90 99 90 134 70 163Q39 205 76 233Q106 252 117 214C132 153 108 132 127 85', '@fur', dark, 7) +
          shine('M111 105Q80 171 76 170Q58 188 64 208Q65 191 83 173Q107 137 111 105Z', 0.65) +
          q('M115 101 Q133 70 148 69Q125 84 121 130Z', '@velvet'),
        R(ear, 117, 106),
        '117 106',
      )
    );
  }
  // Left-facing foot. The planted toes stay on the original baseline while
  // the pastern slopes into the back of the pad. The leg and toes share one outline.
  function foot(x, y, size = 1) {
    const at = (u, v) => (x + size * u).toFixed(1) + ' ' + (y + size * v).toFixed(1);
    const outline =
      `C${at(0,-20)} ${at(-17,-29)} ${at(-30,-17)}` +
      `C${at(-44,-11)} ${at(-52,13)} ${at(-39,22)}` +
      `Q${at(-34,26)} ${at(-27,25)} Q${at(-20,32)} ${at(-8,29)}` +
      `C${at(6,35)} ${at(19,29)} ${at(25,24)}` +
      `Q${at(36,22)} ${at(41,6)}`;
    const toes = g(
      T(x, y) + S(size),
      q('M-41 7 C-35 -15 -26 -17 -14 -18 Q1 -22 16 -15 Q29 -9 32 11 Q21 29 -7 26 Q-40 26 -41 7', '@foot', 0.83) +
      deep('M-27 26Q-38 8 -17 -14Q-32 7 -22 27Z M-8 30Q-17 9 4 -9Q-11 9 -3 30Z', 0.98) +
        shine('M-40 7Q-36 -15 -20 -16Q-35 -10 -41 7 M-24 7Q-17 -14 -3 -13Q-14 -9 -24 7Z', 0.47),
    );
    return { outline, toes };
  }
  const frontPaw = foot(166, 263), backPaw = foot(596, 252);
  const farFrontPaw = foot(57, 239, 0.91), farBackPaw = foot(429, 235, 0.91);
  // Local origin is the bite. Legs lengthen from the shoulder while the paws stay grounded.
  const rope = (d) =>
    line(d, 39, '#613c29') +
    line(d, 30, '#bc702f') +
    line(d, 23, '#ffcc71') +
    '<path d="' +
    d +
    '" stroke="#b36028" stroke-width="24" stroke-dasharray="3 18" stroke-linecap="butt" fill="none"/>';
  function dog(t, pull, tilt, phase, active) {
    const x = pull * 42 + active * 7 * sin(t * 9),
      y = sin(t * 3) * 3 + tilt * 34 + pull * 16,
      a = tilt * 9 + pull * 7 + sin(t * 3) * 1.7;
    const swing = sin(phase) * (0.38 + 0.43 * pull + 0.19 * active);
    const tail = tag(
      'tail',
      coat('M516 14 Q611 -1 650 -68 C692 -134 682 -176 704 -154 Q725 -120 682 -34 Q630 55 529 75Z', '@silk') +
        shine('M597 0Q677 -63 694 -142Q684 -59 597 0Z'),
      R(24 * swing, 530, 30),
    );
    const s = 227 + x * 0.76,
      h = 52 + y * 0.79;
    // Far elbow follows the chest. The far stifle stays folded below the flank.
    const farFore =
      coat(
        `M${s - 131} ${h + 13} Q${s - 103} ${h + 69} 79 183 Q70 193 66 214 ${farFrontPaw.outline} C105 223 106 214 113 205 Q${s - 22} ${h + 92} ${s - 39} ${h + 13}Z`,
        '@warm',
      ) + farFrontPaw.toes;
    const farRear =
      coat(
        `M425 51 C398 74 383 111 402 135 Q414 151 453 179 Q453 199 438 210 ${farBackPaw.outline} C471 219 490 190 492 172 Q494 164 486 148 Q480 121 519 69Z`,
        '@warm',
      ) + farBackPaw.toes;
    const withers = s + 48,
      crest = -75 + 0.22 * y;
    const belly = `Q464 129 412 134 C342 135 ${s - 134} ${h + 217} ${s - 108} ${h - 77}`;
    const torso =
      coat(
        `M${s - 108} ${h - 77} Q${s - 64} ${crest + 8} ${withers} ${crest} Q361 ${crest - 6} 446 -100 Q586 -140 604 19 Q620 124 548 176 ${belly}Z`,
        '@satin',
      ) +
      shine(`M${withers + 14} ${crest + 6} Q398 -74 467 -94 Q523 -108 564 -66 Q487 -102 407 -66Z`, 0.48) +
      deep(`M548 176 ${belly} Q${s - 86} ${h + 94} 364 109 Q488 83 548 176Z`, 0.51);
    const rear =
      coat(
        `M593 -4C556 -67 474 -55 457 7 C439 79 462 139 523 169 C560 187 590 184 602 198 Q608 207 606 225 ${backPaw.outline} C646 236 643 216 651 188 Q658 166 645 154 C631 133 600 123 591 96 Q611 32 593 -4Z`,
        '@velvet',
      ) +
      backPaw.toes +
      shine('M461 46Q451 -41 534 -33Q471 -22 461 46Z');
    const fore =
      coat(
        `M${s - 28} ${h + 6} C${s - 26} ${h + 83} 195 170 184 214 L176 236 ${frontPaw.outline} C219 250 217 229 232 214 C250 196 ${s + 43} ${h + 112 - y * 0.35} ${s + 63} ${h + 90 - y * 0.34} Q${s + 107} ${h + 45} ${s + 70} ${h + 3}`,
        '@fur',
      ) +
      frontPaw.toes +
      shine(`M${s - 14} ${h + 31} Q${s - 6} ${h + 74} 190 215 Q${s + 12} ${h + 82} ${s - 14} ${h + 31}`);
    // The upper band disappears into the ruff behind the ear. Draw only
    // the underside, in portrait coordinates, tucked closer as Percy braces.
    const tuck = 1 - 0.14 * pull;
    const collar = tag(
      'collar',
      g(
        S(1, tuck),
        coat('M-96 -81 Q-60 -4 22 -8 Q26 19 18 33 C-45 42 -100 4 -111 -53Z', '@orange', 6) +
          q('M-104 -42 Q-87 6 -34 21 Q-85 13 -104 -42Z', '#ffda74'),
      ) +
        tag(
          'collar-tag',
          e(0, 0, 7, 12, none, dark, 7) +
            e(0, 0, 7, 12, none, '#ffdb87', 3) +
            e(0, 25, 17, 18, '#ffb538', dark, 5) +
            q('M12 26 Q10 8 -7 14 Q4 13 12 26', '#fff0b1'),
          T(-26, 29 * tuck) + R(a * 0.8),
        ),
      T(208, 254),
    );
    const blink = max(0, 1 - abs(((t + 0.4) % 4.1) - 2.2) * 10);
    const head = g(
      T(x, y) + R(a) + S(-1, 1) + T(-320, -188),
      collar +
        portrait({
          blink,
          look: 0.94,
          down: 0.6 + tilt + pull * 0.3,
          open: 0.43,
          ear: 4 + pull * 8 + 2 * sin(phase),
          joy: 0,
          prop: rope('M285 205L332 186'),
        }),
    );
    return {
      x: x - 8,
      y: y + 1,
      body:
        e(340, 276, 339, 34, '#6c914c', none, 0, 0.28) +
        tail +
        farFore +
        farRear +
        torso +
        rear +
        fore,
      head,
    };
  }
  return { dog, defs: defs + extra };
})();
