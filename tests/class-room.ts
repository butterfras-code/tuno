/** The real class server object on Node's own SQLite, without a network. Give it the `Room` of any release. */
import { DatabaseSync } from 'node:sqlite';

// Node refuses the status that answers a WebSocket upgrade.
const NodeResponse = globalThis.Response;
globalThis.Response = class extends NodeResponse {
  constructor(body?: BodyInit | null, init?: ResponseInit) {
    super(body, init?.status === 101 ? {} : init);
    if (init?.status === 101) Object.defineProperty(this, 'status', { value: 101 });
  }
};
export type Frame = Record<string, any>;
export interface Page { token: string; frames: Frame[]; errors: string[]; readonly view: Frame; send(action: string, extra?: object): Promise<void>; close(): void; closed?: number }
interface Socket { readyState: number; actor: unknown; page?: Page; deserializeAttachment(): any; serializeAttachment(value: unknown): void; send(text: string): void; close(code?: number): void }

export async function classRoom(Room: new (ctx: unknown) => any) {
  const db = new DatabaseSync(':memory:'), sockets: Socket[] = [], writes: string[] = [];
  const ctx = {
    getWebSockets: () => [...sockets], acceptWebSocket: (socket: Socket) => sockets.push(socket),
    blockConcurrencyWhile: (run: () => unknown) => run(),
    storage: {
      setAlarm() {}, deleteAlarm() {}, deleteAll() {}, transactionSync: (run: () => unknown) => run(),
      sql: { exec: (sql: string, ...params: any[]) => { if (!/^SELECT/.test(sql)) writes.push(sql); const rows = db.prepare(sql).all(...params); return { toArray: () => rows }; } },
    },
  };
  const room = new Room(ctx), url = (action: string) => 'http://localhost/class-api/ABCDEF/' + action;
  const post = async (action: string, token: string, body: object) => {
    const text = JSON.stringify(body), response: Response = await room.fetch(new Request(url(action), { method: 'POST', body: text, headers: { Authorization: 'Bearer ' + token, 'Content-Length': String(text.length) } }));
    if (!response.ok) throw Error(`${action} ${response.status} ${await response.text()}`);
    return response.json();
  };
  /** `reads` undefined is a page from before declarations. */
  async function connect(role: string, token: string = crypto.randomUUID(), reads?: readonly string[]): Promise<Page> {
    const page: Page = { token, frames: [], errors: [], get view() { return page.frames.at(-1)!; },
      send: (action, extra = {}) => room.webSocketMessage(socket, JSON.stringify({ action, round: page.view.round, ...extra })),
      close() { socket.readyState = 3; sockets.splice(sockets.indexOf(socket), 1); room.webSocketClose(socket); } };
    const socket: Socket = { readyState: 1, actor: undefined, page, deserializeAttachment: () => structuredClone(socket.actor), serializeAttachment(value) { socket.actor = structuredClone(value); },
      send(text) { const data = JSON.parse(text); if (data.error) page.errors.push(data.error); else page.frames.push(data); },
      close(code) { if (socket.readyState !== 1) return; page.closed = code; socket.readyState = 3; sockets.splice(sockets.indexOf(socket), 1); } };
    (globalThis as any).WebSocketPair = function () { return { 0: {}, 1: socket }; };
    const query = [role === 'student' && 'student=1', reads && 'reads=' + reads.join(',')].filter(Boolean).join('&');
    const response: Response = await room.fetch(new Request(url('live?' + query), { headers: { Upgrade: 'websocket', 'Sec-WebSocket-Protocol': 'room, ' + token } }));
    if (response.status !== 101) throw Error(role + ' ' + response.status);
    return page;
  }
  const token = crypto.randomUUID();
  await post('create', token, { mode: 'lobby', warmup: false });
  return { room, connect, token, writes, projector: () => post('projector', crypto.randomUUID(), {}) as Promise<string> };
}
/** Settings have their own baseline in class-vocabulary.ts. */
const settings = ['notes', 'arcade', 'yard', 'tools', 'rhythmCraft', 'independentRhythm', 'exercise'];
/** The names of every field in a message, without values. */
function shape(value: unknown, path: string, found: Set<string>) {
  if (Array.isArray(value)) for (const child of value) shape(child, path + '[]', found);
  else if (value && typeof value === 'object') for (const [key, child] of Object.entries(value)) {
    const at = /\.(counts|units|students)$/.test(path) ? path + '.*' : path + '.' + key;
    found.add(at);
    if (!settings.includes(key) && !(path.endsWith('.projectorDemo') && key === 'settings')) shape(child, at, found);
  }
}
export type Examples = Record<string, { examples: unknown[] }>;
/** Runs every activity that baseline pages know, except the relay, which has its own format now. Three pages listen. */
export async function ordinaryClass(Room: new (ctx: unknown) => any, activities: Examples, visit?: (activity: string, page: Page, role: string) => void) {
  const c = await classRoom(Room), teacher = await c.connect('teacher', c.token), student = await c.connect('student'), projector = await c.connect('projector', await c.projector());
  const pages = { teacher, student, projector }, found = { teacher: new Set<string>(), student: new Set<string>(), projector: new Set<string>() };
  const result = { range: 'C', attempts: 2, correct: 1, score: 1, qualified: false, end: 'completed', activeMs: 1000 };
  for (const [activity, { examples }] of Object.entries(activities)) for (const example of examples) for (const collective of [false, true]) {
    if (collective && !['practice', 'challenge', 'rhythm-craft'].includes(activity)) continue;
    const round = teacher.view.round, message = { activity, rangePolicy: 'assigned', collective, closeCurrent: true, [activity === 'rhythm' ? 'exercise' : 'settings']: structuredClone(example) };
    await teacher.send('launch', message);
    if (teacher.view.round === round) throw Error(activity + ' was not launched: ' + teacher.errors.at(-1));
    await teacher.send('projectorDemo', { activity, settings: structuredClone(example) });
    await student.send('studentStatus', { status: 'working' });
    if (collective && activity === 'practice') { await student.send('noteAnswer', { prompt: student.view.classMode.prompt.id, answer: 'C' }); await teacher.send('revealNote', { prompt: student.view.classMode.prompt.id }); }
    if (collective && activity === 'challenge') { await student.send('challengeProgress', { result: { ...result, end: 'working' } }); await student.send('challengeResult', { result }); }
    await teacher.send('pause'); await teacher.send('resume');
    for (const [role, page] of Object.entries(pages)) visit?.(activity, page, role);
  }
  for (const [role, page] of Object.entries(pages)) for (const frame of page.frames) shape(frame, '', found[role as keyof typeof found]);
  return Object.fromEntries(Object.entries(found).map(([role, names]) => [role, [...names].sort()]));
}
