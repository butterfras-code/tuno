import assert from 'node:assert/strict';

// The Tuner and Show & Tail draw the same stage, so their checks read it the same way.

/** Everything in cents from the note's center, read from the drawn ticks alone. */
export const measure = page => page.evaluate(() => {
  const stage = document.querySelector('.tuner-stage'), dial = stage.dataset.view === 'dial';
  const point = (path, at) => { const p = path.getPointAtLength(at * path.getTotalLength()); return new DOMPoint(p.x, p.y).matrixTransform(path.getScreenCTM()); };
  // The needle is a tapered, closed path. Halfway around its perimeter
  // is on one edge. Read the tip's center before applying the rotation.
  const tip = path => {
    const { x, y, width } = path.getBBox();
    return new DOMPoint(x + width / 2, y).matrixTransform(path.getScreenCTM());
  };
  const tick = cents => { const path = stage.querySelector(`.tuner-tick[data-cents="${cents}"]`), a = point(path, 0), b = point(path, 1); return { a, b }; };
  let read;
  if (dial) {
    // The two outer ticks point at the dial's center, so an angle between them is a number of cents.
    const [l, r] = [tick(-50), tick(50)], cross = (p, q) => p.x * q.y - p.y * q.x;
    const d1 = { x: l.b.x - l.a.x, y: l.b.y - l.a.y }, d2 = { x: r.b.x - r.a.x, y: r.b.y - r.a.y };
    const t = cross({ x: r.a.x - l.a.x, y: r.a.y - l.a.y }, d2) / cross(d1, d2), center = { x: l.a.x + d1.x * t, y: l.a.y + d1.y * t };
    const angle = p => Math.atan2(p.x - center.x, center.y - p.y), edge = angle(r.b);
    read = p => angle(p) / edge * 50;
  } else {
    const top = tick(50).a.y, bottom = tick(-50).a.y;
    read = p => 50 - (p.y - top) / (bottom - top) * 100;
  }
  const middle = node => { const box = node.getBoundingClientRect(); return { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 }; };
  const band = name => {
    const node = stage.querySelector(name);
    if (dial) return [read(point(node, 0)), read(point(node, 1))];
    const box = node.getBoundingClientRect();
    return [read({ y: box.bottom }), read({ y: box.top })];
  };
  const visible = node => node && node.getBoundingClientRect().width > 0;
  const mark = stage.querySelector(dial ? '.tuner-coin-group .tuner-coin' : '.tuner-nose');
  return {
    // With no pitch the stage hides its marker, so the other numbers mean nothing until it is drawn again.
    drawn: Boolean(visible(mark)), shown: document.querySelector('.pitch-cents').textContent, tuned: stage.dataset.tuned,
    pitch: read(middle(mark)),
    needle: dial ? read(tip(stage.querySelector('.tuner-needle'))) : null,
    enter: band(dial ? '.tuner-enter' : '.tuner-walk'), stay: band(dial ? '.tuner-stay' : '.tuner-walk-edge'),
    target: read(middle(stage.querySelector('.tuner-plate'))),
    check: visible(stage.querySelector('.tuner-coin-check')), words: document.querySelector('.pitch-unit').textContent,
  };
});
/**
 * One reading taken while a pitch is on screen and has stopped moving. A busy computer can starve a check's
 * microphone for a moment. A marker that stays away or shows other cents still fails, and so does one drawn in the wrong place.
 */
export async function steady(page, cents, label, timeout = 8000) {
  const end = Date.now() + timeout;
  for (let last; ;) {
    // Exactly on a moved target, the stage says so in words, without a number.
    const seen = await measure(page), on = seen.words === 'On target', number = on ? 0 : Number(seen.shown.replace(/[+−]/, ''));
    const reads = seen.drawn && (on || seen.shown !== '') && Math.abs(number - Math.abs(cents)) <= 1;
    if (reads && last && Math.abs(seen.pitch - last.pitch) <= .3) return seen;
    assert.ok(Date.now() < end, `${label}: no steady pitch, marker ${seen.drawn ? 'drawn' : 'hidden'}, reads "${seen.shown}", not ${Math.abs(cents)}`);
    last = reads ? seen : undefined;
    await page.waitForTimeout(30);
  }
}
export const near = (actual, expected, by, message) => assert.ok(Math.abs(actual - expected) <= by, `${message}: ${actual.toFixed(2)}, not ${expected}`);

/** Words, scale and controls stay on the stage, apart from each other and within reach. */
export const fit = (page, label) => page.evaluate(label => {
  const problems = [], stage = document.querySelector('.tuner-stage').getBoundingClientRect();
  const box = node => node.getBoundingClientRect(), shown = node => node && !node.closest('[hidden]') && box(node).width > 0;
  const words = ['.pitch-note', '.pitch-cents', '.pitch-unit', '.pitch-feedback'].map(name => document.querySelector(name)).filter(node => shown(node) && node.textContent);
  const range = node => { const r = document.createRange(); r.selectNodeContents(node); return r.getBoundingClientRect(); };
  const hit = (a, b, slack = 1) => a.left < b.right - slack && b.left < a.right - slack && a.top < b.bottom - slack && b.top < a.bottom - slack;
  for (const word of words) {
    const r = range(word);
    if (r.left < stage.left || r.right > stage.right) problems.push(`${word.className} leaves the stage`);
    if (r.right > innerWidth || r.left < 0) problems.push(`${word.className} leaves the screen`);
  }
  const scale = [...document.querySelectorAll('.tuner-rim,.tuner-frame')].map(box)[0];
  const extras = ['.wake-uno-button', '.tuner-mic', '.tuner-reset', '.tuner-stop', '.hold-caption'].map(name => document.querySelector(name)).filter(shown);
  for (const node of extras) if (hit(box(node), scale, 6) && scale.width < stage.width * .8) problems.push(`${node.className} covers the scale`);
  for (const word of words) for (const node of extras) if (hit(range(word), box(node), 6)) problems.push(`${node.className} covers ${word.className}`);
  for (const [i, a] of extras.entries()) for (const b of extras.slice(i + 1)) if (hit(box(a), box(b))) problems.push(`${a.className} covers ${b.className}`);
  const options = [...document.querySelectorAll('.tuner-options button, .tuner-options select')].filter(shown);
  for (const button of options) if (button.scrollWidth > button.clientWidth + 1) problems.push(`${button.ariaLabel || button.textContent} is cut off`);
  if (document.documentElement.scrollWidth > innerWidth) problems.push('sideways scrolling');
  return problems.map(problem => `${label}: ${problem}`);
}, label);
