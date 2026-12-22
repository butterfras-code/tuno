import { instrumentPresets, instrumentRangePresets } from '../src/apps/tunotes/domain/presets.ts';
import { ledgerPositions, staffPosition } from '../src/apps/tunotes/domain/notation.ts';
import { sections, sum, type Config } from './config.ts';
import { choose, clamp, stream, normal } from './random.ts';

export function classroom(c: Config) {
  const order = stream(c.seed, 'ready');
  return sections
    .flatMap(([instrument, code, id], section) =>
      Array.from({ length: c.counts[section]! }, (_, index) => {
        const key = section + '-' + index;
        const draw = stream(c.seed, key, 'traits');
        const vary = (level: number) => clamp(level + c.variation * (2 * draw() - 1));
        const group = choose(c.fluency, draw);
        const rank = draw();
        const npm = c.low[group]! + rank * (c.high[group]! - c.low[group]!);
        const accuracy = clamp(c.accuracy + (group - 1.85) * 0.018 + (2 * draw() - 1) * c.accuracySpread);
        const patience = c.thresholds[choose(c.patience, draw)]! * (0.8 + 0.4 * draw());
        const style = choose(c.waiting, draw);
        const range = (c.beginner ? instrumentPresets : instrumentRangePresets).find(
          (p) => p.instrument === id && (c.beginner || p.id.endsWith('one-and-half-octaves')),
        )!;
        const difficulty = range.pool.map(
          (p, i) =>
            1 +
            (2 * draw() - 1) * c.familiarity +
            (i === 0 || i === range.pool.length - 1 ? c.edge : 0) +
            Math.abs(p.accidental) * c.accidental +
            c.ledger * ledgerPositions(staffPosition(p, range.clef)).length,
        );
        const mean = sum(difficulty) / difficulty.length;
        const rng = (role: string) => stream(c.seed, c.trial, key, role);
        return {
          key,
          // Within-group standardized uniform rank plus independent stable heterogeneity.
          median:
            c.medians[group]! *
            Math.exp(
              c.personSD *
                (c.correlation * Math.sqrt(12) * (0.5 - rank) +
                  Math.sqrt(1 - c.correlation ** 2) * normal(stream(c.seed, key, 'speed'))),
            ),
          timing: rng('timing'),
          switching: rng('switch'),
          ready: order(),
          instrument: String(instrument),
          code: String(code),
          range,
          group,
          npm,
          accuracy,
          patience,
          style,
          difficulty: difficulty.map((x) => x / mean),
          jitter: c.consistency * (0.5 + draw()),
          pressure: c.pressure * (0.5 + draw()),
          competitiveness: vary(c.competitiveness),
          motivation: vary(c.motivation),
          distractibility: vary(c.distractibility),
          resilience: vary(c.resilience),
          awareness: vary(c.awareness),
          recovery: c.recovery * (1 + c.variation * (2 * draw() - 1)),
          behavior: rng('behavior'),
          noticing: rng('cue'),
          privateNotes: rng('practice'),
          responses: rng('response'),
          pitches: rng('pitch'),
          practice: rng('effort'),
        };
      }),
    )
    .map((traits, i) => ({
      ...traits,
      name:
        ['Alto', 'Bebop', 'Coda', 'Disco', 'Echo', 'Funky', 'Groove', 'Jazz', 'Legato', 'Tempo'][i % 10] +
        ' ' +
        ['Beagle', 'Boxer', 'Collie', 'Corgi', 'Doodle', 'Hound', 'Husky', 'Lab', 'Pug', 'Terrier'][
          Math.floor(i / 10)
        ],
    }));
}
export type Profile = ReturnType<typeof classroom>[number];
