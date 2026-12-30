import type { Call, Companion, Performance, Pose } from './contract.ts';

export function toss(biteMatrix: Companion['biteMatrix'], arc: number, from?: [number, number]): Pick<Companion, 'aim' | 'origin'>;
export function finish(carry: NonNullable<Call['carry']>, smile: (last: Pose, progress: number) => Pose, duration?: number): Performance;
