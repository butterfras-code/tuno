import { FingeringPolicy } from '../../../shared/input/fingering-policy.ts';
import { OPEN_FINGERING, fingerHeld, isOpenFingering, type FingeringCode } from '../../../shared/input/fingering-code.ts';
import { acceptsFingering, fingeringFor, isPartialFingering, type FingeringConfiguration } from '../domain/fingering.ts';
import { inputInstruments } from '../domain/input.ts';
import { parsePitch, type SpelledPitch } from '../domain/notation.ts';
import { presets, type Preset } from '../domain/presets.ts';

/** `hold` lists the pads to have down. Nothing to hold means Open, which only ever follows a held note. */
export interface WarmUpNote { readonly pitch: SpelledPitch; readonly hold: readonly string[] }
const sequence = (...notes: readonly (readonly [string, string])[]): readonly WarmUpNote[] =>
  notes.map(([pitch, hold]) => ({ pitch: parsePitch(pitch), hold: [...hold] }));

// Hold, change while keeping a finger down, lift into Open, then set a hand again.
// Strings keep every lower finger down, the way the hand is taught to stay on the string.
const bassBrass = (octave: number) => sequence([`Eb${octave}`, '1'], [`D${octave}`, '12'], [`Bb${octave - 1}`, ''], [`C${octave}`, '13']);
const sequences: Readonly<Record<string, readonly WarmUpNote[]>> = {
  'trumpet-bb': sequence(['F4', '1'], ['E4', '12'], ['C4', ''], ['D4', '13']),
  // The horn rests in F. These all work without the thumb trigger, and the chart accepts each one.
  'horn-f': sequence(['F4', '1'], ['A4', '12'], ['G4', ''], ['D4', '1']),
  'euphonium-3': bassBrass(3), 'euphonium-4': bassBrass(3),
  'tuba-3': bassBrass(2), 'tuba-4': bassBrass(2),
  violin: sequence(['E4', '1'], ['F#4', '12'], ['D4', ''], ['G4', '123']),
  viola: sequence(['E4', '1'], ['F#4', '12'], ['D4', ''], ['G4', '123']),
  cello: sequence(['E3', '1'], ['F#3', '123'], ['D3', ''], ['G3', '1234']),
  'double-bass': sequence(['E3', '1'], ['F#3', '1234'], ['D3', ''], ['A3', '1']),
};

export interface WarmUpLesson {
  readonly value: string; readonly label: string; readonly chart: FingeringConfiguration;
  readonly notes: readonly WarmUpNote[];
  /** The instrument's first set. It supplies the clef, and fits when the student's own notes do not. */
  readonly starter: Preset;
}
/** `value` is an input choice, such as `tuba-4`. Piano and unknown instruments have no fingerings to warm up. */
export function warmUpLesson(value: string): WarmUpLesson | undefined {
  const item = inputInstruments.find(entry => entry.value === value);
  const chart = item && fingeringFor(item.instrument, item.valves);
  const notes = sequences[value], starter = presets.find(preset => preset.id === `${item?.instrument}-starter`);
  return item && chart && notes && starter ? { value, label: item.label, chart, notes, starter } : undefined;
}

/** A new note stays up at least this long before lifted fingers can answer it, so resting hands never skip one unseen. */
export const OPEN_SEEN_MS = 700;
/** Fingers must stay up this long, so passing through Open between two shapes is not an answer. */
export const OPEN_LIFTED_MS = 120;

export type Cue = 'hold' | 'keep' | 'lift';
export interface WarmUpPrompt { readonly text: string; readonly tone: '' | 'good' | 'miss'; /** Pads whose keys help here. */ readonly pads: readonly string[] }
const list = (labels: readonly string[]) => labels.length < 2 ? labels.join('') : `${labels.slice(0, -1).join(', ')} and ${labels.at(-1)}`;

/**
 * Four notes with no clock, score or saved result. Held notes use Practice's own recognition and timing.
 * Open has a different rule here from scored play: having every finger up is the whole answer, whichever way
 * the student got there. Nothing has to be pressed, so nobody can be stuck on an open note.
 */
export class FingeringWarmUp {
  readonly lesson: WarmUpLesson;
  private readonly changed: (event?: 'landed' | 'missed' | 'finished') => void;
  private readonly policy = new FingeringPolicy((code, token) => this.recognize(code, token.session, token.prompt));
  private session = 0;
  private code: FingeringCode = OPEN_FINGERING;
  /** What was already down when this note appeared. Lifting it one finger at a time is not a wrong answer. */
  private arrived: readonly string[] = [];
  /** The last shape pressed for this note and not yet recognized. */
  private attempt?: FingeringCode;
  private seen = false; private lifted = true; private visible = true;
  private seenTimer?: ReturnType<typeof setTimeout>; private liftTimer?: ReturnType<typeof setTimeout>;
  /** Finished until it starts, so pads can be mounted first. */
  finished = true;
  index = 0; lights = true; helped = false; missed = false;
  prompt: WarmUpPrompt = { text: '', tone: '', pads: [] };

  constructor(lesson: WarmUpLesson, changed: FingeringWarmUp['changed'] = () => {}) { this.lesson = lesson; this.changed = changed; }

  get note() { return this.finished ? undefined : this.lesson.notes[this.index]; }
  get showing() { return !this.finished && (this.lights || this.helped); }
  get held() { return this.lesson.chart.fingers.filter(finger => fingerHeld(this.code, finger.position)).map(finger => finger.label); }
  /** What each pad should do next, while the lights are on. */
  get cues(): ReadonlyMap<string, Cue> {
    const want = this.note?.hold ?? [], have = this.held;
    return new Map(this.showing ? [...want.map(label => [label, have.includes(label) ? 'keep' : 'hold'] as const),
      ...have.filter(label => !want.includes(label)).map(label => [label, 'lift'] as const)] : []);
  }

  start(lights: boolean) {
    this.session++; this.index = 0; this.lights = lights; this.finished = false;
    this.policy.cancel();
    this.present();
    if (lights) this.guide(); else this.say('Your turn. Take your time.');
    this.changed();
  }
  showMe() {
    if (this.finished) return;
    this.helped = true; this.guide(); this.changed();
  }
  /** A note that nobody can see waits. */
  setVisible(visible: boolean) {
    if (visible === this.visible) return;
    this.visible = visible; this.look();
  }
  /** Every change of the held fingers, including a reset when the window loses focus. */
  change(code: FingeringCode, intentional = true) {
    const before = this.held;
    this.code = code;
    const added = this.held.some(label => !before.includes(label));
    if (added) this.attempt = code;
    this.policy.change(code, intentional);
    clearTimeout(this.liftTimer); this.lifted = false;
    const open = isOpenFingering(code);
    if (open) {
      const own = this.session;
      this.liftTimer = setTimeout(() => { if (own !== this.session) return; this.lifted = true; this.openIfUp(); }, OPEN_LIFTED_MS);
    }
    if (this.finished || !this.note) return;
    const tapped = open && intentional && this.note.hold.length ? this.attempt : undefined;
    if (open) this.attempt = undefined;
    if (tapped) this.tooQuick(tapped); else this.guide();
    this.changed();
  }
  dispose() { this.session++; this.finished = true; this.policy.cancel(); clearTimeout(this.seenTimer); clearTimeout(this.liftTimer); }

  private say(text: string, tone: WarmUpPrompt['tone'] = '', pads: readonly string[] = []) { this.prompt = { text, tone, pads }; }
  private present() {
    this.arrived = this.held; this.attempt = undefined; this.missed = this.helped = false;
    this.policy.update({ session: this.session, prompt: this.index }, false);
    this.look();
  }
  private look() {
    clearTimeout(this.seenTimer); this.seen = false;
    if (!this.visible || this.finished) return;
    this.seenTimer = setTimeout(() => { this.seen = true; this.openIfUp(); }, OPEN_SEEN_MS);
  }
  private openIfUp() {
    if (this.seen && this.lifted && this.note && !this.note.hold.length && isOpenFingering(this.code)) this.land();
  }
  private recognize(code: FingeringCode, session: number, prompt: number) {
    const { note, lesson: { chart } } = this;
    if (!note || session !== this.session || prompt !== this.index) return;
    this.attempt = undefined;
    if (acceptsFingering(chart, note.pitch, code)) return this.land();
    // Still coming up from the last note, or still building this one.
    const lifting = !note.hold.length && this.held.every(label => this.arrived.includes(label));
    if (lifting || isPartialFingering(chart, note.pitch, code)) {
      if (this.showing) this.guide(); else this.say('Keep going…');
      return this.changed();
    }
    this.miss();
  }
  private miss() {
    this.missed = true;
    if (this.showing) this.guide('Not yet.'); else this.say('Not yet. Try again.', 'miss');
    this.changed('missed');
  }
  private tooQuick(code: FingeringCode) {
    if (acceptsFingering(this.lesson.chart, this.note!.pitch, code)) this.say('Hold it a little longer.', 'miss', this.showing ? this.note!.hold : []);
    else this.miss();
  }
  private land() {
    this.index++;
    if (this.index === this.lesson.notes.length) {
      this.finished = true; this.policy.cancel(); clearTimeout(this.seenTimer);
      this.say(this.lights ? 'You played all four.' : 'You’re ready.', 'good');
      return this.changed('finished');
    }
    this.present();
    if (this.lights) this.guide(); else this.say('Yes. Next one.', 'good');
    this.changed('landed');
  }
  /** One short instruction, from what is wanted and what is down now. */
  private guide(lead = '') {
    if (!this.showing || !this.note) return;
    const want = this.note.hold, have = this.held;
    const keep = want.filter(label => have.includes(label)), add = want.filter(label => !have.includes(label)), lift = have.filter(label => !want.includes(label));
    const say = (text: string) => this.say(lead ? `${lead} ${text}` : text, lead ? 'miss' : '', add);
    if (!want.length) say(!lift.length ? 'Fingers up. That’s Open.' : lift.length > 2 ? 'Lift them all.' : lift.length === 2 ? 'Lift both.' : `Lift ${lift[0]}.`);
    else if (lift.length) say(`Lift ${list(lift)}.${add.length ? ` Hold ${list(add)}.` : ''}`);
    else if (add.length) say(keep.length ? `Keep ${list(keep)} down. Add ${list(add)}.` : `Hold ${list(add)}.`);
    else this.say('Hold it…');
  }
}
