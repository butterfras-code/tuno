import assert from 'node:assert/strict';

// Use the same browser's lossless PNG decoder. Never compare compression or metadata.
export async function comparePixels(page, before, after) {
  const result = await page.evaluate(async images => {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const [a, b] = await Promise.all(images.map(async data => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + data;
      await img.decode();
      canvas.width = img.width;
      canvas.height = img.height;
      context.drawImage(img, 0, 0);
      return context.getImageData(0, 0, img.width, img.height);
    }));
    if (a.width !== b.width || a.height !== b.height) {
      return { sizeChanged: true, before: [a.width, a.height], after: [b.width, b.height] };
    }
    const left = new Uint32Array(a.data.buffer);
    const right = new Uint32Array(b.data.buffer);
    let changed = 0;
    for (let i = 0; i < left.length; i++) {
      if (left[i] === right[i]) {
        a.data[i * 4 + 3] = 55;
      } else {
        changed++;
        a.data.set([255, 0, 105, 255], i * 4);
      }
    }
    if (!changed) return { changed };
    context.putImageData(a, 0, 0);
    return { changed, diff: canvas.toDataURL().split(',')[1] };
  }, [before.toString('base64'), after.toString('base64')]);
  if (result.diff) result.diff = Buffer.from(result.diff, 'base64');
  return result;
}

export async function checkComparator(page) {
  const pair = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 2;
    const ctx = canvas.getContext('2d');
    ctx.fillRect(0, 0, 2, 2);
    const first = canvas.toDataURL();
    ctx.fillStyle = '#010000';
    ctx.fillRect(1, 1, 1, 1);
    return [first, canvas.toDataURL()];
  });
  const [a, b] = pair.map(data => Buffer.from(data.split(',')[1], 'base64'));
  assert.equal((await comparePixels(page, a, a)).changed, 0);
  assert.equal((await comparePixels(page, a, b)).changed, 1);
}
