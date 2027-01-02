/** The ring around the focused control is for people who move with the keyboard. Browsers also show it after a click on
 * some controls, such as menus, and when the page moves the focus after a tap. `data-pointer` hides it until a key moves the focus. */
if (typeof document !== 'undefined') {
  const root = document.documentElement;
  const moves = /^(Tab|Arrow.*|Home|End|Page.*|Enter|Escape| )$/;
  document.addEventListener('pointerdown', () => { root.dataset.pointer = ''; }, true);
  document.addEventListener('keydown', event => { if (moves.test(event.key)) delete root.dataset.pointer; }, true);
}
