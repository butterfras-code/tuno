/** Where Chromatic Tug, its result screen and saving from it are open. This is the only place that decides.
 *
 * To close Tug on tuno.cc, change `production` to false. Saved ranges stay on the device. */
const open = {
  production: true, // tuno.cc
  beta: true, // beta.tuno.cc
  preview: true, // The preview of a branch listed below
  development: true, // npm run dev
  unknown: false, // Keep this false. A local hosted build, or a deployment that cannot be named.
};

/** Cloudflare Pages builds every branch separately and names it. The class Worker serves no pages, so it has no part in this.
 * The same commit is built once for `dev` and again for `main`, so only the branch name can tell the two apart. */
const branches = new Map([['main', 'production'], ['dev', 'beta'], ['feature/tug-saving', 'preview'], ['feature/tunotes-tug-integration', 'preview'], ['feature/watch-autoplay', 'preview']]);
export function deployment(env, dev = false) {
  if (dev) return 'development';
  return env.CF_PAGES === '1' && branches.get(env.CF_PAGES_BRANCH) || 'unknown';
}
export const tugIsOpen = (env, dev = false) => open[deployment(env, dev)] === true;
