import { readFile } from 'node:fs/promises';
import type { InstallApp, InstallBrand } from '../src/shared/brand/install.ts';

const sizes = [192, 512] as const;

// Routes and installed-app IDs stay stable when the artwork changes.
export async function installResources(app: InstallApp, description: string, brand: InstallBrand) {
  const root = app === 'tuno';
  const identity = brand.apps[app];
  const manifest = JSON.stringify({
    id: root ? '/' : './', name: identity.title, short_name: identity.name,
    start_url: root ? '/tune/' : './', scope: root ? '/' : './', display: 'standalone',
    background_color: '#f4efe7', theme_color: '#f4efe7',
    description,
    icons: sizes.map(size => ({
      src: `${root ? '/tune/' : './'}icon-${size}.png`,
      sizes: `${size}x${size}`, type: 'image/png', purpose: 'any',
    })),
  }, null, 2);
  const icons = Object.fromEntries(await Promise.all(sizes.map(async size => [
    `icon-${size}.png`, await readFile(brand.icons[size]),
  ])));
  return { manifest, icons };
}
