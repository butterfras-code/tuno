interface Entry { key: string; index: number; url: string | null }
interface Entries { currentEntry: Entry | null; entries(): Entry[]; traverseTo(key: string): { committed: Promise<unknown>; finished: Promise<unknown> } }

/** Goes back to a page that someone came from, and not to a second copy of it. A copy would leave this page behind it, and the
 * browser's own Back would then open this page again. Returns false if the page is not in this tab's history. */
export function goBack(href: string): boolean {
  const { pathname } = new URL(href, location.href), { navigation } = window as unknown as { navigation?: Entries };
  if (navigation?.currentEntry) {
    const here = navigation.currentEntry.index;
    const entry = navigation.entries().slice(0, here).filter(({ url }) => url && new URL(url).pathname === pathname).at(-1);
    if (!entry) return false;
    const { committed, finished } = navigation.traverseTo(entry.key);
    // Something else that is chosen meanwhile wins.
    committed.catch(() => {}); finished.catch(() => {});
    return true;
  }
  // An older browser still knows the page right before this one.
  if (history.length < 2 || !URL.canParse(document.referrer)) return false;
  const last = new URL(document.referrer);
  if (last.origin !== location.origin || last.pathname !== pathname) return false;
  history.back();
  return true;
}
/** A link that goes back when it can. It stays an ordinary link for a new tab, and for someone who came here directly. */
export function backLink(link: HTMLAnchorElement) {
  link.addEventListener('click', event => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (goBack(link.href)) event.preventDefault();
  });
  return link;
}
