import artwork from '../src/shared/brand/artwork.json' with { type: 'json' };
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { communityInstall, officialInstall } from '../src/shared/brand/install.ts';
import { communityNames, officialNames } from '../src/shared/brand/names.ts';

export const community = process.argv.includes('--community');
export const install = community ? communityInstall : officialInstall;
export const names = community ? communityNames : officialNames;
export const brandDefines = { COMMUNITY_BUILD: String(community) };

const src = fileURLToPath(new URL('../src/', import.meta.url));
const neutral = path.join(src, 'shared/brand/community');
if (artwork.license !== 'GPL-3.0-only') throw new Error('Review artwork distribution terms before building');
const replacements = new Map(Object.values(artwork.roles));

// Resolve before loading so a community checkout can omit the replaced artwork.
export function replacement(id) {
  if (replacements.has(id)) return replacements.get(id);
  if (/^assets\/yard-pack\//.test(id)) return 'player.svg';
  if (/^assets\/eyes-up-/.test(id)) return 'pause.svg';
  if (/^assets\/(pitch|volume)-bone/.test(id)) return 'marker.svg';
  if (/^assets\/(character\/|tempo-dogs\/|launcher\/|uno-)/.test(id)) return 'pip.svg';
}

export const brandPlugins = community ? [{
  name: 'community-art',
  setup(build) {
    build.onResolve({ filter: /\.(ts|svg)$/ }, args => {
      const id = path.relative(src, path.resolve(args.resolveDir, args.path)).split(path.sep).join('/');
      const asset = replacement(id);
      if (asset) return { path: path.join(neutral, asset) };
    });
  },
}] : [];
