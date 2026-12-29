import { portrait } from '../../src/official/shared/ui/buddies.ts';
import { squirrels } from '../../src/official/shared/ui/squirrels/index.js';
import { buddies } from '../../src/shared/theme/buddy.ts';
import { el } from '../../src/shared/ui/components.ts';

export const galleryNames = {
  lineup: 'The lineup', portraits: 'Picker portraits', sizes: 'Actual sizes',
  styles: 'Both styles', studies: 'Early studies', model: 'Turnaround',
};
export const svgImage = source => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(source);

export function drawGallery(host, kind, options) {
  host.replaceChildren();
  host.dataset.galleryKind = kind;
  function show(src, title, size) {
    const figure = el('figure');
    const image = el('img');
    image.alt = '';
    if (size) image.style.width = size + 'px';
    image.src = src;
    figure.append(image, el('figcaption', '', title));
    host.append(figure);
  }
  const picture = overrides => svgImage(squirrels({ ...options, construction: false, ink: false, still: true, ...overrides }));
  switch (kind) {
    case 'lineup':
    case 'portraits': {
      const picker = kind === 'portraits';
      for (const id of buddies) show(portrait(id, picker), id);
      break;
    }
    case 'sizes':
      for (const size of [32, 48, 64, 96, 128, 160]) {
        show(picture({ crop: size <= 64 ? 'icon' : 'portrait' }), size + ' px', size);
      }
      break;
    case 'styles':
      show(picture({ family: 'storybook' }), 'Storybook');
      show(picture({ family: 'classic' }), 'Classic');
      break;
    case 'studies':
      if (!LOCAL_STUDIES) return;
      show('./study-a.png', 'A · Shoulder to shoulder');
      show('./study-b.png', 'B · In cahoots');
      for (const id of buddies) if (id !== 'Squirrels') show(portrait(id), id);
      break;
    case 'model':
      for (const [act, label] of [['front', 'Front'], ['threeQuarter', 'Three-quarter'], ['profile', 'Profile']]) {
        show(picture({ act, time: 1800, still: true, crop: 'full' }), label);
      }
  }
}
