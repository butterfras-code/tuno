/** Frozen pre-split charts, solely to validate historical backup scores. Never infer a string from a hand mask. */
import { binaryFingering } from '../../../shared/input/fingering-code.ts';
import type { FingerName, FingeringCode } from '../../../shared/input/fingering-code.ts';
import type { FingeringConfiguration } from '../domain/fingering.ts';

const positions: readonly FingerName[] = ['leftIndex', 'leftMiddle', 'leftRing', 'leftLittle'];
const fingers = ['f','d','s','a'].map((key, position) => ({
  position: positions[position]!, key, label: String(position + 1), accessibleLabel: `Finger ${position + 1}`,
}));
function codes(finger: number): FingeringCode[] {
  if (!finger) return ['00000|00000'];
  return Array.from({length: 2 ** (finger - 1)}, (_, lower) =>
    binaryFingering(positions.filter((_, i) => i === finger - 1 || i < finger - 1 && Boolean(lower & (1 << i)))));
}
function chart(instrument: string, opens: number[], pattern: number[], top: number[]): FingeringConfiguration {
  const pitches: Record<number, FingeringCode[]> = {};
  opens.forEach((open, index) => {
    [0,2,4,5,7].forEach((offset, degree) => {
      const finger = (index === opens.length - 1 ? top : pattern)[degree]!;
      const pitch = open + offset;
      pitches[pitch] = [...new Set([...(pitches[pitch] ?? []), ...codes(finger)])];
    });
  });
  if (instrument === 'violin') {
    for (const open of opens) {
      pitches[open] = [...new Set([...codes(0), ...pitches[open]!])];
    }
  }
  return {instrument, fingers, pitches, hand: 'left', control: 'finger'};
}
export const legacyStringFingerings = [
  chart('violin', [55,62,69,76], [0,1,2,3,4], [0,1,2,3,4]),
  chart('viola', [48,55,62,69], [0,1,2,3,4], [0,1,2,3,4]),
  chart('cello', [36,43,50,57], [0,1,3,4,0], [0,1,3,4,1]),
  chart('double-bass', [40,45,50,55], [0,1,4,0,1], [0,1,4,1,4]),
] as const;
