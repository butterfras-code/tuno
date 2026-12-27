import { readFile } from 'node:fs/promises';
import { communityNames, officialNames } from '../src/shared/brand/names.ts';

// Browser checks exercise the existing output, regardless of local build defaults.
export const { edition, chromaticTug } = JSON.parse(await readFile(new URL('../dist/release.json', import.meta.url), 'utf8'));
if (!['official', 'community'].includes(edition)) throw Error('Unknown build edition: ' + edition);
export const community = edition === 'community';
export const names = community ? communityNames : officialNames;
