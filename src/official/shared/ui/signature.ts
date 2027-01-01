import type { Act } from '../../../shared/ui/celebration.ts';
import { buddies, type Buddy } from '../../../shared/theme/buddy.ts';
import { getTheme } from '../../../shared/theme/state.ts';
import { chestBump } from './squirrel-performer.ts';
import { toasts, type Toast } from './classic-pack/toasts/index.ts';
import { animatedUno } from './expectant-uno.ts';
import { HELD, LENGTH as ZOOMIES, zoomies } from './daisy/zoomies.js';
import { BOX, cast, dream, HELD as ROAR, LENGTH as DREAM, REVEAL } from './ollie/dream.js';
import { onStage } from './ollie/index.js';
import { play } from './percy-wrestle.js';
import { specials, type Special } from './storybook/contract.ts';
import { LENGTH, wiggle } from './trooper/wiggle.js';
import { actor, ticker } from './uno/story/actor.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');

// Percy rolls over and wrestles his pig. One approved loop lasts five seconds.
function wrestle(): Act {
  // The scene names its paint without a prefix. Mark those names so each copy owns its own.
  const frame = (f: number) => play(f, true).replace(/(id="|url\(#)/g, '$1uno-');
  // Both paws up, eyes open and the pig held high.
  const held = 100;
  const art = actor(frame(reduced.matches ? held : 0));
  delete art.root.dataset.uno;
  const node = document.createElement('div');
  node.className = 'wide-act';
  node.append(art.root);
  let began = 0;
  const film = ticker(
    node,
    (now) => {
      if (reduced.matches) {
        art.draw(frame(held));
        return false;
      }
      art.draw(frame((((now - began) / 1000) * 36) % 180));
      return true;
    },
    24,
  );
  return {
    node,
    duration: reduced.matches ? 5000 : 7000,
    start() {
      began = performance.now();
      film.request();
    },
    dispose: film.dispose,
  };
}

// Trooper hears the good news and the whole back half of him goes: Mr. Wiggle Buttz.
function wiggles(): Act {
  // On his feet, mouth open, tail at the top of its circle.
  const held = 2600;
  const art = actor(wiggle(reduced.matches ? held : 0));
  delete art.root.dataset.uno;
  const node = document.createElement('div');
  node.className = 'uno';
  node.append(art.root);
  let began = 0;
  const film = ticker(node, (now) => {
    const t = Math.min(LENGTH, now - began);
    art.draw(wiggle(reduced.matches ? held : t));
    return !reduced.matches && t < LENGTH;
  });
  return {
    node,
    duration: reduced.matches ? 5000 : LENGTH + 300,
    start() {
      began = performance.now();
      film.request();
    },
    dispose: film.dispose,
  };
}

// Daisy gets the zoomies: past, round the back of the room, past again, and a skid in the middle.
function dash(): Act {
  const art = actor(zoomies(reduced.matches ? HELD : 0));
  delete art.root.dataset.uno;
  const node = document.createElement('div');
  node.className = 'wide-act';
  node.append(art.root);
  let began = 0;
  const film = ticker(node, (now) => {
    const t = Math.min(ZOOMIES, now - began);
    // The scene is 3200 by 1900, and she runs right off both sides of the screen it is on.
    const scale = Math.min(node.clientWidth / 3200, node.clientHeight / 1900);
    art.draw(zoomies(reduced.matches ? HELD : t, scale ? innerWidth / 2 / scale : undefined));
    return !reduced.matches && t < ZOOMIES;
  });
  return {
    node,
    duration: reduced.matches ? 5000 : ZOOMIES + 300,
    start() {
      began = performance.now();
      film.request();
    },
    dispose: film.dispose,
  };
}

// Ollie puffs himself into a tiger and roars. The message arrives, large, with the
// roar. The tiger does not last, and he is the last to know.
function daydream(): Act {
  const art = actor(dream(reduced.matches ? ROAR : 0));
  delete art.root.dataset.uno;
  // Between the two he is his own live drawing, in the place the scene keeps for him.
  const himself = onStage(art.part('slot') as SVGGElement);
  const show = (t: number) => {
    himself.play(cast(t));
    art.draw(dream(t));
  };
  const node = document.createElement('div');
  node.className = 'wide-act';
  node.style.setProperty('--tall', String(BOX[3]! / BOX[2]!));
  node.append(art.root);
  let began = 0;
  const film = ticker(node, (now) => {
    const t = Math.min(DREAM, now - began);
    show(reduced.matches ? ROAR : t);
    return !reduced.matches && t < DREAM;
  });
  show(reduced.matches ? ROAR : 0);
  return {
    node,
    duration: reduced.matches ? 5000 : DREAM + 300,
    reveal: reduced.matches ? 0 : REVEAL,
    loud: true,
    start() {
      began = performance.now();
      film.request();
    },
    dispose: film.dispose,
  };
}

// Uno catches a biscuit on his bed, shakes it, lies down with it, finishes it and smiles.
function bigTreat(): Act {
  const dog = animatedUno('signature-', false, 'Uno', 'board');
  return {
    node: dog.node,
    duration: reduced.matches ? 5000 : 9100,
    start() {
      dog.pose('rest', true);
      dog.pose('catch');
    },
    dispose: () => dog.dispose(),
  };
}

// A complete performance drawn from time, including Classic and the pair's two looks.
function toast(filmstrip: Toast): Act {
  const { LENGTH: length, HELD: held, REVEAL: reveal = 0, draw } = filmstrip;
  const art = actor(draw(reduced.matches ? held : 0, undefined, reduced.matches));
  delete art.root.dataset.uno;
  // Biscuits, dust and Daisy come and go past the edge of the drawing. The stage does the cropping.
  art.root.style.overflow = 'visible';
  const box = (art.root as unknown as SVGSVGElement).viewBox.baseVal;
  const node = document.createElement('div');
  node.className = 'wide-act';
  node.style.setProperty('--tall', String(box.height / box.width));
  node.append(art.root);
  let began = 0;
  const film = ticker(node, (now) => {
    const t = Math.min(length, now - began);
    // Uno's biscuit and Daisy come from beyond the edge of whatever screen they are on.
    const scale = Math.min(node.clientWidth / box.width, node.clientHeight / box.height);
    art.draw(draw(reduced.matches ? held : t, scale ? innerWidth / 2 / scale : undefined, reduced.matches));
    return !reduced.matches && t < length;
  }, filmstrip.frameGap);
  return {
    node,
    duration: reduced.matches ? 5000 : length + 300,
    reveal: reduced.matches ? 0 : reveal,
    loud: !!filmstrip.LOUD,
    start() {
      began = performance.now();
      film.request();
    },
    dispose: film.dispose,
  };
}

// The stock celebration: three treats, for a Storybook buddy without a scene above.
function encore(id: Buddy): Act {
  const dog = animatedUno('signature-', false, id);
  let cues: number[] = [];
  return {
    node: dog.node,
    duration: reduced.matches ? 5000 : 7300,
    start() {
      dog.pose('rest', true);
      dog.pose('catch');
      if (reduced.matches) return;
      const script = [
        [1450, 'happy'],
        [1950, 'beg'],
        [2550, 'catch'],
        [3850, 'happy'],
        [4350, 'beg'],
        [4950, 'catch'],
        [6250, 'happy'],
      ] as const;
      cues = script.map(([at, pose]) => window.setTimeout(() => dog.pose(pose), at));
    },
    dispose() {
      cues.forEach(clearTimeout);
      dog.dispose();
    },
  };
}

// The specials that make a celebration. A buddy without one still has the stock celebration.
const performances: Partial<Record<Special, () => Act>> = { biscuit: bigTreat, wrestle, wiggle: wiggles, zoomies: dash, daydream, chestBump: () => toast(chestBump('storybook')) };
const own = (id: Buddy) => specials[id].map((act) => performances[act]).find(Boolean);
/** The buddies with an approved signature performance. The others join when theirs is drawn. */
export const signatures: readonly Buddy[] = buddies.filter(own);

export function signature(id: Buddy): Act {
  if (getTheme() === 'classic') return toast(toasts[id]);
  const act = own(id);
  return act ? act() : encore(id);
}
