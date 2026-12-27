/** Chromatic Tug, its result screen and saving from it are open in every build: local, `npm run dev`, feature previews, beta and tuno.cc.
 *
 * Only tuno.cc can be closed. To do that, change this to false. Saved ranges stay on the device. */
const openOnProduction = true;

/** Cloudflare Pages builds every branch separately and names it. The class Worker serves no pages, so it has no part in this.
 * The same commit is built once for `dev` and again for `main`, so only the branch name can tell the two apart. */
export function deployment(env, dev = false) {
  if (dev) return 'development';
  if (env.CF_PAGES !== '1') return 'local';
  return env.CF_PAGES_BRANCH === 'main' ? 'production' : env.CF_PAGES_BRANCH === 'dev' ? 'beta' : 'preview';
}
export const tugIsOpen = (env, dev = false, production = openOnProduction) => deployment(env, dev) !== 'production' || production;
