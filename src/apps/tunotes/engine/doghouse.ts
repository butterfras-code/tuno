import { acceptsNote, type NoteAnswer } from '../domain/fingering.ts';
import type { Preset } from '../domain/presets.ts';

/** Device-local mastery practice. Missed pitches return after three completed questions. */
export class Doghouse {
  correct = 0;
  prompt = 0;
  index = 0;
  reviews: {index: number; due: number}[] = [];
  private missed = false;
  readonly preset: Preset;
  private random: () => number;
  constructor(preset: Preset, random = Math.random) {
    this.preset = preset; this.random = random;
    if (!preset.pool.length) throw Error('Choose notes to practice.');
    this.choose();
  }
  get pitch() { return this.preset.pool[this.index]!; }
  answer(answer: NoteAnswer) {
    if (!acceptsNote(this.pitch, answer, this.preset.instrument)) { this.missed = true; return false; }
    this.correct++;
    if (this.missed) this.reviews.push({index:this.index, due:this.correct + 3});
    this.missed = false;
    this.choose();
    return true;
  }
  private choose() {
    const review = this.reviews.findIndex(r => r.due <= this.correct);
    this.index = review >= 0 ? this.reviews.splice(review,1)[0]!.index : Math.floor(this.random() * this.preset.pool.length);
    this.prompt++;
  }
}
