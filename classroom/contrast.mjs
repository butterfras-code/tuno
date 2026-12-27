// Text contrast against painted pixels. CSS alone can't tell what sits behind a word on the seasonal canvas.
/** Visible words below WCAG AA: 4.5 to 1, or 3 to 1 at 24px (18.66px bold). Disabled controls are exempt. */
export async function lowContrastText(page) {
  await page.evaluate(() => document.fonts.ready);
  // The words and the picture must describe one layout, so measure again if the page moved in between.
  for (let attempt = 0; attempt < 10; attempt++) {
    const words = await wordsOnView(page), shot = await withoutText(page), after = await wordsOnView(page);
    if (JSON.stringify(words.map(word => word.boxes)) === JSON.stringify(after.map(word => word.boxes))) return measure(page, words, shot);
    await page.waitForTimeout(200);
  }
  throw Error('The page never settled');
}

function wordsOnView(page) {
  return page.evaluate(() => {
    const top = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body;
    // Text for screen readers is clipped away, and lists scroll inside their own.
    const clip = (node, r) => {
      for (let at = node; at && at !== document.body; at = at.parentElement) {
        const css = getComputedStyle(at);
        if (css.clipPath === 'inset(50%)') return { x: 0, y: 0, right: 0, bottom: 0 };
        if (css.overflowX === 'visible' && css.overflowY === 'visible') continue;
        const box = at.getBoundingClientRect();
        r = { x: Math.max(r.x, box.x), y: Math.max(r.y, box.y), right: Math.min(r.right, box.right), bottom: Math.min(r.bottom, box.bottom) };
      }
      return r;
    };
    const walker = document.createTreeWalker(top, NodeFilter.SHOW_TEXT), found = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent.trim(), parent = node.parentElement;
      if (!text || parent.closest('svg, :disabled, [aria-disabled=true], script, style, noscript, option')) continue;
      if (!parent.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const css = getComputedStyle(parent), range = document.createRange();
      range.selectNodeContents(node);
      const px = parseFloat(css.fontSize), large = px >= 24 || px >= 18.66 && Number(css.fontWeight) >= 700;
      const boxes = [...range.getClientRects()].map(r => ({ x: Math.max(0, r.x), y: Math.max(0, r.y), right: Math.min(innerWidth, r.right), bottom: Math.min(innerHeight, r.bottom) }))
        .map(r => clip(parent, r)).filter(r => r.right - r.x > 2 && r.bottom - r.y > 2)
        // Leave out words partly under something else: only one of the two is on view.
        .filter(r => [[.02, .1], [.98, .1], [.5, .5], [.02, .9], [.98, .9]].every(([x, y]) => {
          const hit = document.elementFromPoint(r.x + (r.right - r.x) * x, r.y + (r.bottom - r.y) * y);
          return hit && (parent.contains(hit) || hit.contains(parent));
        }));
      if (!boxes.length) continue;
      const stroke = parseFloat(css.webkitTextStrokeWidth) >= 2 ? css.webkitTextStrokeColor : null;
      found.push({ text: text.slice(0, 50), color: css.webkitTextFillColor || css.color, stroke, needs: large ? 3 : 4.5, boxes, where: `${parent.tagName.toLowerCase()}.${parent.className}` });
    }
    return found;
  });
}

async function withoutText(page) {
  const hide = await page.addStyleTag({ content: '*,*::before,*::after{color:transparent!important;-webkit-text-fill-color:transparent!important;-webkit-text-stroke-color:transparent!important;text-shadow:none!important;transition:none!important;animation-play-state:paused!important}' });
  const shot = await page.screenshot({ scale: 'css' });
  await hide.evaluate(node => node.remove());
  return shot;
}

async function measure(page, words, shot) {
  const measured = await page.evaluate(async ({ png, words }) => {
    const bytes = Uint8Array.from(atob(png), c => c.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const canvas = new OffscreenCanvas(image.width, image.height), c = canvas.getContext('2d', { willReadFrequently: true });
    const swatch = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
    c.drawImage(image, 0, 0);
    const light = ([r, g, b]) => { const [x, y, z] = [r, g, b].map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * x + .7152 * y + .0722 * z; };
    const parse = (color, under) => { swatch.fillStyle = `rgb(${under})`; swatch.fillRect(0, 0, 1, 1); swatch.fillStyle = color; swatch.fillRect(0, 0, 1, 1); return [...swatch.getImageData(0, 0, 1, 1).data.slice(0, 3)]; };
    const ratio = (a, b) => { const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x); return (hi + .05) / (lo + .05); };
    return words.map(word => {
      const samples = [];
      for (const box of word.boxes) {
        // A line box is taller than its letters, and can reach the border of a small key.
        const lead = (box.bottom - box.y) * .15;
        const x = Math.floor(box.x), y = Math.floor(box.y + lead), w = Math.min(image.width, Math.ceil(box.right)) - x, h = Math.min(image.height, Math.ceil(box.bottom - lead)) - y;
        if (w < 1 || h < 1) continue;
        const { data } = c.getImageData(x, y, w, h);
        for (let i = 0; i < data.length; i += 4 * 3) { const under = [data[i], data[i + 1], data[i + 2]]; samples.push({ under, ratio: ratio(parse(word.color, under), word.stroke ? parse(word.stroke, under) : under) }); }
      }
      samples.sort((a, b) => a.ratio - b.ratio);
      // The tenth percentile ignores a stray edge pixel and still catches a word that is half on dark paint.
      const worst = samples[Math.floor(samples.length / 10)];
      return { ...word, boxes: undefined, ratio: Math.floor(worst.ratio * 100) / 100, behind: `rgb(${worst.under.join(', ')})` };
    });
  }, { png: shot.toString('base64'), words });
  return { checked: measured.length, low: measured.filter(word => word.ratio < word.needs) };
}
