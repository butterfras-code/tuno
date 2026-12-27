import { names } from '../shared/brand/names.ts';

const clips = [{ frame: '/watch/notes/', name: names.tunotes, url: '/notes/' }];
const stage = document.querySelector('main')!;
const start = document.querySelector<HTMLAnchorElement>('#start')!;
const invitation = start.querySelector('span')!;
let index = 0;
let failures = 0;
let frame: HTMLIFrameElement | undefined;
let timer: number;

function clear() {
  clearTimeout(timer);
  frame?.remove();
  frame = undefined;
  stage.classList.remove('playing');
}

function lost(reason: string) {
  console.error('Autoplay stopped at', reason);
  clear();
  invitation.textContent = 'Try ' + clips[index]!.name;
  if (++failures < 3) timer = window.setTimeout(play, 300);
}

function play() {
  if (document.hidden || failures >= 3) return;
  const clip = clips[index]!;
  start.href = clip.url;
  frame = document.createElement('iframe');
  frame.sandbox.add('allow-scripts');
  frame.allow = "microphone 'none'; autoplay 'none'";
  frame.inert = true;
  frame.tabIndex = -1;
  frame.setAttribute('aria-hidden', 'true');
  frame.src = clip.frame;
  stage.prepend(frame);
  timer = window.setTimeout(() => lost('loading'), 8000);
}

window.addEventListener('message', event => {
  if (!frame || event.source !== frame.contentWindow || event.origin !== 'null') return;
  const message = event.data;
  if (message?.error) return lost(message.error);
  if (message === 'playing') {
    stage.classList.add('playing');
    clearTimeout(timer);
    timer = window.setTimeout(() => lost('playback'), 30000);
  } else if (message === 'finished') {
    clear();
    failures = 0;
    invitation.textContent = 'Your turn!';
    index = (index + 1) % clips.length;
    timer = window.setTimeout(play, 2200);
  }
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape') location.assign('/');
  if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
    event.preventDefault();
    (event.target instanceof HTMLAnchorElement ? event.target : start).click();
  }
});
document.addEventListener('visibilitychange', () => {
  clear();
  if (!document.hidden) play();
});
play();
