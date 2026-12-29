import test from 'node:test';
import assert from 'node:assert/strict';
import { choiceFrom, customChanged, depthOf, isOut, levelName, newcomer, openMeters, problemWith, sameChoice, settingsOf, toggle, turnTo, undone, type Choice } from '../src/apps/rhythm-walk/dig/choice.ts';
import { digExample, featuredExample, helpfulAddition } from '../src/apps/rhythm-walk/dig/example.ts';
import { nextOption, parts, spotsIn, type Part } from '../src/apps/rhythm-walk/dig/counting-parts.ts';
import { depthToY, drawTunnel, pulled, trunkOf, tunnelWay, type Ground } from '../src/apps/rhythm-walk/dig/ground.ts';
import { elementsOf, keyOf, layersOf, unoKeys, uilLayers } from '../src/apps/rhythm-walk/dig/layers.ts';
import { createPreferenceSession } from '../src/apps/rhythm-walk/counting-session.ts';
import { defaultGeneration, generateExercise, generationIssue } from '../src/apps/rhythm-walk/shared/generation.ts';
import { defaultCountingPreferences as counting } from '../src/music/counting/preferences.ts';
import { deriveMeasure, note, score } from '../src/music/measure.ts';
import { sourcePolicy, syncopated } from '../src/apps/rhythm-walk/shared/meter.ts';

const uno = (depth: number, more: Partial<Choice> = {}): Choice => { const c = newcomer(counting); return { ...c, depth: { ...c.depth, uno: depth }, ...more }; };
const uil = (depth: number, more: Partial<Choice> = {}): Choice => { const c = newcomer(counting); return { ...c, track: 'uil', depth: { ...c.depth, uil: depth }, ...more }; };
const every = [1, 2, 3, 4, 5].map(d => uno(d)).concat([1, 2, 3].flatMap(d => (['general', 'percussion'] as const).map(scope => uil(d, { scope }))), uil(1, { first: 2 }));

test('every layer makes its level, and saved settings open the same hole', () => {
  for (const choice of every) {
    const settings = settingsOf(choice), back = choiceFrom(settings, counting, 'write');
    assert.equal(generationIssue(settings), null, levelName(choice)); assert.equal(settings.teachingPreset?.customized, false);
    assert.equal(levelName(back), levelName(choice)); assert.ok(sameChoice(back, choice), levelName(choice));
    assert.ok(generateExercise(settings).measures.length);
  }
  assert.equal(choiceFrom(settingsOf(uil(1, { first: 2 })), counting, 'write').first, 2);
});
test('a newcomer starts at Uno2', () => assert.equal(settingsOf(newcomer(counting)).teachingPreset?.id, 'uno-2'));
test('every find belongs to one layer', () => {
  const all = layersOf('uno', 'general').flatMap(l => l.lines.flat()).map(f => `${f.kind}:${f.id}`);
  assert.deepEqual([...all].sort(), [...unoKeys].sort()); assert.equal(new Set(all).size, all.length);
  for (const scope of ['general', 'percussion'] as const) {
    const layers = layersOf('uil', scope); assert.equal(layers.length, uilLayers.length + 1);
    // Between the figures and the extras, a UIL mix can reach everything Uno's Choice has.
    const reach = new Set(layers.flatMap(l => l.lines.flat()).flatMap(f => elementsOf(keyOf(f))));
    assert.deepEqual([...reach].sort(), [...unoKeys].sort());
  }
});
test('digging out and burying one note makes a custom mix that survives saving', () => {
  const ties = toggle(uno(2), 'rule:ties').choice;
  assert.equal(levelName(ties), 'Uno2 custom'); assert.equal(settingsOf(ties).ties, true);
  assert.ok(sameChoice(choiceFrom(settingsOf(ties), counting, 'write'), ties));
  assert.equal(levelName(toggle(ties, 'rule:ties').choice), 'Uno2', 'putting it back is the level again');
  for (const key of unoKeys) for (const depth of [1, 3, 5]) {
    const { choice, refused } = toggle(uno(depth), key);
    if (refused) continue;
    assert.notEqual(isOut(choice, key), isOut(uno(depth), key), key);
    assert.ok(sameChoice(choiceFrom(settingsOf(choice), counting, 'write'), choice), `${key} at Uno${depth}`);
  }
});
test('Custom groups hold every find once', () => {
  const groups = layersOf('custom', 'general'), all = groups.flatMap(g => g.lines.flat()).map(keyOf);
  assert.deepEqual(groups.map(g => [g.label, g.lines.flat().length]), [['Notes', 5], ['Dotted notes', 2], ['Rests', 6], ['Sixteenths', 5], ['Ties and syncopation', 3], ['Time signatures', 4]]);
  assert.deepEqual([...all].sort(), [...unoKeys].sort());
});
test('Custom starts with what is dug out, keeps its own mix, and is saved without a level', () => {
  for (const level of every) {
    const custom = turnTo(level, 'custom'), settings = settingsOf(custom), at = levelName(level);
    assert.deepEqual(unoKeys.filter(k => isOut(custom, k)), unoKeys.filter(k => isOut(level, k)), at);
    assert.equal(levelName(custom), 'Custom'); assert.equal(settings.teachingPreset, undefined); assert.equal(settings.figureProfile, undefined);
    assert.equal(problemWith(custom), '', at); generateExercise(settings);
    const back = choiceFrom(settings, counting, 'write'); assert.equal(back.track, 'custom'); assert.ok(sameChoice(back, custom), at);
    assert.deepEqual(settingsOf(turnTo(custom, level.track)), settingsOf(level), 'the level is as it was');
  }
  // Nothing changed in Custom yet, so it follows the level. A change makes the mix its own.
  const first = turnTo(uno(1), 'custom');
  assert.ok(isOut(turnTo({ ...turnTo(first, 'uno'), depth: { uno: 5, uil: 1 } }, 'custom'), 'rule:syncopation'));
  const mixed = toggle(first, 'rule:ties').choice; assert.ok(customChanged(mixed)); assert.equal(isOut(turnTo(mixed, 'uno'), 'rule:ties'), false);
  const kept = turnTo({ ...turnTo(mixed, 'uno'), depth: { uno: 5, uil: 1 } }, 'custom'); assert.ok(sameChoice(kept, mixed)); assert.equal(isOut(kept, 'rule:syncopation'), false);
  assert.ok(sameChoice(undone(mixed), first));
  // A saved mix stays when the student looks at a level.
  const saved = choiceFrom(settingsOf(mixed), counting, 'write'); assert.ok(sameChoice(turnTo(turnTo(saved, 'uil'), 'custom'), saved));
});
test('Custom keeps the rules, and older mixes open in it unchanged', () => {
  const custom = turnTo(uno(1), 'custom');
  assert.equal(toggle(custom, 'meter:4/4').refused, 'last-meter');
  const compound = toggle(custom, 'meter:6/8'); assert.equal(compound.also, 'ingredient:eighth'); assert.ok(isOut(compound.choice, 'ingredient:eighth'));
  let empty = custom; for (const key of unoKeys) if (key.startsWith('ingredient:') && isOut(empty, key)) empty = toggle(empty, key).choice;
  assert.match(problemWith(empty), /Not enough notes|needs at least/);
  const old = defaultGeneration(), opened = choiceFrom(old, counting, 'write'), { sixteenthPatterns, ...now } = settingsOf(opened);
  assert.equal(levelName(opened), 'Custom'); assert.deepEqual(sixteenthPatterns, []);
  assert.deepEqual({ ...now, ingredients: [...now.ingredients].sort() }, { ...old, ingredients: [...old.ingredients].sort() });
});
test('one time signature always stays, and 6/8 brings its eighths', () => {
  assert.equal(toggle(uno(1), 'meter:4/4').refused, 'last-meter');
  const compound = toggle(uno(1), 'meter:6/8'); assert.equal(compound.also, 'ingredient:eighth'); assert.ok(isOut(compound.choice, 'ingredient:eighth'));
});
test('a mix that cannot fill a measure says why', () => {
  let choice = uno(1);
  for (const key of unoKeys) if (key.startsWith('ingredient:') && isOut(choice, key)) choice = toggle(choice, key).choice;
  assert.match(problemWith(choice), /Not enough notes|needs at least/); assert.equal(problemWith(uno(1)), '');
});
test('UIL time signatures narrow the level without changing its rules', () => {
  const [first] = openMeters(uil(2)), narrowed = toggle(uil(2), `meter:${first!}`).choice;
  assert.equal(depthOf(narrowed), 2); assert.ok(!openMeters(narrowed).includes(first!));
  const settings = settingsOf(narrowed); assert.equal(settings.teachingPreset?.customized, false); assert.ok(settings.figureProfile);
  assert.ok(sameChoice(choiceFrom(settings, counting, 'write'), narrowed));
  let last = narrowed; for (const m of openMeters(narrowed).slice(1)) last = toggle(last, `meter:${m}`).choice;
  assert.equal(toggle(last, `meter:${openMeters(last)[0]!}`).refused, 'last-meter');
  assert.equal(toggle(uil(2), 'figure:Q').refused, 'figure');
});
test('anything UIL leaves out can be added to any of its levels, and survives saving', () => {
  for (const scope of ['general', 'percussion'] as const) for (const depth of [1, 2, 3]) {
    const level = uil(depth, { scope });
    for (const find of layersOf('uil', scope).flatMap(l => l.lines.flat())) {
      const key = keyOf(find); if (isOut(level, key)) continue;
      const { choice, refused } = toggle(level, key), at = `${key} in ${levelName(level)} ${scope}`;
      assert.equal(refused, undefined, at); assert.ok(isOut(choice, key), at); assert.equal(levelName(choice), `${levelName(level)} custom`);
      const settings = settingsOf(choice); assert.equal(settings.figureProfile, undefined); assert.equal(settings.teachingPreset?.customized, true);
      assert.equal(problemWith(choice, settings), '', at); generateExercise(settings); digExample(settings);
      const back = choiceFrom(settings, counting, 'write'); assert.equal(levelName(back), levelName(choice), at); assert.ok(sameChoice(back, choice), at);
      assert.ok(sameChoice(toggle(choice, key).choice, level), `${at}: burying it is the official level again`);
    }
  }
  // Digging down to a level that has the note already leaves the official level.
  const early = toggle(uil(1), 'figure:Q.E').choice; assert.equal(levelName({ ...early, depth: { ...early.depth, uil: 2 } }), 'UIL III');
});
test('levels with dotted quarters show one in the example', () => {
  for (const choice of [uno(3), uil(2), uil(2, { scope: 'percussion' })]) {
    const events = digExample(settingsOf(choice)).measures.flatMap(m => m.notes);
    assert.ok(events.some(e => e.kind !== 'rest' && e.type === 'quarter' && e.dots), levelName(choice));
  }
});
const written = (source: ReturnType<typeof digExample>) => source.measures.flatMap(bar => bar.notes.map(n => `${n.kind} ${n.type}${n.dots ? '.' : ''}${n.tieNext ? '~' : ''}`));
test('digging deeper shows what the layer adds, and keeps what the level is known for', () => {
  for (const choice of every) {
    const { track, scope } = choice, finds = layersOf(track, scope)[depthOf(choice) - 1]!.lines.flat().map(keyOf);
    const settings = settingsOf(choice), { source, marks } = featuredExample(settings, finds);
    assert.ok(marks.length, levelName(choice)); assert.deepEqual(featuredExample(settings, finds).source, source, 'Always the same music');
    assert.ok(source.measures.length <= settings.measures);
    for (const mark of marks) assert.ok(source.measures[mark.measure] && mark.from <= mark.to);
    if (['Uno3', 'UIL III'].includes(levelName(choice))) assert.ok(written(source).includes('note quarter.'), levelName(choice));
    if (track === 'uno' && depthOf(choice) >= 4) assert.match(written(source).join(), /note eighth\.~,note 16th/, 'The tied dotted eighth stays, to be tapped');
    assert.deepEqual(featuredExample(settings, []).source, digExample(settings)); assert.equal(featuredExample(settings, []).marks.length, 0);
  }
});
test('anything added is in the example, or cannot fit', () => {
  for (const start of [uno(2), uno(5), uil(2), turnTo(uno(3), 'custom')]) for (const find of layersOf(start.track, 'general').flatMap(l => l.lines.flat())) {
    if (isOut(start, keyOf(find))) continue;
    const { choice, refused } = toggle(start, keyOf(find)); if (refused || problemWith(choice)) continue;
    const { marks, fits } = featuredExample(settingsOf(choice), [keyOf(find)]);
    assert.equal(marks.length > 0, fits === true, `${levelName(start)} ${find.name}`);
  }
  const fits = (choice: Choice, key: Parameters<typeof toggle>[1]) => featuredExample(settingsOf(toggle(choice, key).choice), [key]).fits;
  assert.equal(fits(uno(1), 'ingredient:dotted-quarter'), false); assert.equal(fits(uno(2), 'ingredient:dotted-quarter'), true);
  assert.deepEqual(fits(uno(1), 'ingredient:half-rest'), { measures: 4 }); assert.equal(fits(uno(1, { measures: 4 }), 'ingredient:half-rest'), true);
});
test('each choice selects exactly its own option, and switching off the connector keeps it available', () => {
  const score = digExample(settingsOf(uno(3)));
  for (const part of Object.keys(parts) as Part[]) {
    for (const option of parts[part].options) {
      const at = { ...counting, ...option.set };
      assert.deepEqual(parts[part].options.filter(o => o.is(at)), [option]);
      if (part === 'line') assert.ok(spotsIn(score, at).available.has('line'));
    }
  }
});
test('notation cycles the same preferences even after held counts or rests disappear', () => {
  const music = score([{ meter: [4, 4], notes: [note('half'), note('quarter', { kind: 'rest' }), note('eighth'), note('eighth')] }]);
  for (const part of ['long', 'rest', 'syllable', 'line', 'dotted'] as const) {
    let at = counting;
    for (const option of [...parts[part].options.slice(1), parts[part].options[0]!]) {
      at = nextOption(part, at);
      assert.ok(option.is(at), option.label);
      assert.deepEqual(spotsIn(music, at).symbols.map(s => [s.from, s.part]), [[0, 'long'], [.5, 'rest'], [.875, 'syllable']]);
    }
  }
});
test('a dotted eighth tied to a sixteenth switches between its counts, and its connector can be tapped', () => {
  const pair = score([{ meter: [4, 4], notes: [note('eighth', { dots: 1, tieNext: true }), note('16th'), note('quarter'), note('half')] }]);
  const spots = (change: object) => spotsIn(pair, { ...counting, ...change }).spots.filter(s => s.from < .25);
  for (const dotted of [false, true]) for (const showDurationLine of [true, false]) {
    const found = spots({ dotted, showDurationLine });
    assert.deepEqual(spotsIn(pair, { ...counting, dotted, showDurationLine }).symbols.slice(0, 2).map(s => s.part), ['dotted', 'dotted']);
    assert.deepEqual(found.map(s => [s.part, s.from]), [['dotted', 0], ...(dotted ? [1, 2, 3] : [2]).map(i => ['line', i / 16])]);
  }
  assert.deepEqual(spots({ dotted: false, longNotes: false }).map(s => s.part), ['dotted']);
});
test('a pull moves through layers of any thickness and stays in the ground', () => {
  const ground: Ground = { width: 400, height: 500, roof: 0, sky: 60, layers: [70, 70, 70, 120, 70], middle: 60, half: 50, small: true };
  assert.equal(depthToY(ground, 5), 460); assert.equal(pulled(ground, 1, 140), 3); assert.equal(pulled(ground, 3, -140), 1);
  assert.equal(pulled(ground, 2, 9999), 5); assert.equal(pulled(ground, 2, -9999), 1);
});
test('tunnels share their common stretch and stay inside the lane', () => {
  const ground: Ground = { width: 366, height: 660, roof: 57, sky: 115, layers: [80, 80, 80, 140, 80], middle: 52, half: 47, small: true }, lane = 15, wide = 12.5;
  const place = (x: number, y: number) => ({ x, y, height: 45 }), near = tunnelWay(ground, place(150, 300), lane), far = tunnelWay(ground, place(330, 300), lane);
  const along = (way: typeof near) => way.filter(p => p.x > trunkOf(ground) + 11 && p.x < 140).map(p => Math.round(p.y));
  assert.deepEqual(new Set(along(near)), new Set(along(far)));
  assert.equal(drawTunnel(far, wide, undefined).wall, drawTunnel(far, wide, undefined).wall);
  // Straight along the lane the walls never leave it, whatever the ground is like there.
  const middle = 300 + 45 / 2 + lane / 2, walls = [...drawTunnel(far, wide, undefined).wall.matchAll(/([\d.]+) ([\d.]+)/g)].map(m => [Number(m[1]), Number(m[2])] as const).filter(([x]) => x > trunkOf(ground) + 14 && x < 318);
  assert.ok(walls.length > 60); assert.ok(walls.every(([, y]) => Math.abs(y - middle) <= lane / 2));
  assert.ok(new Set(walls.map(([, y]) => y)).size > 20, 'The walls are uneven');
});
test('the dig is shown once', () => {
  const first = createPreferenceSession(null, ''); assert.equal(first.dug(), false);
  // Old saved choices see it once too.
  assert.equal(createPreferenceSession(first.serialize(), '').dug(), false);
  first.finishDig(); const next = createPreferenceSession(first.serialize(), '');
  assert.equal(next.dug(), true); assert.equal(next.rhythmsChosen(), true);
  const shared = createPreferenceSession(null, '', { counting }); shared.finishDig(); assert.equal(shared.dug(), false, 'a shared exercise leaves this alone');
});

test('syncopation lights a sounding attack, never the second half of a tie', () => {
  for (const level of [1, 2, 3, 4, 5]) for (const custom of [false, true]) for (const ties of [false, true]) {
    const start = custom ? turnTo(uno(level), 'custom') : uno(level);
    const settings = { ...settingsOf(start), syncopation: true, ties };
    const { source, marks, fits } = featuredExample(settings, ['rule:syncopation']);
    assert.equal(fits, level !== 1);
    assert.equal(marks.length, Number(fits));
    for (const mark of marks) {
      const bar = source.measures[mark.measure]!;
      const attack = deriveMeasure(bar).events.find(e => e.start[0] / e.start[1] === mark.from)!;
      assert.equal(attack.kind, 'note');
      assert.ok(!bar.notes[attack.index - 1]?.tieNext);
      assert.ok(syncopated(attack.start, attack.duration, sourcePolicy(bar).pulse));
    }
  }
});

test('a suggested addition makes the requested find reachable, or no addition is offered', () => {
  const key = 'ingredient:dotted-quarter';
  for (const start of [uno(1), turnTo(uno(1), 'custom')]) {
    const mix = toggle(start, key).choice;
    assert.equal(helpfulAddition(mix, key), 'eighth notes');
    assert.equal(featuredExample(settingsOf(toggle(mix, 'ingredient:eighth').choice), [key]).fits, true);
  }
  const rest = 'ingredient:dotted-quarter-rest';
  assert.equal(helpfulAddition(toggle(uno(2), rest).choice, rest), undefined);
});

test('the Custom dotted quarter example keeps beat 3 visible in 4/4', () => {
  const mix = toggle(toggle(turnTo(uno(2), 'custom'), 'rule:syncopation').choice, 'ingredient:dotted-quarter').choice;
  const { source, marks } = featuredExample(settingsOf(mix), ['ingredient:dotted-quarter']);
  assert.equal(marks.length, 1);
  for (const bar of source.measures) {
    assert.deepEqual(bar.meter, [4, 4]);
    for (const e of deriveMeasure(bar).events) if (e.written.type === 'half' && e.kind === 'note') assert.ok(e.start[1] <= 4);
  }
});
