/** Which words do not fit a booth at its present size. The browser check runs this inside a page, so it uses nothing from
 * outside itself. It leaves the booth showing the last words it tried. */
export function misfits(set, { steph = [], carl = [], banners = [] }) {
  const find = selector => set.querySelector(selector), box = selector => find(selector).getBoundingClientRect(), found = [];
  const line = find('.broadcast-line'), all = set.getBoundingClientRect(), lamp = box('.broadcast-lamp'), hosts = box('.broadcast-hosts svg');
  for (const [who, lines] of Object.entries({ steph, carl })) for (const words of lines) {
    line.dataset.speaker = who;
    line.firstElementChild.textContent = who; // The name takes room too.
    line.lastElementChild.textContent = words.replace(/[…-](?=\S)/g, '$&\u2060');
    const at = line.getBoundingClientRect();
    if (at.left < all.left || at.right > all.right || at.top < all.top) found.push({ words, why: 'is cut off' });
    if (at.left < lamp.right && at.right > lamp.left && at.top < lamp.bottom && at.bottom > lamp.top) found.push({ words, why: 'covers the lamp' });
    if (at.bottom > hosts.top + hosts.height * .37) found.push({ words, why: 'covers a face' });
  }
  const third = find('.broadcast-third');
  for (const { label = 'Up next', title, about } of banners) {
    third.querySelector('small').textContent = label;
    third.querySelector('strong').textContent = title;
    third.querySelector('p').textContent = about;
    const at = third.getBoundingClientRect();
    if (at.bottom > all.bottom + 1 || third.scrollWidth > all.width + 1 || third.scrollHeight > at.height + 1) found.push({ words: about, why: 'leaves the banner' });
    if (at.top < hosts.top + hosts.height * .72) found.push({ words: about, why: 'makes the banner cover the hosts' });
  }
  return found;
}
