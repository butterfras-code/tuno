import { Doghouse } from '../src/apps/tunotes/engine/doghouse.ts';
import { instrumentPresets, instrumentRangePresets } from '../src/apps/tunotes/domain/presets.ts';
import type { Student } from './behavior.ts';
import type { Profile } from './classroom.ts';

export const ranges = [...instrumentPresets, ...instrumentRangePresets];
export interface ParticipantController {
  replace(profiles: Profile[]): void;
  controls(s: Student): boolean;
  waiting(s: Student, available: boolean): void;
}

// External devices have no modeled attention, practice timers or reaction draws.
// Giving back the seat re-enables the original synthetic traits on the chosen range.
export class DeviceController implements ParticipantController {
  index: number;
  range: string;
  enabled = true;
  name = '';
  constructor(index: number, range: string) {
    this.index = index;
    this.range = range;
  }
  replace(profiles: Profile[]) {
    const p = profiles[this.index],
      range = ranges.find((r) => r.id === this.range);
    if (!p || !range) throw Error('Choose an available seat and instrument range.');
    this.name = p.name;
    p.range = range;
    p.instrument = range.name.split(' — ')[0]!;
    p.code = 'You';
    p.difficulty = range.pool.map(() => 1);
  }
  controls(s: Student) {
    return this.enabled && s.p.name === this.name;
  }
  waiting(s: Student, available: boolean) {
    s.due = Infinity;
    if (!available) s.game = undefined;
    else s.game ??= new Doghouse(s.p.range, s.p.privateNotes);
  }
}
