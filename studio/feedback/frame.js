// Freeze one local mockup, including its current layout. The editor and export
// both draw over these same pixels, even if the live page reflows afterwards.
export function png(canvas) {
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(Error('No image'))));
}

function styles(node, pseudo) {
  const css = getComputedStyle(node, pseudo);
  if (pseudo && ['none', 'normal'].includes(css.content)) return '';
  return Array.from(css, key => key + ':' + css.getPropertyValue(key) + ';').join('') +
    'animation:none;transition:none;';
}

export async function snapshot(target) {
  if (target instanceof HTMLCanvasElement) return png(target);
  // A newly pinned drawing can still have zero height on the first click.
  const images = target instanceof HTMLImageElement ? [target] : [...target.querySelectorAll('img')];
  const loading = images.filter(image => !image.complete && image.getClientRects().length);
  if (loading.length) await Promise.all(loading.map(image => image.decode()));
  const { width, height } = target.getBoundingClientRect();
  if (!width || !height) throw Error('Empty target');
  const root = document.createElement('div');
  const rules = document.createElement('style');
  let sequence = 0;
  function freeze(node) {
    if (getComputedStyle(node).display === 'none') return '';
    if (node.matches('iframe,video,input[type=password]')) throw Error('Unsupported capture');
    // Keep local SVG paint references intact. Rasterize local images and
    // canvases so the detached drawing never needs external resources.
    const svg = node instanceof SVGElement;
    let copy = node.cloneNode(svg);
    if (node instanceof HTMLCanvasElement || node instanceof HTMLImageElement) {
      copy = new Image();
      if (node instanceof HTMLCanvasElement) copy.src = node.toDataURL();
      else if (node.src.startsWith('data:')) copy.src = node.src;
      else {
        const bitmap = document.createElement('canvas');
        bitmap.width = node.naturalWidth;
        bitmap.height = node.naturalHeight;
        bitmap.getContext('2d').drawImage(node, 0, 0);
        copy.src = bitmap.toDataURL();
      }
    }
    copy.style.cssText = styles(node);
    if (svg) return copy;
    for (const pseudo of ['::before', '::after']) {
      const css = styles(node, pseudo);
      if (!css) continue;
      copy.dataset.still ??= String(++sequence);
      rules.textContent += '[data-still="' + copy.dataset.still + '"]' + pseudo + '{' + css + '}';
    }
    if (node instanceof HTMLInputElement) {
      copy.setAttribute('value', node.value);
      copy.toggleAttribute('checked', node.checked);
    }
    if (node instanceof HTMLTextAreaElement) copy.textContent = node.value;
    else for (const child of node.childNodes)
      copy.append(child instanceof Element ? freeze(child) : child.cloneNode());
    if (node instanceof HTMLSelectElement)
      Array.from(copy.options).forEach((option, i) => option.toggleAttribute('selected', node.options[i].selected));
    return copy;
  }

  const copy = freeze(target);
  Object.assign(copy.style, { position: 'relative', margin: 0, inset: 'auto' });
  root.append(rules, copy);
  const canvas = document.createElement('canvas');
  const scale = Math.min(2, 2000 / Math.max(width, height));
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const html = new XMLSerializer().serializeToString(root);
  const image = new Image();
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${canvas.width}" height="${canvas.height}" viewBox="0 0 ${width} ${height}"><foreignObject width="100%" height="100%">${html}</foreignObject></svg>`);
  await image.decode();
  canvas.getContext('2d').drawImage(image, 0, 0);
  return png(canvas);
}

export function paint(canvas, image, marks) {
  const ctx = canvas.getContext('2d');
  const { width, height } = image;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(image, 0, 0);
  const unit = Math.max(2, Math.min(width, height) / 100);
  ctx.lineJoin = ctx.lineCap = 'round';
  for (const { tool, points } of marks) {
    const [[x, y], ...rest] = points.map(([u, v]) => [u * width, v * height]);
    ctx.beginPath();
    if (!rest.length) ctx.arc(x, y, 3 * unit, 0, 2 * Math.PI);
    else {
      ctx.moveTo(x, y);
      for (const point of rest) ctx.lineTo(...point);
      if (tool === 'arrow') {
        const [endX, endY] = rest.at(-1);
        const angle = Math.atan2(endY - y, endX - x);
        const head = Math.min(3 * unit, Math.hypot(endY - y, endX - x) * .65);
        for (const a of [angle + .53, angle - .53]) {
          ctx.moveTo(endX, endY);
          ctx.lineTo(endX - head * Math.cos(a), endY - head * Math.sin(a));
        }
      }
    }
    ctx.lineWidth = unit * 1.2;
    ctx.strokeStyle = 'white';
    ctx.stroke();
    ctx.lineWidth = unit * .72;
    ctx.strokeStyle = '#dc174e';
    ctx.stroke();
  }
}

// Store fractions of the original picture. A tap circles one point.
export function point({ clientX, clientY }, { left, top, width, height }) {
  const fraction = n => Math.round(10000 * Math.max(0, Math.min(1, n))) / 10000;
  return [fraction((clientX - left) / width), fraction((clientY - top) / height)];
}
