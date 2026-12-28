import { names } from '../shared/brand/names.ts';

import { clips } from './clips.ts';

const caption = document.querySelector('strong b')!;
const stage = document.querySelector('main')!;
const start = document.querySelector<HTMLAnchorElement>('#start')!;
const invitation = start.querySelector('span')!;
const action = document.querySelector<HTMLAnchorElement>('.control--cta')!;
let index = 0;
let failures = 0;
let frame: HTMLIFrameElement | undefined;
let previous: HTMLIFrameElement | undefined;
let timer: number;

function clear() {
  clearTimeout(timer);
  previous?.remove();
  previous = undefined;
  frame?.remove();
  frame = undefined;
  stage.classList.remove('playing');
  action.textContent = 'Your turn';
}

function destination() {
  const rhythm = clips[index]!.id === 'rhythm';
  const name = rhythm ? names.rhythm : names.tunotes;
  start.href = action.href = rhythm ? '/rhythm/' : '/notes/';
  start.ariaLabel = 'Start ' + name + ' with Enter, Space or a tap';
  invitation.textContent = 'Try ' + name;
  document.querySelector('strong span')!.textContent = name + ' · ';
  caption.textContent = clips[index]!.caption;
}

function lost(reason: string) {
  console.error('Autoplay stopped at', reason);
  clear();
  destination();
  if (++failures < 3) timer = window.setTimeout(play, 300);
}

function play() {
  if (document.hidden || failures >= 3) return;
  const clip = clips[index]!;
  frame = document.createElement('iframe');
  frame.sandbox.add('allow-scripts');
  frame.allow = "microphone 'none'; autoplay 'none'";
  frame.inert = true;
  frame.tabIndex = -1;
  frame.setAttribute('aria-hidden', 'true');
  frame.src = clip.id === 'rhythm' ? '/watch/rhythm/' : '/watch/notes/#' + clip.id;
  stage.prepend(frame);
  timer = window.setTimeout(() => lost('loading'), 8000);
}

window.addEventListener('message', event => {
  if (!frame || event.source !== frame.contentWindow || event.origin !== 'null') return;
  const message = event.data;
  if (message?.error) return lost(message.error);
  if (message === 'playing') {
    previous?.remove();
    previous = undefined;
    action.textContent = 'Your turn';
    destination();
    frame.classList.add('ready');
    stage.classList.add('playing');
    clearTimeout(timer);
    timer = window.setTimeout(() => lost('playback'), 30000);
  } else if (message === 'perform') {
    caption.textContent = 'Perform';
  } else if (message === 'finished') {
    // Keep the real results in view during the invitation.
    clearTimeout(timer);
    failures = 0;
    action.textContent = 'Your turn!';
    const next = (index + 1) % clips.length;
    timer = window.setTimeout(() => {
      // The Challenge countdown runs behind the previous results.
      previous = frame;
      index = next;
      play();
    }, clips[next]!.exercise === 'Challenge' ? 0 : 3100);
  }
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape') location.assign('/');
  if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
    event.preventDefault();
    (event.target instanceof HTMLAnchorElement ? event.target : start).click();
  }
});
// A change of orientation releases held valves and asks for a new hand.
matchMedia('(orientation: portrait)').addEventListener('change', () => {
  if (clips[index]!.id !== 'hand' || !frame) return;
  clear();
  play();
});
document.addEventListener('visibilitychange', () => {
  clear();
  if (!document.hidden) play();
});
play();
