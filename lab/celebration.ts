import { animatedUno } from '../src/official/shared/ui/expectant-uno.ts';
import { chooseBuddy, type Buddy } from '../src/shared/theme/buddy.ts';

// Replace the contents of this adapter when Board's shared reward is available.
// The host owns elapsed time and the interrupt, never the student renderer.
export function celebrate(options: {
  buddy: Buddy;
  message: string;
  secondary: string;
  duration: number;
  still: boolean;
  complete(): void;
}) {
  const stage = document.createElement('dialog');
  stage.className = 'bonus-stage';
  stage.setAttribute('aria-labelledby', 'earned');
  const still = options.still || matchMedia('(prefers-reduced-motion: reduce)').matches;
  stage.classList.toggle('still', still);
  stage.innerHTML =
    '<div class="sprinkles" aria-hidden="true"></div><h1 id="earned"></h1><div class="hero"></div><p></p><button>Continue</button>';
  stage.querySelector('h1')!.textContent = options.message;
  stage.querySelector('p')!.textContent = options.secondary;
  for (let i = 0; i < 92; i++) {
    const confetti = document.createElement('i');
    const x = (i * 37.41) % 100,
      y = (i * 13.739) % 100;
    if (
      Math.abs(x - 50) < (y < 24 || y > 73 ? 36 : 21) ||
      (innerHeight > innerWidth && ((y > 61 && y < 74) || (y > 20 && y < 36)))
    )
      continue;
    const color = ['#117b80', '#c3355e', '#6150ad', '#fffbe3', '#df511d'][i % 5];
    confetti.style.cssText =
      'top:' +
      y +
      '%;left:' +
      x +
      '%;color:' +
      color +
      ';rotate:' +
      (((i * 43) % 96) - 48) +
      'deg;animation-delay:-' +
      i / 29 +
      's';
    if (i % 4 === 0) confetti.textContent = i % 8 ? '♫' : '♪';
    stage.firstElementChild!.append(confetti);
  }
  chooseBuddy(options.buddy);
  const star = animatedUno('reward-');
  stage.querySelector('.hero')!.append(star.node);
  document.body.append(stage);
  stage.showModal();
  star.pose(still ? 'happy' : 'catch', still);
  let closed = false;
  function dispose() {
    if (closed) return;
    closed = true;
    stage.close();
    star.dispose();
    stage.remove();
  }
  function done() {
    if (closed) return;
    dispose();
    options.complete();
  }
  stage.querySelector('button')!.onclick = done;
  stage.oncancel = done;
  return {
    dispose,
    update(elapsed: number, interrupt: boolean) {
      if (closed) return;
      if (interrupt || elapsed >= options.duration) done();
      else if (elapsed > 1300) star.pose('happy', still);
    },
  };
}
