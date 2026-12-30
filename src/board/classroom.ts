import './classroom.css';
import { endRoomButton } from '../shared/classroom/dialog.ts';
import QRCode from 'qrcode';
import { activeRoom, createRoom, namespace, remember } from '../shared/classroom/connection.ts';
import { classActivities, type ClassActivity } from '../shared/classroom/activities.ts';
import { requireClassSendable } from '../shared/classroom/class-sending.ts';
import { adapterFor } from '../shared/classroom/projector-demo.ts';
import { activityUrl } from '../shared/sharing/activity-link.ts';
import {
  fromTeacher,
  checked,
  command,
  favorites,
  recent,
  saveFavorites,
  summary,
  type Lesson,
} from '../shared/classroom/lessons.ts';
import { actionButton, btn, confirmAction, dialog, el, input, notice, row, type View } from './ui.ts';
import type { Of } from './model.ts';

// The page owns the connection. Widgets only subscribe to public changes.
let room: ReturnType<typeof activeRoom>;
let starting = false;
let ending: number | undefined;
let pending: string | undefined;
let message = '';
let lastRound: Lesson | undefined;
let observed: string | undefined;
const listeners = new Set<() => void>();
const refresh = () => listeners.forEach((render) => render());
function attach(connection: ReturnType<typeof activeRoom>, first?: ReturnType<typeof command>) {
  room = connection;
  if (!connection || connection.role !== 'teacher') return;
  connection.subscribe((event) => {
    if (event.kind !== 'state' && ending !== undefined) {
      clearTimeout(ending);
      ending = undefined;
    }
    if (event.kind === 'ended') {
      room = undefined;
      lastRound = undefined;
      observed = undefined;
      pending = undefined;
      message = 'Class has ended.';
    } else if (event.kind === 'notice') {
      first = undefined;
      pending = undefined;
      message = connection.connected
        ? 'Could not launch. Review activity setup.'
        : 'Disconnected · reconnecting…';
    } else {
      message = '';
      if (observed !== event.state.round && event.state.classMode?.mode !== 'lobby') {
        observed = event.state.round;
        lastRound = fromTeacher(event.state);
      }
      if (pending !== event.state.round) pending = undefined;
      if (first && event.state.classMode?.mode === 'lobby') send(first);
      first = undefined;
    }
    refresh();
  });
}
/** Tells the teacher why this lesson cannot go to a class now. The lesson stays saved. */
function refused(payload: ReturnType<typeof command>, server?: readonly string[]) {
  try {
    requireClassSendable(payload.activity, 'settings' in payload ? payload.settings : payload.exercise, server);
    return false;
  } catch (error) {
    notice((error as Error).message);
    return true;
  }
}
function send(payload: ReturnType<typeof command>) {
  const round = room?.state?.round;
  if (refused(payload, room?.state?.classMode?.sends ?? [])) return;
  if (!room?.send('launch', { ...payload, closeCurrent: !!room.state?.open })) {
    message = 'Reconnect before launching.';
    return;
  }
  pending = round;
}
async function start(first?: ReturnType<typeof command>) {
  if (starting || room) return;
  starting = true;
  message = '';
  refresh();
  try {
    const code = await createRoom({
      mode: 'lobby',
      warmup: localStorage.getItem('tuno.class.warmup') !== 'off',
    });
    remember(code, 'teacher');
    attach(activeRoom(), first);
  } catch {
    message = 'Could not start class. Check your connection and retry.';
  } finally {
    starting = false;
    refresh();
  }
}
function launch(lesson: Lesson, exact = false) {
  if (pending || starting) return;
  try {
    const payload = command(lesson, exact);
    if (refused(payload, room && (room.state?.classMode?.sends ?? []))) return;
    if (!room) return void start(payload);
    if (!room.connected || room.role !== 'teacher') return notice('Reconnect as teacher to launch.');
    const round = room.state?.round;
    if (room.state?.classMode?.mode !== 'lobby') {
      confirmAction(
        'Replace this activity?',
        'This clears current responses and results.',
        'Replace activity',
        () => {
          if (room?.state?.round === round && !pending) {
            send(payload);
            refresh();
          } else notice('The class changed. Choose the activity again.');
        },
      );
    } else send(payload);
    refresh();
  } catch {
    notice('This setup is no longer supported. Choose Prepare to save a new version.');
  }
}
function prepare() {
  const list = el('div', 'lesson-list');
  const d = dialog(
    'Prepare an activity',
    el('p', '', 'Choose settings in a new tab, then save a favorite. No class needed.'),
    list,
  );
  for (const [id, activity] of Object.entries(classActivities)) {
    if (id === 'rhythm-practice' || id === 'challenge') continue;
    const url = new URL(activity.path, location.href);
    url.searchParams.set('lesson', 'new');
    list.append(
      btn(id === 'practice' ? activity.name + ' / Challenge' : activity.name, () => {
        window.open(url, '_blank', 'noopener');
        d.close();
      }),
    );
  }
}
function label(l: Lesson) {
  try {
    return summary(l);
  } catch {
    return 'Unsupported settings · prepare again';
  }
}
function teacher(path = '/?controls=1') {
  // Same-origin opener copies tab-scoped membership, never put the key in a URL.
  const tab = window.open(path, '_blank');
  if (tab) {
    tab.opener = null;
    if (room) tab.sessionStorage.setItem(namespace(room.code) + 'boardTab', 'open');
  }
  else notice('Allow pop-ups to open teacher controls.');
}
export function classroom(data: Of<'classroom'>, view: View) {
  let qr = false;
  if (!room) attach(activeRoom());
  const { body, changed } = view;
  function library(section: 'Favorites' | 'Recent' | 'Pinned') {
    const list = el('div', 'lesson-list');
    const d = dialog(section, list, btn('Prepare an activity', prepare));
    function draw() {
      list.replaceChildren();
      const saved = favorites();
      const pinned = section === 'Pinned';
      const entries = pinned ? data.pins : saved;
      const items = section === 'Recent' ? recent().map((lesson) => ({ lesson, id: '', name: '' })) : entries;
      if (!items.length)
        list.append(
          el(
            'p',
            '',
            section === 'Recent'
              ? 'Activities appear here after launch.'
              : pinned
                ? 'Pin a favorite to take it with this board.'
                : 'Prepare an activity or favorite a recent launch.',
          ),
        );
      function change(run: () => void) {
        try {
          run();
          if (pinned) {
            changed();
            render();
          } else saveFavorites(saved);
          draw();
        } catch {
          notice('Could not save. Check browser storage.');
        }
      }
      items.forEach((item, i) => {
        const { name, lesson, id } = item;
        const card = el('article');
        const actions = row();
        if (name) card.append(el('strong', '', name));
        card.append(el('span', '', label(lesson)), actions);
        list.append(card);
        const run = (exact = false) => {
          d.close();
          launch(lesson, exact);
        };
        try {
          checked(lesson);
          actions.append(actionButton('primary', room ? 'Launch' : 'Start & launch', () => run()));
          if (
            ['rhythm', 'rhythm-practice'].includes(lesson.activity) ||
            (lesson.activity === 'rhythm-craft' && lesson.collective)
          )
            actions.append(btn('Same exercise', () => run(true)));
          if (!id || pinned)
            actions.append(
              btn('Favorite', () => {
                try {
                  saveFavorites([...favorites(), { ...item, id: crypto.randomUUID() }]);
                  d.close();
                  library('Favorites');
                } catch {
                  notice('Could not save favorite.');
                }
              }),
            );
          else {
            const index = data.pins.findIndex((pin) => pin.id === id);
            actions.append(
              btn(index < 0 ? 'Pin to board' : 'Update pin', () => {
                if (index < 0 && data.pins.length >= 24) return notice('Remove a pin first.');
                data.pins.splice(
                  index < 0 ? data.pins.length : index,
                  index < 0 ? 0 : 1,
                  structuredClone(item),
                );
                changed();
                render();
                draw();
              }),
              btn('Edit settings', async () => {
                try {
                  const url = new URL(
                    await activityUrl(location.href, adapterFor(lesson.activity), lesson.settings),
                  );
                  url.searchParams.set('lesson', id);
                  window.open(url, '_blank', 'noopener');
                  d.close();
                } catch {
                  notice('Choose Prepare to recreate this activity.');
                }
              }),
            );
          }
        } catch {
          /* Retain removal and preparation for obsolete entries. */
        }
        if (!id) return;
        actions.append(
          btn('Rename', () => {
            const field = input('Favorite name', name, 80);
            const edit = dialog(
              'Rename activity',
              field,
              btn('Save', () => {
                change(() => {
                  item.name = field.value.trim();
                });
                edit.close();
              }),
            );
            field.focus();
          }),
        );
        for (const offset of [-1, 1])
          if (entries[i + offset])
            actions.append(
              btn(offset < 0 ? 'Move up' : 'Move down', () =>
                change(() => {
                  entries.splice(i, 1);
                  entries.splice(i + offset, 0, item);
                }),
              ),
            );
        actions.append(btn(pinned ? 'Unpin' : 'Remove favorite', () => change(() => entries.splice(i, 1))));
      });
    }
    draw();
    const update = (event: StorageEvent) => {
      if (event.key?.startsWith('tuno.lessons.')) draw();
    };
    window.addEventListener('storage', update);
    d.addEventListener('close', () => window.removeEventListener('storage', update));
  }
  let previous = '';
  function render() {
    if (!room) qr = false;
    const state = room?.state;
    const mode = state?.classMode;
    const count = state?.roster?.filter((s) => s.connected !== false).length ?? 0;
    const last = lastRound ?? recent()[0];
    const key = JSON.stringify([
      room?.code,
      room?.connected,
      mode?.mode,
      mode?.paused,
      mode?.collective,
      state?.open,
      count,
      message,
      starting,
      ending,
      pending,
      qr,
      data.needsSetup,
      data.pins,
      last,
    ]);
    if (previous === key) return;
    previous = key;
    const focus = body.contains(document.activeElement) ? document.activeElement?.textContent : null;
    body.replaceChildren();
    if (room && room.role !== 'teacher') {
      body.append('Return to the teacher tab to manage a class.');
      return;
    }
    if (message || ending !== undefined) {
      const status = el('span', '', ending !== undefined ? 'Ending class…' : message);
      status.role = 'status';
      body.append(status);
    }
    if (starting || (room && (!room.connected || !state))) {
      if (!message) body.append(starting ? 'Starting class…' : 'Connecting…');
      return;
    }
    if (room && state) {
      if (mode?.mode === 'lobby') {
        const join = el('div', 'board-join');
        const instructions = el('div');
        instructions.append(
          el('span', 'join-at', 'Join at ' + location.host + '/join'),
          el('strong', 'join-code', room.code),
        );
        join.append(instructions);
        body.append(join);
        if (qr) {
          const canvas = el('canvas');
          canvas.ariaLabel = 'Scan to join class';
          void QRCode.toCanvas(canvas, new URL('/join/?room=' + room.code, location.href).href, {
            width: 320,
          });
          join.append(canvas);
        }
      } else {
        const activity: ClassActivity = mode?.mode ?? 'rhythm';
        body.append(
          el('strong', 'current-lesson', classActivities[activity].name),
          el(
            'span',
            '',
            mode?.paused
              ? 'Eyes up'
              : activity === 'rhythm' && !state.open
                ? 'Submissions closed'
                : mode?.collective || activity === 'rhythm'
                  ? 'Live together'
                  : 'Independent practice',
          ),
        );
      }
      const connected = el('strong', 'class-count', count + ' connected');
      connected.role = 'status';
      body.append(connected);
      const links = row(
        btn('Teacher controls ↗', () => teacher()),
        btn('Projector ↗', () =>
          window.open('/class/?room=' + room!.code + '&display', '_blank', 'noopener'),
        ),
      );
      links.classList.add('class-links');
      if (mode?.mode === 'lobby')
        links.prepend(
          btn(qr ? 'Hide QR' : 'Show QR', () => {
            qr = !qr;
            render();
          }),
        );

      if (pending) {
        body.append('Launching…');
        return;
      }
      const actions = row(
        actionButton('primary', mode?.mode === 'lobby' ? 'Launch activity' : 'Choose next activity', () =>
          teacher('/?choose=1'),
        ),
      );
      if (last && (mode?.mode === 'lobby' || lastRound)) actions.append(btn('Run again', () => launch(last)));
      const connection = room;
      const end = endRoomButton(() => {
        if (!connection.send('end')) return notice('Check your connection and try ending class again.');
        ending = window.setTimeout(() => {
          ending = undefined;
          message = 'Still connected. Try End class again.';
          refresh();
        }, 5000);
        refresh();
      }, () => body.querySelector<HTMLButtonElement>(room ? '.control--destructive' : '.control--primary')?.focus());
      end.className = 'ui-control control--destructive';
      end.setAttribute('aria-disabled', String(ending !== undefined));
      if (ending !== undefined) end.addEventListener('click', event => event.stopImmediatePropagation(), true);
      links.append(end);
      body.append(actions, links);
    } else {
      body.append(
        el('strong', 'class-start-cue', 'Start class opens a room. Students join with a code or QR.'),
        row(
          actionButton('primary', 'Start class', () => start()),
          btn('Class setup', () => document.querySelector<HTMLButtonElement>('[data-class-setup]')?.click()),
        ),
      );
    }
    if (data.needsSetup) {
      body.append(
        el('span', '', 'Unsupported pins were skipped. Use Prepare to recreate them.'),
        btn('Dismiss', () => {
          delete data.needsSetup;
          changed();
          render();
        }),
      );
    }
    for (const pin of data.pins) body.append(btn(pin.name || label(pin.lesson), () => launch(pin.lesson)));
    const options = row(
      btn('Favorites', () => library('Favorites')),
      btn('Recent', () => library('Recent')),
      btn('Prepare', prepare),
    );
    if (data.pins.length) options.append(btn('Pinned', () => library('Pinned')));
    body.append(options);
    if (focus)
      Array.from(body.querySelectorAll('button'))
        .find((b) => b.textContent === (!room && focus === 'End class' ? 'Start class' : focus))
        ?.focus();
  }
  listeners.add(render);
  window.addEventListener('storage', render);
  view.dispose(() => {
    listeners.delete(render);
    window.removeEventListener('storage', render);
  });
  render();
}
