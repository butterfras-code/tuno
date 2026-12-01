import { supportedAnswer } from '../domain/answer-layout.ts';
import { acceptsNote, type FingeringConfiguration, type NoteAnswer } from '../domain/fingering.ts';
import { chromatic, diatonic, pitchAt, pitchLabel, spelling, type WrittenPitch } from '../domain/notation.ts';
import { clefForPitch, normalizePreset, type Preset } from '../domain/presets.ts';
import { expansionPlan, observe, weight, type NoteHistory } from './adaptive.ts';
import { disjointFingeringNeighbors } from './memory.ts';
import type { Observation } from './practice.ts';

export type YardTimerMode = '2m' | '5m' | 'endless';
export type YardPhase = 'playing' | 'paused' | 'victory' | 'over';
export type ThreatKind = 'acorn' | 'pinecone' | 'limb' | 'egg' | 'package';
export type FlyerKind = 'bird' | 'drone';
export type UpgradeId = 'tempo' | 'resonance' | 'ensemble' | 'dog-food' | 'fermata' | 'fortissimo';

export const YARD_CONFIG = Object.freeze({
  width: 1000,
  height: 540,
  canopyY: 106,
  hitY: 425,
  grassY: 448,
  slotX: [395, 605, 185, 815] as const,
  queueCapacity: 10,
  minQueueVisible: 4,
  leadPatience: 10,
  recruitPatience: 5,
  maxDogs: 4,
  baseReward: 10,
  wrongPenalty: 4,
  patienceHealRatio: 0.1,
  durations: { '2m': 120_000, '5m': 300_000, endless: null } as const,
  adaptiveWindow: 10,
  adaptiveMinAnswers: 8,
  adaptiveAccuracy: 0.875,
  adaptiveMinStreak: 3,
  startSquirrels: 2,
  maxSquirrels: 10,
  maxFlyers: 6,
  squirrelEverySec: 21,
  firstSpawnLeadSec: 6,
  lateSquirrelEverySec: 55,
  squirrelEveryNotes: 16,
  baseSquirrelCadenceMs: 2450,
  minSquirrelCadenceMs: 850,
  cadenceDecaySec: 260,
  baseFireMs: 1450,
  projectileSpeed: 600,
  bounceRange: 560,
  upgrades: {
    tempo: { baseCost: 25, factor: 1.45, maxLevel: 8 },
    resonance: { baseCost: 35, factor: 1.55, maxLevel: 6 },
    ensemble: { baseCost: 60, factor: 1.6 },
    'dog-food': { baseCost: 25, factor: 1.35, maxPatienceBoost: 0.1, healRatio: 0.25 },
    fermata: { baseCost: 25, factor: 1.4, durationMs: 5000, cooldownMs: 1500 },
    fortissimo: { baseCost: 35, factor: 1.4, damage: 8, pushbackY: 180, cooldownMs: 1500 },
  } as const,
});

export const yardPack = ['Uno', 'Daisy', 'Trooper', 'Percy'] as const;
export type PackMember = typeof yardPack[number];

export interface YardDog {
  member: PackMember;
  readonly slot: number;
  readonly x: number;
  active: boolean;
  patience: number;
  maxPatience: number;
  stunMs: number;
  fireCooldownMs: number;
  lastShotAt: number;
}

export interface YardSquirrel {
  readonly id: number;
  x: number;
  y: number;
  targetX: number;
  dropTimerMs: number;
  windupMs: number;
  pendingDrop: YardThreat | null;
}

export interface YardThreat {
  readonly id: number;
  readonly kind: ThreatKind;
  x: number;
  y: number;
  speed: number;
  hp: number;
  maxHp: number;
  annoyance: number;
  stunMs: number;
  hitFlashMs: number;
  scale?: number;
  mega?: boolean;
}

export interface YardFlyer {
  readonly id: number;
  readonly kind: FlyerKind;
  x: number;
  y: number;
  vx: number;
  dropX: number;
  dropped: boolean;
  payloadHp: number;
  payloadSpeed: number;
  payloadAnnoyance: number;
  payloadStunMs: number;
  payloadScale: number;
  payloadMega: boolean;
  bobPhase: number;
}

export interface YardProjectile {
  readonly id: number;
  readonly sourceSlot: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetId: number;
  speed: number;
  damage: number;
  bouncesLeft: number;
  reboundMs: number;
  trail: { x: number; y: number }[];
}

export interface YardEvent {
  type:
    | 'correct'
    | 'wrong'
    | 'expanded'
    | 'range-changed'
    | 'shot'
    | 'hit'
    | 'destroy'
    | 'bonk'
    | 'retreat'
    | 'squirrel'
    | 'upgrade'
    | 'fermata'
    | 'fortissimo'
    | 'victory'
    | 'over';
  treatsDelta?: number;
  addedNotes?: readonly WrittenPitch[];
  multiplier?: number;
  slot?: number;
  x?: number;
  y?: number;
  kind?: ThreatKind;
  mega?: boolean;
  upgrade?: UpgradeId;
  pitch?: WrittenPitch;
}

export interface UpgradeStatus {
  id: UpgradeId;
  label: string;
  key: '1' | '2' | '3' | '4' | '5' | '6';
  cost: number;
  level: number;
  maxLevel?: number;
  affordable: boolean;
  enabled: boolean;
  detail: string;
}

const round2 = (value: number) => Math.round(value * 100) / 100;
const round4 = (value: number) => Math.round(value * 10_000) / 10_000;
const round5 = (value: number) => Math.round(value / 5) * 5;

/** Pool-size Treat multiplier, clamped at 0.7x minimum and 2.0x maximum. */
export function poolMultiplier(poolSize: number): number {
  if (poolSize <= 5) return 0.7;
  if (poolSize <= 8) return Math.max(0.7, round2(0.5 + ((poolSize - 5) / 3) * 0.5));
  if (poolSize <= 15) return round2(1 + ((poolSize - 8) / 7) * 0.5);
  if (poolSize < 30) return round2(1.5 + ((poolSize - 15) / 15) * 0.5);
  return 2;
}

/** Outward diatonic expansion steps for both catalog presets and custom ranges. */
export function yardExpansionPlan(preset: Preset, chart?: FingeringConfiguration, namesOnly = !chart): readonly (readonly WrittenPitch[])[] {
  const existing = new Set(preset.pool.map(pitchLabel));
  const chartFilter = (pitch: WrittenPitch) => !chart || Boolean(chart.pitches[chromatic(pitch)]?.length);
  const catalog = expansionPlan(preset);
  if (catalog.length) {
    return catalog
      .map(group => group.filter(p => !existing.has(pitchLabel(p)) && chartFilter(p)))
      .filter(group => group.length > 0);
  }
  const enabledClefs = preset.availableClefs?.length ? preset.availableClefs : [preset.clef];
  const minDi = Math.max(0, Math.min(...enabledClefs.map(clef => diatonic(pitchAt(-8, clef)))));
  const maxDi = Math.min(62, Math.max(...enabledClefs.map(clef => diatonic(pitchAt(16, clef)))));
  const toPitch = (value: number): WrittenPitch => ({
    letter: (['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const)[value % 7]!,
    accidental: 0,
    octave: Math.floor(value / 7),
  });
  const baseRange: readonly [string, string] = [
    pitchLabel(toPitch(Math.min(minDi, ...preset.pool.map(diatonic)))),
    pitchLabel(toPitch(Math.max(maxDi, ...preset.pool.map(diatonic)))),
  ];
  let envelope: Preset;
  try {
    envelope = normalizePreset({
      ...preset,
      range: baseRange,
      ...(preset.editorVersion === 2
        ? {}
        : { exactRange: true, ledgerBelow: undefined, ledgerAbove: undefined }),
    }, { legacySpellings: !namesOnly });
  } catch {
    return [];
  }
  const low = Math.min(...preset.pool.map(diatonic));
  const high = Math.max(...preset.pool.map(diatonic));
  const groups = new Map<number, WrittenPitch[]>();
  for (const pitch of envelope.pool) {
    const label = pitchLabel(pitch);
    if (existing.has(label) || (namesOnly && !supportedAnswer(pitch)) || !chartFilter(pitch)) continue;
    const pos = diatonic(pitch);
    if (pos < low || pos > high) groups.set(pos, [...(groups.get(pos) ?? []), pitch]);
  }
  const lower = [...groups.keys()].filter(pos => pos < low).sort((a, b) => b - a);
  const upper = [...groups.keys()].filter(pos => pos > high).sort((a, b) => a - b);
  const plan: WrittenPitch[][] = [];
  while (lower.length || upper.length) {
    if (lower.length) plan.push(groups.get(lower.shift()!)!);
    if (upper.length) plan.push(groups.get(upper.shift()!)!);
  }
  return plan;
}

export interface YardGuardOptions {
  preset: Preset;
  namesOnly?: boolean;
  timerMode?: YardTimerMode;
  adaptive?: boolean;
  chart?: FingeringConfiguration;
  random?: () => number;
}

/** Pure deterministic simulation for Yard Guard note reading, economy, and defense. */
export class YardGuard {
  preset: Preset;
  chart?: FingeringConfiguration;
  readonly timerMode: YardTimerMode;
  readonly adaptive: boolean;
  private readonly random: () => number;
  private plan: readonly (readonly WrittenPitch[])[] = [];
  private expansionCount = 0;
  private noteHistory: NoteHistory = {};
  private recent: Observation[] = [];
  private sinceExpansion = 0;
  private nextEntityId = 1;
  private maxedElapsedMs = 0;
  private flyerTimerMs = 1400;
  private pendingEvents: YardEvent[] = [];

  phase: YardPhase = 'playing';
  elapsedMs = 0;
  treats = 0;
  treatsEarned = 0;
  attempts = 0;
  correct = 0;
  streak = 0;
  bestStreak = 0;
  threatsCleared = 0;

  tempoLevel = 0;
  resonanceLevel = 0;
  ensemblePurchases = 0;
  dogFoodCount = 0;
  fermataUses = 0;
  fortissimoUses = 0;
  fermataRemainingMs = 0;
  fermataCooldownMs = 0;
  fortissimoCooldownMs = 0;

  readonly dogs: YardDog[];
  readonly squirrels: YardSquirrel[] = [];
  readonly flyers: YardFlyer[] = [];
  readonly threats: YardThreat[] = [];
  readonly projectiles: YardProjectile[] = [];
  readonly queue: WrittenPitch[] = [];

  constructor(options: YardGuardOptions) {
    this.preset = options.preset;
    this.chart = options.chart;
    this.timerMode = options.timerMode ?? '2m';
    this.adaptive = options.adaptive ?? false;
    this.random = options.random ?? Math.random;
    this.plan = this.adaptive ? yardExpansionPlan(this.preset, this.chart, options.namesOnly) : [];

    this.dogs = YARD_CONFIG.slotX.map((x, slot) => ({
      slot,
      x,
      member: yardPack[slot]!,
      active: slot === 0,
      patience: slot === 0 ? YARD_CONFIG.leadPatience : 0,
      maxPatience: slot === 0 ? YARD_CONFIG.leadPatience : YARD_CONFIG.recruitPatience,
      stunMs: 0,
      fireCooldownMs: 0,
      lastShotAt: -1000,
    }));

    this.refillQueue();
    this.syncSquirrels(true);
  }

  get durationMs(): number | null {
    return YARD_CONFIG.durations[this.timerMode];
  }

  get remainingMs(): number | null {
    return this.durationMs === null ? null : Math.max(0, this.durationMs - this.elapsedMs);
  }

  get wave(): number {
    return Math.floor(this.elapsedMs / 30_000) + 1;
  }

  get activeDogs(): YardDog[] {
    return this.dogs.filter(dog => dog.active);
  }

  get isPackMaxed(): boolean {
    return (
      this.activeDogs.length >= YARD_CONFIG.maxDogs
      && this.tempoLevel >= YARD_CONFIG.upgrades.tempo.maxLevel
      && this.resonanceLevel >= YARD_CONFIG.upgrades.resonance.maxLevel
    );
  }

  /** Expected HP/s output of the active tree-canopy squirrels. */
  get squirrelBaselineDps(): number {
    const s = this.elapsedMs / 1000;
    const cd = this.squirrelFireIntervalMs();
    const windup = Math.max(240, Math.round(420 - s * 0.75));
    const dropsPerSec = this.squirrels.length / ((cd + windup) / 1000);
    const limb = s < 38 ? 0 : Math.min(0.24, 0.08 + (s - 38) / 620);
    const pine = s < 14 ? 0 : Math.min(0.42, 0.18 + (s - 14) / 460);
    const acorn = 1 - limb - pine;
    const pineHp = 3 + Math.floor(Math.max(0, s - 180) / 95);
    const baseLimbHp = 8 + Math.floor(Math.max(0, s - 70) / 65);
    return dropsPerSec * (acorn + pine * pineHp + limb * (baseLimbHp * 1.07));
  }

  /** Current effective pack DPS potential plus hoarded unspent Treats before maxing out. */
  get packPotentialDps(): number {
    const rawPack = this.activeDogs.length * (1000 / this.fireIntervalMs()) * (1 + this.resonanceLevel * 0.85);
    const bankedPower = this.isPackMaxed ? 0 : Math.min(18, Math.max(0, this.treats - 60) * 0.04);
    return rawPack + bankedPower;
  }

  /** Additional HP/s allocated to Birds & Drones to bridge overpower gaps and pressure maxed packs. */
  get skyPressureDps(): number {
    const s = this.elapsedMs / 1000;
    const surplus = Math.max(0, this.packPotentialDps - this.squirrelBaselineDps * 1.15 - 2.0);
    if (s < 18 && surplus < 3) return 0;
    const gapShare = Math.min(0.85, 0.35 + (s / 240) * 0.5);
    const gapFill = surplus * gapShare;
    const maxSec = this.maxedElapsedMs / 1000;
    const maxOverdrive = maxSec > 0 ? 8 + maxSec * 0.72 : 0;
    const lateOverdrive = s > 240 ? (s - 240) * 0.25 : 0;
    return gapFill + maxOverdrive + lateOverdrive;
  }

  get activePool(): readonly WrittenPitch[] {
    if (!this.adaptive || !this.expansionCount) return this.preset.pool;
    const seen = new Set(this.preset.pool.map(pitchLabel));
    const result = [...this.preset.pool];
    for (const group of this.plan.slice(0, this.expansionCount)) {
      for (const pitch of group) {
        const label = pitchLabel(pitch);
        if (!seen.has(label)) {
          seen.add(label);
          result.push(pitch);
        }
      }
    }
    return result;
  }

  get multiplier(): number {
    return poolMultiplier(this.activePool.length);
  }

  get rewardPerNote(): number {
    return Math.round(YARD_CONFIG.baseReward * this.multiplier);
  }

  get currentPitch(): WrittenPitch {
    return this.queue[0]!;
  }

  get accuracy(): number | null {
    return this.attempts ? this.correct / this.attempts : null;
  }

  get queueEntries(): { pitch: WrittenPitch; clef: ReturnType<typeof clefForPitch> }[] {
    return this.queue.map(pitch => ({ pitch, clef: clefForPitch(this.preset, pitch) }));
  }

  get needsRangeNudge(): boolean {
    const active = this.activeDogs;
    if (!active.length) return false;
    const avgRatio = active.reduce((sum, dog) => sum + dog.patience / dog.maxPatience, 0) / active.length;
    const lowestRatio = Math.min(...active.map(dog => dog.patience / dog.maxPatience));
    const recent6 = this.recent.slice(-6);
    const recentMisses = recent6.filter(o => !o.correct).length;
    const cheapest = Math.min(...this.upgradeStatuses().filter(u => u.enabled).map(u => u.cost), Infinity);
    return (lowestRatio < 0.38 && recentMisses >= 2) || (avgRatio < 0.5 && this.treats < cheapest);
  }

  consumeEvents(): YardEvent[] {
    return this.pendingEvents.splice(0);
  }

  private sampleIndex(length: number): number {
    const sample = this.random();
    if (!Number.isFinite(sample) || sample < 0 || sample >= 1) return Math.floor(Math.random() * length);
    return Math.floor(sample * length);
  }

  private drawPitch(previous?: WrittenPitch): WrittenPitch {
    const pool = this.activePool;
    let candidates: readonly WrittenPitch[] = pool;
    if (previous && pool.length > 1) {
      const prevLabel = pitchLabel(previous);
      const nonRepeat = pool.filter(p => pitchLabel(p) !== prevLabel);
      if (nonRepeat.length) candidates = nonRepeat;
    }
    if (previous && this.chart) {
      const prevInPool = pool.find(p => pitchLabel(p) === pitchLabel(previous));
      if (prevInPool) {
        const disjoint = disjointFingeringNeighbors(pool, this.chart).get(prevInPool) ?? [];
        const disjointSet = new Set(disjoint.map(pitchLabel));
        const filtered = candidates.filter(p => disjointSet.has(pitchLabel(p)));
        if (filtered.length) candidates = filtered;
      }
    }
    if (this.adaptive) {
      const totalWeight = candidates.reduce((sum, pitch) => sum + weight(this.noteHistory[pitchLabel(pitch)]), 0);
      let cursor = this.random();
      if (!Number.isFinite(cursor) || cursor < 0 || cursor >= 1) cursor = Math.random();
      cursor *= totalWeight;
      for (const pitch of candidates) {
        cursor -= weight(this.noteHistory[pitchLabel(pitch)]);
        if (cursor < 0) return pitch;
      }
    }
    return candidates[this.sampleIndex(candidates.length)]!;
  }

  private refillQueue() {
    while (this.queue.length < YARD_CONFIG.queueCapacity) {
      this.queue.push(this.drawPitch(this.queue.at(-1)));
    }
  }

  /** Replace preset/chart mid-run, revalidating the queue in place and rescaling multiplier. */
  setRange(preset: Preset, chart?: FingeringConfiguration, namesOnly = !chart) {
    this.preset = preset;
    this.chart = chart;
    this.expansionCount = 0;
    this.sinceExpansion = 0;
    this.plan = this.adaptive ? yardExpansionPlan(preset, chart, namesOnly) : [];
    const allowed = new Set(this.activePool.map(pitchLabel));
    for (let i = 0; i < this.queue.length; i++) {
      if (!allowed.has(pitchLabel(this.queue[i]!))) {
        this.queue[i] = this.drawPitch(i > 0 ? this.queue[i - 1] : undefined);
      }
    }
    this.refillQueue();
    this.pendingEvents.push({ type: 'range-changed', multiplier: this.multiplier });
  }

  pause() {
    if (this.phase === 'playing') this.phase = 'paused';
  }

  resume() {
    if (this.phase === 'paused') this.phase = 'playing';
  }

  /** Answer the front note in the queue strictly in sequence. */
  answer(noteAnswer: NoteAnswer): boolean {
    if (this.phase !== 'playing') return false;
    const target = this.queue[0]!;
    const ok = acceptsNote(target, noteAnswer, this.chart?.instrument ?? this.preset.instrument);
    const observation: Observation = {
      pitch: target,
      answer: noteAnswer,
      correct: ok,
      responseMs: 0,
      activity: 'practice',
      preset: this.preset.id,
    };
    this.noteHistory = observe(this.noteHistory, observation);
    this.recent = [...this.recent, observation].slice(-YARD_CONFIG.adaptiveWindow);
    this.attempts++;

    if (ok) {
      this.correct++;
      this.streak++;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      this.sinceExpansion++;
      const gained = this.rewardPerNote;
      this.treats += gained;
      this.treatsEarned += gained;
      for (const dog of this.activeDogs) {
        dog.patience = Math.min(dog.maxPatience, round4(dog.patience + dog.maxPatience * YARD_CONFIG.patienceHealRatio));
      }
      this.queue.shift();
      this.refillQueue();
      this.pendingEvents.push({ type: 'correct', treatsDelta: gained, pitch: target });

      if (this.adaptive && this.expansionCount < this.plan.length) {
        const recentWindow = this.recent.slice(-YARD_CONFIG.adaptiveMinAnswers);
        const accuracy = recentWindow.length ? recentWindow.filter(item => item.correct).length / recentWindow.length : 0;
        if (
          this.sinceExpansion >= YARD_CONFIG.adaptiveMinAnswers
          && recentWindow.length >= YARD_CONFIG.adaptiveMinAnswers
          && accuracy >= YARD_CONFIG.adaptiveAccuracy
          && this.streak >= YARD_CONFIG.adaptiveMinStreak
        ) {
          const added = this.plan[this.expansionCount] ?? [];
          if (added.length) {
            this.expansionCount++;
            this.sinceExpansion = 0;
            this.pendingEvents.push({ type: 'expanded', addedNotes: added, multiplier: this.multiplier });
          }
        }
      }
      return true;
    }

    this.streak = 0;
    const lost = Math.min(this.treats, YARD_CONFIG.wrongPenalty);
    this.treats = Math.max(0, this.treats - YARD_CONFIG.wrongPenalty);
    this.pendingEvents.push({ type: 'wrong', treatsDelta: -lost, pitch: target });
    return false;
  }

  upgradeCost(id: UpgradeId): number {
    switch (id) {
      case 'tempo':
        return round5(YARD_CONFIG.upgrades.tempo.baseCost * YARD_CONFIG.upgrades.tempo.factor ** this.tempoLevel);
      case 'resonance':
        return round5(YARD_CONFIG.upgrades.resonance.baseCost * YARD_CONFIG.upgrades.resonance.factor ** this.resonanceLevel);
      case 'ensemble':
        return round5(YARD_CONFIG.upgrades.ensemble.baseCost * YARD_CONFIG.upgrades.ensemble.factor ** this.ensemblePurchases);
      case 'dog-food':
        return round5(YARD_CONFIG.upgrades['dog-food'].baseCost * YARD_CONFIG.upgrades['dog-food'].factor ** this.dogFoodCount);
      case 'fermata':
        return round5(YARD_CONFIG.upgrades.fermata.baseCost * YARD_CONFIG.upgrades.fermata.factor ** this.fermataUses);
      case 'fortissimo':
        return round5(YARD_CONFIG.upgrades.fortissimo.baseCost * YARD_CONFIG.upgrades.fortissimo.factor ** this.fortissimoUses);
    }
  }

  upgradeStatuses(): UpgradeStatus[] {
    const list: Omit<UpgradeStatus, 'affordable'>[] = [
      {
        id: 'tempo',
        label: 'Tempo',
        key: '1',
        cost: this.upgradeCost('tempo'),
        level: this.tempoLevel,
        maxLevel: YARD_CONFIG.upgrades.tempo.maxLevel,
        enabled: this.tempoLevel < YARD_CONFIG.upgrades.tempo.maxLevel,
        detail: this.tempoLevel >= YARD_CONFIG.upgrades.tempo.maxLevel ? 'Max speed' : `Lv ${this.tempoLevel + 1} fire rate`,
      },
      {
        id: 'resonance',
        label: 'Resonance',
        key: '2',
        cost: this.upgradeCost('resonance'),
        level: this.resonanceLevel,
        maxLevel: YARD_CONFIG.upgrades.resonance.maxLevel,
        enabled: this.resonanceLevel < YARD_CONFIG.upgrades.resonance.maxLevel,
        detail: this.resonanceLevel >= YARD_CONFIG.upgrades.resonance.maxLevel ? 'Max bounces' : `${this.resonanceLevel + 1} bounce${this.resonanceLevel ? 's' : ''}`,
      },
      {
        id: 'ensemble',
        label: 'Ensemble',
        key: '3',
        cost: this.upgradeCost('ensemble'),
        level: this.activeDogs.length,
        maxLevel: YARD_CONFIG.maxDogs,
        enabled: this.activeDogs.length < YARD_CONFIG.maxDogs,
        detail: this.activeDogs.length >= YARD_CONFIG.maxDogs ? 'Pack full (4)' : `Recruit a dog (${this.activeDogs.length}/4)`,
      },
      {
        id: 'dog-food',
        label: 'Dog Food',
        key: '4',
        cost: this.upgradeCost('dog-food'),
        level: this.dogFoodCount,
        enabled: this.activeDogs.length > 0,
        detail: this.dogFoodCount ? `Lv ${this.dogFoodCount} · +10% max` : '+10% max & heal',
      },
      {
        id: 'fermata',
        label: 'Fermata',
        key: '5',
        cost: this.upgradeCost('fermata'),
        level: this.fermataUses,
        enabled: this.fermataRemainingMs <= 0 && this.fermataCooldownMs <= 0,
        detail: this.fermataRemainingMs > 0 ? 'Frozen!' : this.fermataCooldownMs > 0 ? 'Cooling' : 'Freeze 5s',
      },
      {
        id: 'fortissimo',
        label: 'Fortissimo',
        key: '6',
        cost: this.upgradeCost('fortissimo'),
        level: this.fortissimoUses,
        enabled: this.fortissimoCooldownMs <= 0,
        detail: this.fortissimoCooldownMs > 0 ? 'Cooling' : 'Blast all',
      },
    ];
    return list.map(item => ({ ...item, affordable: item.enabled && this.treats >= item.cost }));
  }

  buy(id: UpgradeId): boolean {
    if (this.phase !== 'playing') return false;
    const status = this.upgradeStatuses().find(item => item.id === id);
    if (!status || !status.affordable) return false;

    this.treats -= status.cost;
    switch (id) {
      case 'tempo':
        this.tempoLevel++;
        this.pendingEvents.push({ type: 'upgrade', upgrade: id });
        return true;
      case 'resonance':
        this.resonanceLevel++;
        this.pendingEvents.push({ type: 'upgrade', upgrade: id });
        return true;
      case 'ensemble': {
        const vacant = this.dogs.find(dog => !dog.active);
        if (!vacant) return false;
        const active = this.activeDogs;
        const remaining = yardPack.filter(member => !active.some(dog => dog.member === member));
        vacant.member = remaining[this.sampleIndex(remaining.length)]!;
        vacant.active = true;
        vacant.maxPatience = YARD_CONFIG.recruitPatience;
        vacant.patience = YARD_CONFIG.recruitPatience;
        vacant.stunMs = 0;
        vacant.fireCooldownMs = 200;
        this.ensemblePurchases++;
        this.pendingEvents.push({ type: 'upgrade', upgrade: id, slot: vacant.slot, x: vacant.x, y: YARD_CONFIG.grassY });
        return true;
      }
      case 'dog-food': {
        this.dogFoodCount++;
        const { maxPatienceBoost, healRatio } = YARD_CONFIG.upgrades['dog-food'];
        for (const dog of this.activeDogs) {
          dog.maxPatience = round4(dog.maxPatience * (1 + maxPatienceBoost));
          dog.patience = Math.min(dog.maxPatience, round4(dog.patience + dog.maxPatience * healRatio));
          dog.stunMs = 0;
        }
        this.pendingEvents.push({ type: 'upgrade', upgrade: id });
        return true;
      }
      case 'fermata':
        this.fermataUses++;
        this.fermataRemainingMs = YARD_CONFIG.upgrades.fermata.durationMs;
        this.pendingEvents.push({ type: 'fermata', upgrade: id });
        return true;
      case 'fortissimo':
        this.fortissimoUses++;
        this.fortissimoCooldownMs = YARD_CONFIG.upgrades.fortissimo.cooldownMs;
        this.triggerFortissimo();
        return true;
    }
  }

  private triggerFortissimo() {
    const { damage, pushbackY } = YARD_CONFIG.upgrades.fortissimo;
    for (let i = this.threats.length - 1; i >= 0; i--) {
      const threat = this.threats[i]!;
      threat.hp -= damage;
      threat.hitFlashMs = 240;
      if (threat.hp <= 0) {
        this.threats.splice(i, 1);
        this.threatsCleared++;
        this.pendingEvents.push({ type: 'destroy', x: threat.x, y: threat.y, kind: threat.kind, mega: threat.mega });
      } else {
        threat.y = Math.max(YARD_CONFIG.canopyY + 12, threat.y - pushbackY);
      }
    }
    for (const squirrel of this.squirrels) {
      squirrel.windupMs = 0;
      squirrel.pendingDrop = null;
    }
    this.pendingEvents.push({ type: 'fortissimo', upgrade: 'fortissimo' });
  }

  private targetSquirrelCount(): number {
    const s = this.elapsedMs / 1000;
    const {
      startSquirrels,
      maxSquirrels,
      squirrelEverySec,
      firstSpawnLeadSec,
      lateSquirrelEverySec,
      squirrelEveryNotes,
    } = YARD_CONFIG;
    const byTime = s <= 120
      ? startSquirrels + Math.floor((s + firstSpawnLeadSec) / squirrelEverySec)
      : startSquirrels + Math.floor((120 + firstSpawnLeadSec) / squirrelEverySec) + Math.floor((s - 120) / lateSquirrelEverySec);
    const byNotes = startSquirrels + Math.floor(this.correct / squirrelEveryNotes);
    return Math.min(maxSquirrels, Math.max(byTime, byNotes));
  }

  private squirrelFireIntervalMs(): number {
    const s = this.elapsedMs / 1000;
    return Math.max(
      YARD_CONFIG.minSquirrelCadenceMs,
      YARD_CONFIG.baseSquirrelCadenceMs * Math.exp(-s / YARD_CONFIG.cadenceDecaySec),
    );
  }

  private rollThreatKind(): ThreatKind {
    const s = this.elapsedMs / 1000;
    const roll = this.random();
    const limbChance = s < 38 ? 0 : Math.min(0.24, 0.08 + (s - 38) / 620);
    const pineconeChance = s < 14 ? 0 : Math.min(0.42, 0.18 + (s - 14) / 460);
    if (roll < limbChance) return 'limb';
    if (roll < limbChance + pineconeChance) return 'pinecone';
    return 'acorn';
  }

  private createThreat(kind: ThreatKind, x: number): YardThreat {
    const s = this.elapsedMs / 1000;
    const speedScale = 1 + Math.min(1.15, s / 230);
    const pineconeBonusHp = Math.floor(Math.max(0, s - 180) / 95);
    const limbBonusHp = Math.floor(Math.max(0, s - 70) / 65);
    let spec: { hp: number; speed: number; annoyance: number; stunMs: number; scale: number; mega: boolean };
    if (kind === 'limb') {
      const baseHp = 8 + limbBonusHp;
      const megaChance = s < 48 ? 0 : Math.min(0.14, 0.08 + (s - 48) / 2400);
      const sizeRoll = this.random();
      if (sizeRoll < megaChance) {
        spec = { hp: Math.round(baseHp * 2.0), speed: 35, annoyance: 4.5, stunMs: 1550, scale: 1.65, mega: true };
      } else if (sizeRoll < megaChance + 0.18) {
        spec = { hp: Math.round(baseHp * 1.35), speed: 40, annoyance: 3.5, stunMs: 1380, scale: 1.3, mega: false };
      } else if (sizeRoll < megaChance + 0.50) {
        spec = { hp: Math.max(5, Math.round(baseHp * 0.7)), speed: 50, annoyance: 2.2, stunMs: 1050, scale: 0.76, mega: false };
      } else {
        spec = { hp: baseHp, speed: 44, annoyance: 3.0, stunMs: 1250, scale: 1.0, mega: false };
      }
    } else if (kind === 'pinecone') {
      spec = { hp: 3 + pineconeBonusHp, speed: 65, annoyance: 1.8, stunMs: 900, scale: 1, mega: false };
    } else {
      spec = { hp: 1, speed: 88, annoyance: 1.0, stunMs: 600, scale: 1, mega: false };
    }
    return {
      id: this.nextEntityId++,
      kind,
      x,
      y: YARD_CONFIG.canopyY,
      speed: spec.speed * speedScale,
      hp: spec.hp,
      maxHp: spec.hp,
      annoyance: spec.annoyance,
      stunMs: spec.stunMs,
      hitFlashMs: 0,
      scale: spec.scale,
      mega: spec.mega,
    };
  }

  private pickDropX(slotHint = 0): number {
    const active = this.activeDogs;
    if (!active.length) return YARD_CONFIG.width / 2;
    const chosen = active[this.sampleIndex(active.length)]!;
    const spread = (this.random() - 0.5) * 240 + ((slotHint % 3) - 1) * 44;
    return Math.max(76, Math.min(YARD_CONFIG.width - 76, chosen.x + spread));
  }

  private syncSquirrels(initial = false) {
    const target = this.targetSquirrelCount();
    while (this.squirrels.length < target) {
      const idx = this.squirrels.length;
      const x = 110 + ((idx * 179 + 50) % 780);
      const y = 52 + (idx % 2) * 20;
      this.squirrels.push({
        id: this.nextEntityId++,
        x,
        y,
        targetX: this.pickDropX(idx),
        dropTimerMs: initial ? 250 + idx * 450 : 250 + this.random() * 450,
        windupMs: 0,
        pendingDrop: null,
      });
      if (!initial) {
        this.pendingEvents.push({ type: 'squirrel', x, y });
      }
    }
  }

  private fireIntervalMs(): number {
    return YARD_CONFIG.baseFireMs / (1 + 0.25 * this.tempoLevel);
  }

  private selectProjectileTarget(): YardThreat | undefined {
    if (!this.threats.length) return undefined;
    const incoming = new Map<number, number>();
    for (const proj of this.projectiles) {
      incoming.set(proj.targetId, (incoming.get(proj.targetId) ?? 0) + proj.damage);
    }
    const sorted = [...this.threats].sort((a, b) => b.y - a.y);
    return sorted.find(threat => threat.hp > (incoming.get(threat.id) ?? 0)) ?? sorted[0];
  }

  private stepFlyers(dt: number, s: number) {
    const skyDps = this.skyPressureDps;
    if (skyDps >= 1.2) {
      this.flyerTimerMs -= dt;
      if (this.flyerTimerMs <= 0 && this.flyers.length < YARD_CONFIG.maxFlyers) {
        const droneChance = skyDps < 4.5 ? 0 : Math.min(0.65, 0.22 + (skyDps - 4.5) / 34);
        const isDrone = this.random() < droneChance;
        const desiredIntervalSec = Math.max(0.75, Math.min(4.8, (isDrone ? 14 : 6) / skyDps));
        const hpForBudget = skyDps * desiredIntervalSec;
        const speedScale = 1 + Math.min(1.15, s / 230);

        let payloadHp: number;
        let payloadSpeed: number;
        let payloadAnnoyance: number;
        let payloadStunMs: number;
        let payloadScale: number;
        let payloadMega: boolean;
        if (isDrone) {
          const isHeavyBox = this.random() < Math.min(0.28, 0.1 + Math.max(0, skyDps - 12) / 140);
          payloadHp = Math.max(10, Math.round(hpForBudget * (isHeavyBox ? 1.55 : 1.15)));
          payloadSpeed = (isHeavyBox ? 52 : 62) * speedScale;
          payloadAnnoyance = isHeavyBox ? 4.8 : 3.8;
          payloadStunMs = isHeavyBox ? 1600 : 1400;
          payloadScale = isHeavyBox ? 1.35 : 1;
          payloadMega = isHeavyBox;
        } else {
          payloadHp = Math.max(3, Math.round(Math.min(18, Math.max(4, hpForBudget * 0.65))));
          payloadSpeed = 114 * speedScale;
          payloadAnnoyance = 2.2;
          payloadStunMs = 950;
          payloadScale = 1;
          payloadMega = false;
        }

        const fromLeft = this.random() < 0.5;
        const idx = this.flyers.length;
        this.flyers.push({
          id: this.nextEntityId++,
          kind: isDrone ? 'drone' : 'bird',
          x: fromLeft ? -45 : YARD_CONFIG.width + 45,
          y: isDrone ? 78 + (idx % 2) * 18 : 94 + (idx % 2) * 18,
          vx: (isDrone ? 185 : 270) * (fromLeft ? 1 : -1),
          dropX: this.pickDropX(idx),
          dropped: false,
          payloadHp,
          payloadSpeed,
          payloadAnnoyance,
          payloadStunMs,
          payloadScale,
          payloadMega,
          bobPhase: this.random() * Math.PI * 2,
        });
        this.flyerTimerMs = desiredIntervalSec * 1000 * (0.82 + this.random() * 0.36);
      }
    } else {
      this.flyerTimerMs = Math.min(this.flyerTimerMs, 1200);
    }

    for (let i = this.flyers.length - 1; i >= 0; i--) {
      const flyer = this.flyers[i]!;
      const prevX = flyer.x;
      flyer.x += (flyer.vx * dt) / 1000;
      flyer.bobPhase += (dt / 1000) * (flyer.kind === 'bird' ? 14 : 24);
      const crossed = flyer.vx > 0 ? prevX <= flyer.dropX && flyer.x >= flyer.dropX : prevX >= flyer.dropX && flyer.x <= flyer.dropX;
      if (!flyer.dropped && crossed) {
        flyer.dropped = true;
        this.threats.push({
          id: this.nextEntityId++,
          kind: flyer.kind === 'drone' ? 'package' : 'egg',
          x: Math.max(76, Math.min(YARD_CONFIG.width - 76, flyer.dropX)),
          y: flyer.y + 18,
          speed: flyer.payloadSpeed,
          hp: flyer.payloadHp,
          maxHp: flyer.payloadHp,
          annoyance: flyer.payloadAnnoyance,
          stunMs: flyer.payloadStunMs,
          hitFlashMs: 0,
          scale: flyer.payloadScale,
          mega: flyer.payloadMega,
        });
      }
      if (flyer.x < -90 || flyer.x > YARD_CONFIG.width + 90) {
        this.flyers.splice(i, 1);
      }
    }
  }

  step(dtMs: number) {
    if (this.phase !== 'playing') return;
    const dt = Math.max(0, Math.min(100, dtMs));
    if (dt <= 0) return;

    this.elapsedMs += dt;
    if (this.durationMs !== null && this.elapsedMs >= this.durationMs) {
      this.elapsedMs = this.durationMs;
      this.phase = 'victory';
      this.flyers.length = 0;
      this.threats.length = 0;
      this.projectiles.length = 0;
      this.pendingEvents.push({ type: 'victory' });
      return;
    }
    if (this.isPackMaxed) this.maxedElapsedMs += dt;

    if (this.fortissimoCooldownMs > 0) this.fortissimoCooldownMs = Math.max(0, this.fortissimoCooldownMs - dt);

    const frozen = this.fermataRemainingMs > 0;
    if (frozen) {
      this.fermataRemainingMs = Math.max(0, this.fermataRemainingMs - dt);
      if (this.fermataRemainingMs === 0) this.fermataCooldownMs = YARD_CONFIG.upgrades.fermata.cooldownMs;
    } else if (this.fermataCooldownMs > 0) {
      this.fermataCooldownMs = Math.max(0, this.fermataCooldownMs - dt);
    }

    if (!frozen) {
      this.syncSquirrels();
      const s = this.elapsedMs / 1000;
      const scurrySpeed = 135 + Math.min(115, s * 0.6);
      const windupMs = Math.max(240, Math.round(420 - s * 0.75));
      for (let si = 0; si < this.squirrels.length; si++) {
        const squirrel = this.squirrels[si]!;
        const dx = squirrel.targetX - squirrel.x;
        const moveStep = (scurrySpeed * dt) / 1000;
        if (Math.abs(dx) <= moveStep) squirrel.x = squirrel.targetX;
        else squirrel.x += Math.sign(dx) * moveStep;

        if (squirrel.pendingDrop) {
          const drop = squirrel.pendingDrop;
          const margin = drop.kind === 'limb' ? Math.round(42 * (drop.scale ?? 1) + 28) : 72;
          drop.x = Math.max(margin, Math.min(YARD_CONFIG.width - margin, squirrel.x));
          squirrel.windupMs = Math.max(0, squirrel.windupMs - dt);
          if (squirrel.windupMs === 0) {
            this.threats.push(drop);
            squirrel.pendingDrop = null;
            squirrel.targetX = this.pickDropX(si);
          }
        } else {
          squirrel.dropTimerMs -= dt;
          if (squirrel.dropTimerMs <= 0) {
            squirrel.pendingDrop = this.createThreat(this.rollThreatKind(), squirrel.x);
            squirrel.windupMs = windupMs;
            squirrel.dropTimerMs = this.squirrelFireIntervalMs() * (0.75 + this.random() * 0.5);
          }
        }
      }

      this.stepFlyers(dt, s);

      for (let i = this.threats.length - 1; i >= 0; i--) {
        const threat = this.threats[i]!;
        if (threat.hitFlashMs > 0) threat.hitFlashMs = Math.max(0, threat.hitFlashMs - dt);
        threat.y += (threat.speed * dt) / 1000;
        if (threat.y >= YARD_CONFIG.hitY) {
          this.threats.splice(i, 1);
          const victim = this.activeDogs.sort((a, b) => Math.abs(a.x - threat.x) - Math.abs(b.x - threat.x))[0];
          if (victim) {
            victim.patience = Math.max(0, round4(victim.patience - threat.annoyance));
            victim.stunMs = Math.max(victim.stunMs, threat.stunMs);
            this.pendingEvents.push({
              type: 'bonk',
              slot: victim.slot,
              x: victim.x,
              y: YARD_CONFIG.hitY,
              kind: threat.kind,
            });
            if (victim.patience <= 0) {
              victim.active = false;
              victim.stunMs = 0;
              this.pendingEvents.push({ type: 'retreat', slot: victim.slot, x: victim.x, y: YARD_CONFIG.grassY });
              if (!this.activeDogs.length) {
                this.phase = 'over';
                this.pendingEvents.push({ type: 'over' });
                return;
              }
            }
          }
        }
      }
    } else {
      for (const threat of this.threats) {
        if (threat.hitFlashMs > 0) threat.hitFlashMs = Math.max(0, threat.hitFlashMs - dt);
      }
    }

    for (const dog of this.activeDogs) {
      if (dog.stunMs > 0) {
        dog.stunMs = Math.max(0, dog.stunMs - dt);
        continue;
      }
      if (dog.fireCooldownMs > 0) dog.fireCooldownMs = Math.max(0, dog.fireCooldownMs - dt);
      if (dog.fireCooldownMs <= 0) {
        const target = this.selectProjectileTarget();
        if (target) {
          dog.fireCooldownMs = this.fireIntervalMs();
          dog.lastShotAt = this.elapsedMs;
          const startY = YARD_CONFIG.grassY - 40;
          this.projectiles.push({
            id: this.nextEntityId++,
            sourceSlot: dog.slot,
            x: dog.x,
            y: startY,
            startX: dog.x,
            startY,
            targetId: target.id,
            speed: YARD_CONFIG.projectileSpeed,
            damage: 1,
            bouncesLeft: this.resonanceLevel,
            reboundMs: 0,
            trail: [{ x: dog.x, y: startY }],
          });
          this.pendingEvents.push({ type: 'shot', slot: dog.slot, x: dog.x, y: startY });
        }
      }
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i]!;
      if (proj.reboundMs > 0) {
        proj.reboundMs = Math.max(0, proj.reboundMs - dt);
        continue;
      }
      let target = this.threats.find(t => t.id === proj.targetId);
      if (!target) {
        const fallback = [...this.threats].sort((a, b) => Math.hypot(a.x - proj.x, a.y - proj.y) - Math.hypot(b.x - proj.x, b.y - proj.y))[0];
        if (!fallback) {
          this.projectiles.splice(i, 1);
          continue;
        }
        proj.targetId = fallback.id;
        target = fallback;
      }
      const dx = target.x - proj.x;
      const dy = target.y - proj.y;
      const dist = Math.hypot(dx, dy);
      const stepDist = (proj.speed * dt) / 1000;
      if (dist <= stepDist + 14) {
        proj.x = target.x;
        proj.y = target.y;
        proj.trail.push({ x: proj.x, y: proj.y });
        if (proj.trail.length > 8) proj.trail.shift();

        target.hp -= proj.damage;
        target.hitFlashMs = 180;
        if (target.hp <= 0) {
          const idx = this.threats.indexOf(target);
          if (idx >= 0) this.threats.splice(idx, 1);
          this.threatsCleared++;
          this.pendingEvents.push({ type: 'destroy', x: target.x, y: target.y, kind: target.kind, mega: target.mega });
        } else {
          this.pendingEvents.push({ type: 'hit', x: target.x, y: target.y, kind: target.kind });
        }

        if (proj.bouncesLeft > 0) {
          const other = this.threats
            .filter(t => t.id !== target.id && Math.hypot(t.x - proj.x, t.y - proj.y) <= YARD_CONFIG.bounceRange)
            .sort((a, b) => Math.hypot(a.x - proj.x, a.y - proj.y) - Math.hypot(b.x - proj.x, b.y - proj.y))[0];
          if (other) {
            proj.bouncesLeft--;
            proj.targetId = other.id;
            proj.startX = proj.x;
            proj.startY = proj.y;
            continue;
          }
          if (target.hp > 0) {
            proj.bouncesLeft--;
            proj.reboundMs = 140;
            proj.startX = proj.x;
            proj.startY = proj.y;
            continue;
          }
        }
        this.projectiles.splice(i, 1);
      } else {
        proj.x += (dx / dist) * stepDist;
        proj.y += (dy / dist) * stepDist;
        proj.trail.push({ x: proj.x, y: proj.y });
        if (proj.trail.length > 8) proj.trail.shift();
      }
    }
  }
}

export function formatExpandedAnnouncement(added: readonly WrittenPitch[]): string {
  const names = added.map(pitch => spelling(pitch));
  return `Range expanded! Added ${names.join(' and ')}.`;
}
