import { el } from '../../../shared/ui/components.ts';

/** Once the example has scrolled away on an upright phone, a small copy of it stays at the top. It is fixed over the
 * page, so nothing moves when it comes and goes. */
export function createStrip(options: { example: HTMLElement; back: () => void }) {
  const phone = matchMedia('(max-width:700px) and (min-height:540px)');
  const node = el('button', 'dig-strip'); node.type = 'button'; node.setAttribute('aria-label', 'Back to the counting example'); node.inert = true;
  const music = el('span', 'dig-strip-music'), words = el('span', 'dig-strip-words');
  // The words are also in the yard's own messages, which are announced.
  for (const part of [music, words]) part.setAttribute('aria-hidden', 'true');
  node.append(music, words);
  let reason = '', passing: number | undefined, active = false;
  function read(text: string) { words.textContent = text; node.classList.toggle('has-words', Boolean(text)); }
  function place() {
    // The notes begin just below the paper's top edge, so this is before any of them is cut off.
    const on = active && phone.matches && options.example.getBoundingClientRect().top < 0;
    if (node.inert === !on) return;
    if (!on && document.activeElement === node) node.blur();
    node.inert = !on; node.classList.toggle('is-on', on);
  }
  addEventListener('scroll', place, { passive: true }); addEventListener('resize', place);
  node.addEventListener('click', options.back);
  return {
    node, music, place,
    show(on: boolean) { active = on; place(); },
    /** The same notes, counts and highlight as the full example, with nothing to tap. */
    draw(example: Element) {
      const { scrollLeft } = music;
      music.replaceChildren(...[...example.children].map(svg => {
        const copy = svg.cloneNode(true) as SVGElement;
        copy.querySelectorAll('.dig-zone, .dig-ghost').forEach(part => part.remove());
        return copy;
      }));
      music.scrollLeft = scrollLeft;
    },
    /** Why there is no music to show. It stays until the notes fill the measures. */
    explain(text: string) { reason = text; clearTimeout(passing); read(text); },
    /** A message in place of the music for a moment. */
    tell(text: string) { clearTimeout(passing); read(text); passing = window.setTimeout(() => read(reason), 3000); },
  };
}
