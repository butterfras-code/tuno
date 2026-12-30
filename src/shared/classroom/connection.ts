import { recordLesson } from './lessons.ts';
import type { ClassActivity } from './activities.ts';
import { declaredFormats, formatsParam } from './formats.ts';
import type { NotesActivity } from '../../apps/tunotes/sharing.ts';
import type { ToolActivity } from '../sharing/tools.ts';
import type { CountingAnswer } from '../../music/counting/answer.ts';
import type { RhythmActivity } from '../../apps/rhythm-walk/sharing.ts';
import type { RhythmCraftActivity } from '../../apps/rhythm-craft/sharing.ts';
import type { YardSettings } from '../../apps/tunotes/yard-sharing.ts';
import type { nextClassPrompt } from '../../apps/tunotes/class-prompt.ts';
export interface ChallengeResult {
  range: string;
  attempts: number;
  correct: number;
  score: number;
  qualified: boolean;
  end: string;
  activeMs: number;
}
export interface RhythmCraftResult {
  correct: number;
  total: number;
  solved: boolean;
  attempts: number;
  activeMs: number;
}
export type RelayView = import("./survival.ts").SurvivalView;
export interface View {
  classMode?: {
    mode: 'lobby' | ClassActivity;
    projectorDemo?: import('./projector-demo.ts').ProjectorDemo | null;
    collective?: boolean;
    supportsRelay?: boolean;
    supportsStudentStatus?: boolean;
    /** Formats that this class server knows. Missing on servers from before pages declared theirs. */
    reads?: string[];
    /** For the teacher: formats of whole ranges that this class server passes on. Missing on older servers, which would shorten some. */
    sends?: string[];
    /** The class is doing something this page cannot show. This message has no activity in it. */
    held?: { mode: ClassActivity; /** For the teacher: ending this round clears responses. */ collective?: true; /** Set by this page: its own validators refused the data. */ refused?: true };
    relay?: RelayView;
    activeMs: number;
    revealed?: boolean;
    prompt?: Omit<ReturnType<typeof nextClassPrompt>, 'answer'> & { answer?: string };
    independentRhythm?: RhythmActivity;
    rhythmCraft?: RhythmCraftActivity;
    notes?: NotesActivity;
    arcade?: unknown;
    tools?: ToolActivity;
    paused: boolean;
    remainingMs: number | null;
    warmup: boolean;
    showJoin?: boolean;
    yard?: YardSettings;
    rangePolicy?: 'personal' | 'assigned';
  };
  timerSeconds?: number;
  projectedName?: string;
  now: number;
  revision?: number;
  displaying?: string;
  round: string;
  exercise: RhythmActivity | null;
  open: boolean;
  deadline: number | null;
  role: 'teacher' | 'student' | 'projector';
  name?: string;
  accepted?: CountingAnswer;
  projector?: string;
  preview?: { id: string; name: string; answer: CountingAnswer };
  projected?: { kind: 'rhythm' | 'expected' | 'answer'; answer?: CountingAnswer };
  response?: string | ChallengeResult | RhythmCraftResult;
  connected?: number;
  roster?: { id?: string; /** No open page of this student can show the activity. */ held?: true; name: string; connected?: boolean; readiness?: StudentStatus; progress?: ChallengeResult; correct?: boolean; submitted: number; response?: string | ChallengeResult | RhythmCraftResult }[];
}
/** `cannot-open` means that this page refused the activity's data. */
export type StudentStatus = 'loading' | 'cannot-open' | 'choosing-range' | 'ready' | 'working';

// A delayed setup must never mark a replacement round ready.
export function reportStudentStatus(status: StudentStatus, round?: string) {
  const room = activeRoom();
  if (room?.role !== 'student' || !room.state?.classMode?.supportsStudentStatus) return;
  if (round !== undefined && room.state.round !== round) return;
  const current = room.readiness?.round === room.state.round ? room.readiness.status : undefined;
  // After a refusal this page shows an explanation or a warm-up, and neither is the class activity. Older class
  // servers do not know this status.
  if (current === 'cannot-open' || status === 'cannot-open' && !room.state.classMode.reads) return;
  if (status === 'ready' && current === 'working' || current === status) return;
  room.readiness = { round: round ?? room.state.round, status };
  room.send('studentStatus', { status, round: round ?? room.state.round });
}

export function participating(seat: NonNullable<View['roster']>[number]) {
  // An accepted submission stays in the total if its author disconnects.
  // A held page never received the question and another could not open it, so nobody waits for their answers.
  return seat.connected !== false && !seat.held && seat.readiness !== 'cannot-open' || !!seat.submitted;
}
export type RoundView = View & { exercise: RhythmActivity };
export function isRhythmRound(view: View): view is RoundView {
  return !!view.exercise && (!view.classMode || view.classMode.mode === 'rhythm');
}

export const namespace = (code: string) => 'uno234.room.' + code + '.';
export function credential(key: string) {
  let value = sessionStorage.getItem(key);
  if (!value) {
    value = crypto.randomUUID();
    sessionStorage.setItem(key, value);
  }
  return value;
}
// Reopening a join link in another tab of the same browser restores its seat.
async function studentCredential(key: string) {
  // Pin retries and reloads to this tab's original seat. Another tab may
  // already have explicitly joined again with a new credential.
  const previous = sessionStorage.getItem(key);
  if (previous) return previous;
  const value = await navigator.locks.request(key, () => {
    const prefix = 'uno234.seat.';
    for (const k of Object.keys(localStorage).filter((k) => k.startsWith(prefix))) {
      if (Number(localStorage.getItem(k)?.split('/')[0]) <= Date.now()) localStorage.removeItem(k);
    }
    const seatKey = prefix + key,
      saved = localStorage.getItem(seatKey);
    if (saved) return saved.split('/')[1]!;
    const token = crypto.randomUUID();
    localStorage.setItem(seatKey, Date.now() + 8 * 3600_000 + '/' + token);
    return token;
  });
  sessionStorage.setItem(key, value);
  return value;
}
export class RoomError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
export async function request(code: string, action: string, token: string, body?: unknown) {
  const response = await fetch('/class-api/' + code + '/' + action, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
  if (!response.ok)
    throw new RoomError(
      response.status,
      response.status === 410
        ? 'Class has ended.'
        : response.status === 409
          ? 'Room or code unavailable.'
          : response.status === 403
            ? 'This browser does not have access to this view.'
            : 'Classroom service unavailable. Check your connection.',
    );
  return response;
}
export async function createRoom(snapshot: unknown) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const code =
    sessionStorage.getItem('uno234.creating') ??
    Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => alphabet[n % 32]).join('');
  sessionStorage.setItem('uno234.creating', code);
  try {
    await request(code, 'create', credential(namespace(code) + 'teacher'), snapshot);
  } catch (error) {
    if (error instanceof RoomError && [409, 410].includes(error.status))
      sessionStorage.removeItem('uno234.creating');
    throw error;
  }
  sessionStorage.removeItem('uno234.creating');
  return code;
}

type Role = View['role'];
type Event = { kind: 'state'; state: View } | { kind: 'ended'; left: boolean; removed: boolean } | { kind: 'notice'; message: string };
const membership = 'tuno.class.seat';
export function remember(code: string, role: Role) {
  sessionStorage.setItem(membership, JSON.stringify({ code, role }));
  if (singleton?.ended) singleton = undefined;
}

class Connection {
  /** Checks each message before anything on this page uses it. */
  receive = (view: View) => view;
  readiness?: { round: string; status: StudentStatus };
  state?: View;
  receivedAt = 0;
  receivedAtMonotonic = 0;
  connected = false;
  private socket?: WebSocket;
  private listeners = new Set<(event: Event) => void>();
  private latest?: Event;
  private retry = 500;
  private stopped = false;
  ended = false;
  readonly code: string;
  readonly role: Role;
  constructor(code: string, role: Role) {
    this.code = code;
    this.role = role;
    void this.connect();
  }
  subscribe(listener: (event: Event) => void) {
    this.listeners.add(listener);
    if (this.latest) listener(this.latest);
    return () => this.listeners.delete(listener);
  }
  private emit(event: Event) {
    this.latest = event;
    for (const listener of [...this.listeners]) listener(event);
  }
  send(action: string, extra: object = {}) {
    if (!this.connected || !this.state || this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify({ action, round: this.state.round, ...extra }));
    return true;
  }
  private finish(left = false, removed = false) {
    this.ended = true;
    this.stopped = true;
    this.connected = false;
    sessionStorage.removeItem(membership);
    const key = namespace(this.code);
    if (this.role === 'student') {
      const shared = 'uno234.seat.' + key + this.role;
      if (localStorage.getItem(shared)?.split('/')[1] === sessionStorage.getItem(key + this.role))
        localStorage.removeItem(shared);
    }
    for (const suffix of [this.role, 'draft', 'settings', 'attempt', 'craft', 'rangePolicy', 'cursor', 'retry']) sessionStorage.removeItem(key + suffix);
    if (this.state?.classMode) this.state.classMode.paused = false;
    this.emit({ kind: 'ended', left, removed });
  }
  private reconnect() {
    if (this.stopped) return;
    this.connected = false;
    this.emit({
      kind: 'notice',
      message: !this.state
        ? 'Class unavailable. Check your connection. Retrying…'
        : this.role === 'student' && isRhythmRound(this.state)
          ? 'Disconnected. Draft kept on this device. Reconnecting to verify receipt…'
          : 'Disconnected from class. Reconnecting…',
    });
    setTimeout(() => void this.connect(), this.retry);
    this.retry = Math.min(15000, this.retry * 2);
  }
  private async connect() {
    const key = namespace(this.code) + this.role;
    try {
      let token = this.role === 'student' ? await studentCredential(key) : sessionStorage.getItem(key);
      if (!token && this.role === 'projector') {
        const response = await request(this.code, 'projector', crypto.randomUUID());
        token = await response.json() as string;
        sessionStorage.setItem(key, token);
      }
      // Back can revisit an old teacher URL after finish cleared its key.
      // Leave any newer class membership in this tab alone.
      if (!token && this.role === 'teacher' &&
          (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'back_forward') {
        this.ended = this.stopped = true;
        this.emit({ kind: 'ended', left: false, removed: false });
        return;
      }
      if (!token) throw new RoomError(403, 'Open the room on the browser that started it.');
      await request(this.code, this.role === 'student' ? 'join?connect=1' : 'resume', token);
      const url = new URL('/class-api/' + this.code + '/live', location.href);
      if (this.role === 'student') url.searchParams.set('student', '1');
      url.searchParams.set(formatsParam, declaredFormats());
      url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = (this.socket = new WebSocket(url, ['room', token]));
      let firstState = true;
      socket.onmessage = (e) => {
        const data = JSON.parse(e.data);
        if (data.error) {
          this.emit({ kind: 'notice', message: data.error });
          return;
        }
        if (data.role !== this.role) {
          this.stopped = true;
          socket.close();
          this.emit({ kind: 'notice', message: 'Open the link for your room role.' });
          return;
        }
        this.connected = true;
        this.retry = 500;
        this.receivedAt = Date.now();
        this.receivedAtMonotonic = performance.now();
        if (this.role === 'teacher' && this.state?.round !== data.round) recordLesson(data);
        this.state = this.receive(data);
        if (this.role === 'student' && data.classMode?.supportsStudentStatus) {
          if (this.readiness?.round !== data.round) this.readiness = undefined;
          else if (firstState) this.send('studentStatus', this.readiness);
        }
        firstState = false;
        if (data.classMode) remember(this.code, this.role);
        this.emit({ kind: 'state', state: this.state! });
      };
      socket.onclose = (e) => {
        if ([4001, 4002, 4003].includes(e.code)) this.finish(e.code === 4002, e.code === 4003);
        else this.reconnect();
      };
    } catch (error) {
      if (error instanceof RoomError && error.status === 410) this.finish();
      else if (error instanceof RoomError && error.status === 403 && this.role === 'student') this.finish(false, true);
      else if (error instanceof RoomError && [403, 409].includes(error.status))
        this.emit({ kind: 'notice', message: error.message });
      else this.reconnect();
    }
  }
}
let singleton: Connection | undefined;
export function activeRoom() {
  if (new URLSearchParams(location.search).has('class-demo')) return;
  if (singleton) return singleton.ended ? undefined : singleton;
  const params = new URLSearchParams(location.search);
  const direct = params.get('room');
  let saved: { code: string; role: Role } | null = null;
  try {
    saved = JSON.parse(sessionStorage.getItem(membership) ?? 'null');
  } catch {
    /* Solo can run without storage. */
  }
  const code = direct ?? saved?.code;
  if (!code || !/^[A-Z2-9]{6}$/.test(code)) return;
  const role = direct
    ? params.has('display')
      ? 'projector'
      : params.has('host')
        ? 'teacher'
        : 'student'
    : saved!.role;
  if (direct && role === 'projector' && location.hash) {
    sessionStorage.setItem(namespace(code) + role, location.hash.slice(1));
    history.replaceState(null, '', location.pathname + location.search);
  }
  return (singleton = new Connection(code, role));
}
