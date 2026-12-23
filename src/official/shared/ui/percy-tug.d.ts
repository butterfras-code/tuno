export const rig: {
  defs: string;
  dog(
    time: number,
    pull: number,
    tilt: number,
    phase: number,
    active: number,
  ): { body: string; head: string; x: number; y: number };
};
