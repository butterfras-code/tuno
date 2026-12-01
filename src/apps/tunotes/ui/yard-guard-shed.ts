// The low front sill sits on stone piers. Keep the bay between them open to the lawn.
export function createShed() {
  const footprint = new Path2D('M7 212 L61 220 Q72 225 64 230 Q53 237 40 240 Q69 238 82 228 L97 220 L127 219 L173 202 L120 192 Z');
  const underfloor = new Path2D('M8 180 L122 189 L172 173 L172 187 L123 207 L8 197 Z');
  const sideWall = new Path2D('M120 88 L170 70 L170 173 L120 191 Z');
  const sideBoards = new Path2D('M133 85 v99 M146 79 v100 M160 74 v100');
  const gable = new Path2D('M8 85 L23 39 L63 15 L105 45 L121 92 V190 L8 182 Z');
  const roofUpper = new Path2D('M61 12 L113 1 L155 28 L105 47 Z');
  const roofLower = new Path2D('M105 47 L155 28 L176 71 L122 93 Z');
  const roofSeams = new Path2D('M77 9 L119 42 L137 87 M98 5 L141 34 L160 79');
  const fascia = new Path2D('M2 88 L18 37 L61 10 L108 43 L126 92 L120 96 L102 48 L62 20 L26 42 L9 89 Z');
  const siding = new Path2D('M16 91 V179 M29 55 V91 M43 39 V91 M58 29 V92 M74 40 V93 M90 52 V94 M105 71 V95 M115 99 V188');
  const braces = new Path2D('M24 111 h6 l30 56 v11 h-4 l-32 -58 Z M68 169 l31 -54 h5 v9 l-32 55 h-4 Z');
  const vent = new Path2D('M53 62 Q53 53 64 53 Q74 53 74 63 V75 H53 Z');
  const ventSlats = new Path2D('M54 62 h19 M54 67 h19 M54 72 h19');
  const stone = new Path2D('M12 192 L27 193 L26 212 L11 211 Z M108 198 L124 199 L125 219 L108 218 Z M158 181 L169 178 L169 202 L157 206 Z');
  const stoneSide = new Path2D('M27 193 l5 -2 v18 l-6 3 Z M124 199 l6 -3 v20 l-5 3 Z');
  return function drawShed(c: CanvasRenderingContext2D, winter: boolean) {
    c.save();
    c.translate(822, 243);
    c.fillStyle = winter ? '#9fafaa' : '#788260';
    c.fill(footprint);
    c.fillStyle = winter ? '#58645e' : '#596349';
    c.beginPath();
    c.ellipse(89, 208, 66, 7, -0.045, 0, 2 * Math.PI);
    c.fill();
    c.fillStyle = '#8e887b';
    c.fill(stone);
    c.fillStyle = '#625e55';
    c.fill(stoneSide);
    c.fillStyle = '#493e35';
    c.fill(underfloor);
    c.fillStyle = winter ? '#775951' : '#875e50';
    c.fill(sideWall);
    c.strokeStyle = '#705247';
    c.lineWidth = 1.3;
    c.stroke(sideBoards);
    c.fillStyle = winter ? '#a17266' : '#ad7965';
    c.fill(gable);
    c.strokeStyle = '#946451';
    c.stroke(siding);
    c.fillStyle = '#594c45';
    c.fill(vent);
    c.strokeStyle = '#b08a73';
    c.lineWidth = 1.6;
    c.stroke(ventSlats);

    c.fillStyle = winter ? '#849392' : '#788386';
    c.fill(roofUpper);
    c.fillStyle = winter ? '#68797a' : '#5b6c70';
    c.fill(roofLower);
    c.strokeStyle = winter ? '#a0adab' : '#8d9998';
    c.stroke(roofSeams);
    c.fillStyle = winter ? '#d8d7c8' : '#cbb99c';
    c.fill(fascia);

    // Work in the plane of the front wall for the trim and door joinery.
    c.transform(1, 0.07, 0, 1, 0, 0);
    c.fillStyle = '#ceba9a';
    c.fillRect(18, 89, 92, 93);
    c.fillStyle = '#53453d';
    c.fillRect(22, 95, 84, 86);
    c.fillStyle = winter ? '#9d695c' : '#a86e59';
    c.fillRect(23, 96, 40, 83);
    c.fillStyle = winter ? '#946357' : '#99634f';
    c.fillRect(66, 96, 38, 83);
    c.fillStyle = '#845949';
    for (const x of [32, 43, 54, 76, 86, 96]) c.fillRect(x, 97, 1, 81);
    c.fillStyle = '#c5a684';
    c.fill(braces);
    c.fillRect(23, 103, 40, 5);
    c.fillRect(66, 103, 38, 5);
    c.fillStyle = '#544b41';
    for (const y of [108, 165]) {
      c.fillRect(20, y, 13, 2.5);
      c.fillRect(95, y, 13, 2.5);
    }
    c.fillRect(59, 134, 2.5, 8);
    c.fillRect(68, 134, 2.5, 8);
    c.fillStyle = '#88705b';
    c.fillRect(7, 181, 114, 5);
    c.restore();
  };
}
