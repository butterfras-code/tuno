// Pieces of a companion's performance that every buddy does the same way.

// Sends a treat from a point on the page into a buddy's mouth. Both ends may move while it flies.
// `arc` is how high it rises. With no point given it comes from `from`, or stays where the pose put it.
export const toss = (biteMatrix, arc, from) => ({
  aim(pose, flight, source = from && new DOMPoint(...from)) {
    if (!source || flight < 0 || flight >= 1) return pose;
    const left = 1 - flight,
      local = source.matrixTransform(biteMatrix(pose).inverse()),
      [, , turn, size] = pose.treat;
    return { ...pose, treat: [left * local.x, left * local.y - 4 * left * flight * arc, turn, size] };
  },
  // The starting point that puts the treat exactly at `center` at this moment of the flight.
  origin(pose, flight, center) {
    const matrix = biteMatrix(pose),
      local = center.matrixTransform(matrix.inverse()),
      left = 1 - flight;
    return new DOMPoint(local.x / left, (local.y + 4 * left * flight * arc) / left).matrixTransform(matrix);
  },
});

// He finishes the treat he just caught, and then smiles. `smile(last, t)` blends out of his last bite.
export function finish(carry, smile, duration = 390) {
  const over = Math.max(0, carry.end - carry.offset),
    last = carry.at(carry.end).pose;
  return {
    end: over + duration,
    at: (time) =>
      time < over ? carry.at(time + carry.offset) : { pose: smile(last, (time - over) / duration), flight: -1 },
  };
}
