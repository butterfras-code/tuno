// Hand-drawn silhouettes in the yard's 1000 × 540 design space.
export function createYardTrees() {
  const pecanWood = new Path2D(
    'M214 460 Q228 454 230 429 Q232 407 230 371 Q228 352 211 335 L179 301 L158 290 Q188 297 209 317 L238 340 ' +
    'Q249 321 255 291 L267 252 Q269 278 263 300 L282 279 L300 271 Q278 288 264 311 ' +
    'Q249 341 247 363 Q246 401 249 442 Q250 455 260 460 L242 458 L230 462 L231 458 Z',
  );
  const pecanCrown = new Path2D(
    'M109 278 Q97 260 115 250 Q105 235 128 225 Q127 209 154 209 Q158 191 185 198 ' +
    'Q203 177 227 189 Q246 175 268 191 Q290 181 301 199 Q330 194 337 216 ' +
    'Q365 219 357 240 Q380 253 358 268 Q352 282 327 279 Q317 300 291 292 ' +
    'Q276 307 254 295 Q234 313 211 300 Q191 319 172 302 Q145 311 135 290 Q111 294 109 278 Z',
  );
  // A pecan spray has paired, tapered leaflets along one bending stem.
  const spray = new Path2D(
    'M0 0 Q17 -1 36 -15 Q32 -5 24 -4 Q29 -3 32 -3 Q23 3 17 0 ' +
    'Q13 7 5 8 L11 2 Q5 3 0 0 M12 0 Q12 -8 21 -13 Q20 -5 12 0 ' +
    'M23 -5 Q23 -13 31 -18 Q30 -10 23 -5 Z',
  );
  const pine = new Path2D(
    'M804 143 Q805 170 825 187 L814 185 Q825 206 844 216 L825 213 ' +
    'Q840 235 859 243 Q850 246 836 241 Q849 263 874 276 L851 272 ' +
    'Q868 297 891 305 Q871 308 852 301 Q870 324 898 335 ' +
    'Q875 340 855 330 L861 339 Q835 340 810 328 Q792 345 762 344 L768 337 ' +
    'Q740 347 715 341 Q744 326 757 304 Q739 314 722 310 Q750 291 762 271 ' +
    'Q751 277 736 275 Q758 261 774 238 Q758 244 750 241 Q772 225 784 205 ' +
    'L769 210 Q788 191 793 179 L785 182 Q798 164 804 143 Z',
  );
  const oakWood = new Path2D(
    'M497 475 Q537 462 543 432 C550 377 541 313 548 263 Q550 221 526 184 ' +
    'Q490 136 423 105 Q366 82 281 77 Q194 74 103 54 Q200 65 292 63 ' +
    'Q414 62 494 107 L474 80 L435 51 Q487 66 512 91 L557 137 ' +
    'Q578 151 599 114 Q627 77 686 54 L746 34 Q709 57 688 74 ' +
    'Q748 64 821 78 L916 76 Q839 92 772 85 Q704 85 654 106 ' +
    'Q610 141 600 189 C579 257 594 300 587 365 Q579 443 602 460 ' +
    'L635 473 Q606 470 580 466 L566 479 L558 469 Q534 475 497 475 Z',
  );
  const oakCrown = new Path2D(
    'M-12 -12 H1012 V41 Q990 60 966 52 Q945 73 920 60 Q888 85 861 68 ' +
    'Q840 80 819 66 Q791 84 770 70 Q741 77 728 65 Q703 79 677 71 ' +
    'Q648 95 623 86 Q605 108 580 100 Q548 116 521 96 Q490 105 467 83 ' +
    'Q440 95 422 79 Q391 89 372 71 Q346 83 321 68 Q288 81 263 67 ' +
    'Q235 83 207 67 Q179 77 158 60 Q126 72 108 54 Q79 65 60 48 Q26 62 -12 44 Z',
  );
  const oakLight = new Path2D(
    'M-8 -4 H325 Q301 15 278 9 Q266 27 239 21 Q218 43 191 32 Q165 48 144 33 ' +
    'Q122 40 105 25 Q83 35 64 20 Q31 30 -8 13 Z ' +
    'M363 -5 H692 Q675 15 652 11 Q632 32 610 25 Q586 48 555 37 Q531 53 506 37 ' +
    'Q480 48 460 27 Q426 35 411 16 Q384 20 363 -5 Z M762 -4 H1012 V14 ' +
    'Q982 31 961 17 Q939 36 911 25 Q886 45 865 31 Q837 38 815 19 Q783 23 762 -4 Z',
  );

  const pineHighlights = new Path2D(
    'M800 173 Q796 193 778 205 Q795 201 803 190 Z M791 219 Q785 238 761 253 Q786 246 799 231 Z ' +
    'M784 265 Q768 290 741 304 Q772 297 789 277 Z M778 309 Q764 328 740 338 Q773 331 787 316 Z',
  );
  const oakBark = new Path2D(
    'M534 462 Q561 444 557 405 Q552 357 560 321 Q557 373 564 407 Q566 446 551 457 Z ' +
    'M559 289 Q568 252 559 212 Q556 188 535 162 Q568 186 571 219 Q574 249 559 289 Z ' +
    'M589 164 Q604 127 635 106 Q608 132 596 168 Z',
  );

  function drawDistant(c: CanvasRenderingContext2D, winter: boolean) {
    c.fillStyle = winter ? '#b1c6bf' : '#6e996b';
    c.beginPath();
    c.ellipse(238, 460, 30, 3.5, 0, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.ellipse(804, 457, 15, 2.5, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = winter ? '#827c72' : '#93806b';
    c.fill(pecanWood);
    c.fillRect(798, 322, 11, 135);
    c.fillStyle = winter ? '#617f79' : '#789381';
    c.fill(pine);
    c.fillStyle = winter ? '#8ba69b' : '#91aa96';
    c.fill(pineHighlights);
    c.fillStyle = winter ? '#81988b' : '#8ca477';
    c.fill(pecanCrown);
    c.fillStyle = winter ? '#a4b7a9' : '#afbc8c';
    for (const [x, y, angle] of pecanSprays) {
      c.save();
      c.translate(x, y);
      c.rotate(angle);
      c.fill(spray);
      c.restore();
    }

    // The family chain lies across the saddle, with its last link turned over.
    c.lineWidth = 1.7;
    c.strokeStyle = winter ? '#a9a598' : '#68675e';
    for (const [x, y, angle] of chainLinks) {
      c.beginPath();
      c.ellipse(x, y, 3.5, 1.8, angle, 0, Math.PI * 2);
      c.stroke();
    }
  }

  function drawOak(c: CanvasRenderingContext2D, extraSky: number, winter: boolean, sway: number) {
    c.save();
    c.translate(0, extraSky);
    c.fillStyle = winter ? '#a9bfb8' : '#62875e';
    c.beginPath();
    c.ellipse(567, 471, 71, 5, -0.02, 0, Math.PI * 2);
    c.fill();
    c.restore();
    c.save();
    // Keep the crown at squirrel height and plant the roots in the near lawn.
    c.translate(0, 76);
    c.scale(1, 1 + extraSky / (471 - 76));
    c.translate(0, -76);
    c.fillStyle = winter ? '#73695d' : '#80684e';
    c.fill(oakWood);
    c.fillStyle = winter ? '#8f8170' : '#9d8262';
    c.fill(oakBark);
    c.restore();
    c.save();
    c.translate(sway, 0);
    c.fillStyle = winter ? '#3f665a' : '#42734d';
    c.fill(oakCrown);
    c.fillStyle = winter ? '#597e6f' : '#609362';
    c.fill(oakLight);
    c.restore();
  }
  return { drawDistant, drawOak };
}

const pecanSprays = [[110, 260, -0.5], [134, 242, -0.35], [152, 225, 0.2], [191, 216, 0.1],
  [248, 206, 0.15], [277, 216, 0.6], [311, 239, 0.9], [163, 281, -0.25], [207, 269, 0.15]] as const;
const chainLinks = [[224, 332, 0.6], [228, 335, 0.55], [233, 338, 0.35], [238, 339, 0],
  [243, 337, -0.6], [246, 334, -0.95]] as const;
