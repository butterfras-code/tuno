type TugParts = typeof import('./chromatic-tug.ts') & typeof import('./round-outro.ts');
let loading: Promise<TugParts> | undefined;

/**
 * Tug and the results screen that goes with it. The page asks for them before it draws the setup, and the views share
 * that same promise: once it has settled, Tug is in place before the first frame and the older setup never shows.
 */
export const tugParts = (): Promise<TugParts> => loading ??= CHROMATIC_TUG_OPEN
  ? Promise.all([import('./chromatic-tug.ts'), import('./round-outro.ts')]).then(([tug, outro]) => ({ ...tug, ...outro }))
  : Promise.reject(new Error('Chromatic Tug is closed in this build'));
