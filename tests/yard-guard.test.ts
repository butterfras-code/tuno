import test from 'node:test';
import assert from 'node:assert/strict';
import { YardGuard, YARD_CONFIG, poolMultiplier, yardExpansionPlan } from '../src/apps/tunotes/engine/yard-guard.ts';
import { trumpetFingering } from '../src/apps/tunotes/domain/fingering.ts';
import { C_MAJOR, chromatic, keySignature, parsePitch, pitchLabel } from '../src/apps/tunotes/domain/notation.ts';
import { normalizePreset, presets } from '../src/apps/tunotes/domain/presets.ts';

const starterPreset = presets.find(p => p.id === 'treble-lines')!;
const octavePreset = presets.find(p => p.id === 'flute-one-octave')!;

test('poolMultiplier scales from 0.7x at <=5 notes through 1x, 1.5x, and 2x cap', () => {
  assert.equal(poolMultiplier(3), 0.7);
  assert.equal(poolMultiplier(4), 0.7);
  assert.equal(poolMultiplier(5), 0.7);
  assert.equal(poolMultiplier(6), 0.7);
  assert.equal(poolMultiplier(7), 0.83);
  assert.equal(poolMultiplier(8), 1);
  assert.equal(poolMultiplier(15), 1.5);
  assert.equal(poolMultiplier(30), 2);
  assert.equal(poolMultiplier(40), 2);
  assert.ok(poolMultiplier(9) > 1 && poolMultiplier(9) < 1.2);
});

test('strict sequential answering penalizes misses floored at 0 and heals all active dogs by 10%', () => {
  const game = new YardGuard({ preset: octavePreset, random: () => 0 });
  const front = game.currentPitch;

  // Wrong answer at 0 Treats stays at 0 and keeps the front note in place.
  assert.equal(game.answer(parsePitch('C#4')), false);
  assert.equal(game.treats, 0);
  assert.equal(pitchLabel(game.currentPitch), pitchLabel(front));
  assert.equal(game.attempts, 1);

  // Correct answer awards 10 Treats (8 notes -> 1.0x) and advances the queue.
  assert.equal(game.answer(front), true);
  assert.equal(game.treats, 10);
  assert.notEqual(pitchLabel(game.currentPitch), pitchLabel(front));

  // Wrong answer deducts 4 Treats without going negative.
  assert.equal(game.answer(parsePitch('C#4')), false);
  assert.equal(game.treats, 6);

  // Recruit a second dog, lower both dogs' patience, then answer correctly: both heal 10% of maxPatience.
  game.treats = 100;
  assert.equal(game.buy('ensemble'), true);
  assert.equal(game.activeDogs.length, 2);
  game.dogs[0]!.patience = 5;
  game.dogs[1]!.patience = 2;
  assert.equal(game.answer(game.currentPitch), true);
  assert.equal(game.dogs[0]!.patience, 6); // 5 + 10% of 10
  assert.equal(game.dogs[1]!.patience, 2.5); // 2 + 10% of 5
});

test('Ensemble samples only off-field dogs and can bring a retired lead back', () => {
  for (const [roll, first] of [[0, 'Daisy'], [0.5, 'Trooper'], [0.99, 'Percy']] as const) {
    const game = new YardGuard({ preset: starterPreset, random: () => roll });
    game.treats = 1000;
    assert.deepEqual(game.activeDogs.map(dog => dog.member), ['Uno']);
    assert.ok(game.buy('ensemble'));
    assert.equal(game.dogs[1]!.member, first);
    assert.ok(game.buy('ensemble'));
    assert.ok(game.buy('ensemble'));
    assert.deepEqual(game.activeDogs.map(dog => dog.member).sort(), ['Daisy', 'Percy', 'Trooper', 'Uno']);
    assert.equal(game.buy('ensemble'), false);
    game.dogs[0]!.active = false;
    assert.ok(game.buy('ensemble'));
    assert.equal(game.dogs[0]!.member, 'Uno');
    assert.equal(game.dogs[0]!.patience, YARD_CONFIG.recruitPatience);
  }
});

test('fingering queue avoids overlapping consecutive fingerings across all queued notes', () => {
  const trumpetStarter = presets.find(p => p.id === 'trumpet-bb-starter')!;
  const game = new YardGuard({ preset: trumpetStarter, chart: trumpetFingering, random: () => 0.25 });
  for (let i = 1; i < game.queue.length; i++) {
    const prev = trumpetFingering.pitches[chromatic(game.queue[i - 1]!)]!;
    const curr = trumpetFingering.pitches[chromatic(game.queue[i]!)]!;
    assert.ok(prev.every(code => !curr.includes(code)), `${pitchLabel(game.queue[i - 1]!)} overlaps ${pitchLabel(game.queue[i]!)}`);
  }
});

test('faster run-scoped adaptive mode expands both catalog and custom ranges and clamps to fingering chart', () => {
  const custom = normalizePreset({
    id: 'custom-test',
    name: 'Custom C4-G4',
    editorVersion: 2,
    clef: 'treble',
    availableClefs: ['treble'],
    endpointClefs: ['treble', 'treble'],
    range: ['C4', 'G4'],
    content: 'lines-and-spaces',
    key: C_MAJOR,
    modifiers: ['natural'],
    accidentals: 'key-only',
  });
  const customPlan = yardExpansionPlan(custom);
  assert.ok(customPlan.length > 0, 'custom ranges have an expansion plan');

  const trumpetCustomPlan = yardExpansionPlan(custom, trumpetFingering);
  assert.ok(trumpetCustomPlan.flat().every(p => Boolean(trumpetFingering.pitches[chromatic(p)]?.length)));

  const game = new YardGuard({ preset: custom, adaptive: true, random: () => 0 });
  const initialPool = game.activePool.length;
  for (let i = 0; i < YARD_CONFIG.adaptiveMinAnswers; i++) {
    assert.equal(game.answer(game.currentPitch), true);
  }
  assert.ok(game.activePool.length > initialPool);
  assert.equal(game.multiplier, poolMultiplier(game.activePool.length));

  // Also works with catalog presets.
  const catGame = new YardGuard({ preset: starterPreset, adaptive: true, random: () => 0.5 });
  const catStart = catGame.activePool.length;
  for (let i = 0; i < YARD_CONFIG.adaptiveMinAnswers; i++) catGame.answer(catGame.currentPitch);
  assert.ok(catGame.activePool.length > catStart);
});

test('mid-game setRange revalidates queue in place and rescales multiplier', () => {
  const wide = normalizePreset({
    id: 'wide',
    name: 'Wide',
    clef: 'treble',
    range: ['C4', 'C6'],
    content: 'lines-and-spaces',
    key: keySignature('C'),
    exactRange: true,
  });
  const game = new YardGuard({ preset: wide, random: () => 0 });
  // Force a mix of in-range (E4, G4) and out-of-range (C6, A5) for starterPreset (E4..F5 lines: E4,G4,B4,D5,F5).
  game.queue[0] = parsePitch('E4');
  game.queue[1] = parsePitch('C6');
  game.queue[2] = parsePitch('G4');
  game.queue[3] = parsePitch('A5');

  game.setRange(starterPreset);
  assert.equal(game.multiplier, 0.7);
  assert.equal(pitchLabel(game.queue[0]!), 'E4');
  assert.equal(pitchLabel(game.queue[2]!), 'G4');
  const allowed = new Set(starterPreset.pool.map(pitchLabel));
  for (const pitch of game.queue) assert.ok(allowed.has(pitchLabel(pitch)), `${pitchLabel(pitch)} should be in starter range`);
});

test('bonks drain patience, trigger retreats, allow Ensemble refill, and end the run when all dogs leave', () => {
  const game = new YardGuard({ preset: octavePreset, random: () => 0 });
  game.treats = 200;
  assert.equal(game.buy('ensemble'), true);
  assert.equal(game.activeDogs.length, 2);

  // Drop a limb directly onto dog 1 (x = 605) repeatedly to force retreat.
  game.squirrels.length = 0;
  for (let i = 0; i < 2; i++) {
    game.threats.push({ id: 900 + i, kind: 'limb', x: 605, y: YARD_CONFIG.hitY - 1, speed: 100, hp: 99, maxHp: 99, annoyance: 3.5, stunMs: 1400, hitFlashMs: 0 });
    game.step(50);
  }
  assert.equal(game.dogs[1]!.active, false);
  assert.equal(game.activeDogs.length, 1);

  // Ensemble can refill the retreated slot.
  assert.equal(game.buy('ensemble'), true);
  assert.equal(game.dogs[1]!.active, true);
  assert.equal(game.dogs[1]!.patience, 5);

  // Drain all remaining dogs to trigger game over.
  game.dogs[1]!.active = false;
  game.threats.push({ id: 999, kind: 'limb', x: 395, y: YARD_CONFIG.hitY - 1, speed: 100, hp: 99, maxHp: 99, annoyance: 20, stunMs: 1000, hitFlashMs: 0 });
  game.step(50);
  assert.equal(game.phase, 'over');
});

test('upgrades escalate in cost, Dog Food raises max Patience & heals 25% + clears stun, Fermata freezes threats while dogs fire, and Fortissimo blasts all threats', () => {
  const game = new YardGuard({ preset: octavePreset, random: () => 0 });
  game.treats = 1000;

  const tempoCost1 = game.upgradeCost('tempo');
  assert.equal(game.buy('tempo'), true);
  const tempoCost2 = game.upgradeCost('tempo');
  assert.ok(tempoCost2 > tempoCost1);

  // Dog Food adds +10% maxPatience, heals +25% of updated maxPatience, and clears stun on active dogs.
  game.dogs[0]!.patience = 8;
  game.dogs[0]!.stunMs = 900;
  assert.equal(game.buy('dog-food'), true);
  assert.equal(game.dogs[0]!.maxPatience, 11);
  assert.equal(game.dogs[0]!.patience, 10.75);
  assert.equal(game.dogs[0]!.stunMs, 0);

  // Resonance bounces on surviving lone threats and Fermata keeps dogs firing while threats stay frozen.
  assert.equal(game.buy('resonance'), true);
  game.threats.length = 0;
  game.projectiles.length = 0;
  const acorn = { id: 700, kind: 'acorn' as const, x: 395, y: 200, speed: 100, hp: 1, maxHp: 1, annoyance: 1, stunMs: 650, hitFlashMs: 0 };
  game.threats.push(acorn);
  const fermataCost1 = game.upgradeCost('fermata');
  assert.equal(game.buy('fermata'), true);
  const fermataCost2 = game.upgradeCost('fermata');
  assert.ok(fermataCost2 > fermataCost1);
  assert.equal(game.buy('fermata'), false, 'cannot double-trigger while active');

  for (let i = 0; i < 20; i++) game.step(50);
  // Acorn did not advance downward while frozen, yet Uno fired and destroyed it.
  assert.equal(game.threats.length, 0);
  assert.ok(game.threatsCleared >= 1);

  // Fortissimo clears lighter threats and heavily damages & pushes back heavy limbs.
  const pinecone = { id: 701, kind: 'pinecone' as const, x: 520, y: 300, speed: 62, hp: 3, maxHp: 3, annoyance: 1.8, stunMs: 900, hitFlashMs: 0 };
  const limb = { id: 702, kind: 'limb' as const, x: 395, y: 340, speed: 44, hp: 10, maxHp: 10, annoyance: 3.0, stunMs: 1250, hitFlashMs: 0 };
  game.threats.push(pinecone, limb);
  assert.equal(game.buy('fortissimo'), true);
  assert.equal(game.threats.length, 1);
  assert.equal(limb.hp, 2);
  assert.equal(limb.y, 160);
});

test('timed modes reach victory when duration elapses while endless continues', () => {
  const timed = new YardGuard({ preset: octavePreset, timerMode: '2m', random: () => 0 });
  for (let t = 0; t < 1200; t++) {
    timed.threats.length = 0; // keep dogs from getting bonked in pure timer check
    timed.step(100);
  }
  assert.equal(timed.phase, 'victory');
  assert.equal(timed.remainingMs, 0);

  const endless = new YardGuard({ preset: octavePreset, timerMode: 'endless', random: () => 0 });
  for (let t = 0; t < 1500; t++) {
    endless.threats.length = 0;
    endless.step(100);
  }
  assert.equal(endless.phase, 'playing');
  assert.equal(endless.remainingMs, null);
  assert.ok(endless.wave >= 6);
});

function deterministicRng(seed = 42) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

test('a squirrel releases the limb it showed during windup and discards a canceled drop', () => {
  const game = new YardGuard({ preset: starterPreset, random: () => 0 });
  game.elapsedMs = 60000;
  const squirrel = game.squirrels[0]!;
  squirrel.dropTimerMs = 0;
  game.step(20);
  const limb = squirrel.pendingDrop;
  assert.ok(limb?.kind === 'limb' && limb.mega);
  assert.ok(!game.threats.includes(limb));
  for (let i = 0; i < 4; i++) game.step(100);
  assert.ok(game.threats.includes(limb));
  assert.equal(squirrel.pendingDrop, null);

  squirrel.dropTimerMs = 0;
  game.step(20);
  const canceled = squirrel.pendingDrop;
  assert.ok(canceled);
  game.treats = 1000;
  assert.ok(game.buy('fortissimo'));
  assert.equal(squirrel.pendingDrop, null);
  for (let i = 0; i < 4; i++) game.step(100);
  assert.ok(!game.threats.includes(canceled));
});

test('squirrels fire independently for multi-threat waves and spawn from both time and note milestones', () => {
  const timed = new YardGuard({ preset: octavePreset, random: deterministicRng(11) });
  assert.equal(timed.squirrels.length, YARD_CONFIG.startSquirrels);
  let maxSimultaneous = 0;
  const stepsPastFirstSpawn = (YARD_CONFIG.squirrelEverySec - YARD_CONFIG.firstSpawnLeadSec + 1) * 20;
  for (let t = 0; t < stepsPastFirstSpawn; t++) {
    timed.dogs[0]!.patience = Math.max(5, timed.dogs[0]!.patience);
    timed.step(50);
    maxSimultaneous = Math.max(maxSimultaneous, timed.threats.length);
  }
  assert.ok(maxSimultaneous >= 2, `expected >= 2 simultaneous threats early (saw ${maxSimultaneous})`);
  assert.ok(timed.squirrels.length >= 3, `expected additional squirrel by 16s (saw ${timed.squirrels.length})`);

  const fastReader = new YardGuard({ preset: octavePreset, random: deterministicRng(22) });
  for (let i = 0; i < YARD_CONFIG.squirrelEveryNotes * 2; i++) {
    assert.equal(fastReader.answer(fastReader.currentPitch), true);
  }
  fastReader.step(50);
  assert.ok(fastReader.squirrels.length >= YARD_CONFIG.startSquirrels + 2);
});

test('answering 27 notes and then stopping fails 2m regardless of Ensemble or upgrade picks', () => {
  for (const policy of ['ensemble', 'balanced'] as const) {
    const game = new YardGuard({ preset: octavePreset, timerMode: '2m', random: deterministicRng(77) });
    for (let i = 0; i < 27; i++) {
      assert.equal(game.answer(game.currentPitch), true);
      if (policy === 'ensemble') {
        game.buy('ensemble');
      } else {
        while (game.buy('tempo') || game.buy('resonance') || game.buy('ensemble')) {}
      }
      game.step(50);
    }
    while (game.phase === 'playing') {
      game.step(50);
    }
    assert.equal(game.phase, 'over', `${policy} policy after 27 notes should not clear 2m`);
    assert.ok(game.elapsedMs < 110_000, `ended at ${(game.elapsedMs / 1000).toFixed(1)}s`);
  }
});

test('30 notes per minute on a 1-octave range clears 2m with Resonance bounces active', () => {
  const game = new YardGuard({ preset: octavePreset, timerMode: '2m', random: deterministicRng(99) });
  let maxSimultaneous = 0;
  let bounceShotsObserved = 0;

  for (let stepIdx = 0; stepIdx < 2400 && game.phase === 'playing'; stepIdx++) {
    // 30 notes/min = 1 note every 2000 ms (40 steps of 50 ms)
    if (stepIdx % 40 === 10) {
      assert.equal(game.answer(game.currentPitch), true);
    }
    // Balanced upgrade priority among Tempo, Resonance, Ensemble (+ Dog Food if low)
    if (game.activeDogs.some(d => d.patience / d.maxPatience < 0.4)) {
      game.buy('dog-food');
    }
    let bought = true;
    while (bought) {
      bought = false;
      const options = [
        {
          id: 'tempo' as const,
          ok: game.tempoLevel < YARD_CONFIG.upgrades.tempo.maxLevel,
          score: (0.25 / (1 + 0.25 * game.tempoLevel)) / game.upgradeCost('tempo'),
        },
        {
          id: 'resonance' as const,
          ok: game.resonanceLevel < YARD_CONFIG.upgrades.resonance.maxLevel,
          score: (0.85 / (1 + game.resonanceLevel)) / game.upgradeCost('resonance'),
        },
        {
          id: 'ensemble' as const,
          ok: game.activeDogs.length < YARD_CONFIG.maxDogs,
          score: (1.05 / Math.max(1, game.activeDogs.length)) / game.upgradeCost('ensemble'),
        },
      ]
        .filter(o => o.ok)
        .sort((a, b) => b.score - a.score);
      const top = options[0];
      if (top && game.buy(top.id)) bought = true;
    }

    game.step(50);
    maxSimultaneous = Math.max(maxSimultaneous, game.threats.length);
    bounceShotsObserved += game.projectiles.filter(p => p.bouncesLeft < game.resonanceLevel).length;
  }

  assert.equal(game.phase, 'victory');
  assert.ok(maxSimultaneous >= 3, `expected multi-item waves during 2m run (peak=${maxSimultaneous})`);
  assert.ok(game.resonanceLevel >= 1 && bounceShotsObserved > 0, 'expected Resonance ricochets during run');
  assert.ok(game.threatsCleared >= 40);
});

test('late-run escalation speeds up drops & falling threats and spawns variable-size branches including giant mega limbs', () => {
  const game = new YardGuard({ preset: octavePreset, timerMode: 'endless', random: deterministicRng(123) });
  const seenIds = new Set<number>();
  const earlyAcornSpeeds: number[] = [];
  const lateAcornSpeeds: number[] = [];
  const limbs: { scale: number; mega: boolean; maxHp: number }[] = [];
  let earlyDropCount = 0;
  let lateDropCount = 0;

  for (let stepIdx = 0; stepIdx < 4800; stepIdx++) {
    // Keep dog alive cleanly while sampling natural squirrel & threat escalation over 4 minutes.
    game.dogs[0]!.patience = 100;
    game.dogs[0]!.maxPatience = 100;
    game.dogs[0]!.stunMs = 0;
    game.step(50);

    for (const threat of game.threats) {
      if (seenIds.has(threat.id)) continue;
      seenIds.add(threat.id);
      if (game.elapsedMs <= 20_000) earlyDropCount++;
      if (game.elapsedMs >= 160_000 && game.elapsedMs <= 180_000) lateDropCount++;
      if (threat.kind === 'acorn') {
        if (game.elapsedMs <= 20_000) earlyAcornSpeeds.push(threat.speed);
        if (game.elapsedMs >= 160_000) lateAcornSpeeds.push(threat.speed);
      } else if (threat.kind === 'limb') {
        limbs.push({ scale: threat.scale ?? 1, mega: Boolean(threat.mega), maxHp: threat.maxHp });
      }
    }
  }

  assert.ok(earlyAcornSpeeds.length > 0 && lateAcornSpeeds.length > 0);
  const avgEarly = earlyAcornSpeeds.reduce((a, b) => a + b, 0) / earlyAcornSpeeds.length;
  const avgLate = lateAcornSpeeds.reduce((a, b) => a + b, 0) / lateAcornSpeeds.length;
  assert.ok(avgLate > avgEarly * 1.5, `expected faster late fall speed (${avgLate.toFixed(1)} vs ${avgEarly.toFixed(1)})`);
  assert.ok(lateDropCount > earlyDropCount * 2, `expected faster late drop volume (${lateDropCount} vs ${earlyDropCount})`);

  assert.ok(limbs.some(l => l.scale < 1), 'expected small limbs');
  assert.ok(limbs.some(l => l.scale === 1), 'expected medium limbs');
  assert.ok(limbs.some(l => l.scale > 1 && !l.mega), 'expected large limbs');
  const megas = limbs.filter(l => l.mega && l.scale >= 1.5);
  assert.ok(megas.length >= 1, 'expected giant mega limb past 48s');
  const smallMax = Math.max(...limbs.filter(l => l.scale < 1).map(l => l.maxHp));
  const megaMin = Math.min(...megas.map(l => l.maxHp));
  assert.ok(megaMin > smallMax, `expected giant limb HP (${megaMin}) > small limb HP (${smallMax})`);
});

test('Sky Intruder Director ignores early baseline runs but summons Birds and Drones for overpowered packs or hoarded Treats', () => {
  const normal = new YardGuard({ preset: octavePreset, timerMode: '2m', random: deterministicRng(301) });
  for (let i = 0; i < 300; i++) {
    normal.dogs[0]!.patience = 10;
    normal.step(50);
  }
  assert.equal(normal.skyPressureDps, 0);
  assert.equal(normal.flyers.length, 0);

  // Hoarding unspent Treats triggers sky pressure even before buying upgrades.
  normal.treats = 500;
  assert.ok(normal.skyPressureDps > 1.2, 'expected hoarded Treats to trigger sky pressure');

  // An overpowered pack spawns both birds (eggs) and quadcopter drones (packages).
  const strong = new YardGuard({ preset: octavePreset, timerMode: 'endless', random: deterministicRng(302) });
  strong.treats = 3000;
  for (let i = 0; i < 3; i++) strong.buy('ensemble');
  for (let i = 0; i < 5; i++) strong.buy('tempo');
  for (let i = 0; i < 4; i++) strong.buy('resonance');
  assert.ok(strong.skyPressureDps > 5);

  const seenFlyers = new Set<string>();
  const seenPayloads = new Set<string>();
  for (let stepIdx = 0; stepIdx < 1600; stepIdx++) {
    for (const d of strong.activeDogs) d.patience = d.maxPatience;
    strong.step(50);
    for (const f of strong.flyers) seenFlyers.add(f.kind);
    for (const t of strong.threats) seenPayloads.add(t.kind);
  }
  assert.ok(seenFlyers.has('bird') && seenFlyers.has('drone'), `expected bird & drone flyers (${[...seenFlyers].join(', ')})`);
  assert.ok(seenPayloads.has('egg') && seenPayloads.has('package'), `expected egg & package payloads (${[...seenPayloads].join(', ')})`);
});

test('maxed-out pack cannot cook AFK indefinitely and gets overrun within 2.5 minutes', () => {
  const game = new YardGuard({ preset: octavePreset, timerMode: 'endless', random: deterministicRng(404) });
  game.treats = 4000;
  while (game.buy('ensemble')) {}
  while (game.buy('tempo')) {}
  while (game.buy('resonance')) {}
  game.treats = 0;
  assert.equal(game.isPackMaxed, true);

  const initialSky = game.skyPressureDps;
  const seenKinds = new Set<string>();
  for (let stepIdx = 0; stepIdx < 3600 && game.phase === 'playing'; stepIdx++) {
    game.step(50);
    for (const t of game.threats) seenKinds.add(t.kind);
  }
  assert.ok(seenKinds.has('egg') && seenKinds.has('package'), 'expected Birds & Drones during maxed AFK wave');
  assert.ok(game.skyPressureDps > initialSky, 'expected sky pressure to keep escalating while maxed');
  assert.equal(game.phase, 'over');
  assert.ok(game.elapsedMs <= 150_000, `expected overrun within 2.5m (ended at ${(game.elapsedMs / 1000).toFixed(1)}s)`);
});

test('Fermata freezes flying Birds and Drones in place without releasing payloads', () => {
  const game = new YardGuard({ preset: octavePreset, timerMode: 'endless', random: deterministicRng(505) });
  game.treats = 3000;
  while (game.buy('ensemble')) {}
  while (game.buy('tempo')) {}
  while (game.buy('resonance')) {}

  for (let stepIdx = 0; stepIdx < 400 && !game.flyers.some(f => !f.dropped); stepIdx++) {
    game.step(50);
  }
  const activeFlyer = game.flyers.find(f => !f.dropped);
  assert.ok(activeFlyer, 'expected active pre-drop flyer');
  const frozenX = activeFlyer.x;

  game.treats = 100;
  assert.equal(game.buy('fermata'), true);
  for (let i = 0; i < 20; i++) game.step(50);
  assert.equal(activeFlyer.x, frozenX);
  assert.equal(activeFlyer.dropped, false);
});
