/**
 * Deals a list in a new random order each time round. Everyone has a turn before anyone has a second,
 * and nobody comes twice in a row when one round ends and the next begins.
 */
export function shuffledTurns<T>(list: readonly T[], random: () => number = Math.random): () => T {
  if (!list.length) throw Error('Nobody to take a turn');
  let round: T[] = [];
  let last: T | undefined;
  const upTo = (n: number) => Math.floor(random() * n);
  return () => {
    if (!round.length) {
      round = [...list];
      for (let i = round.length - 1; i > 0; i--) {
        const j = upTo(i + 1);
        [round[i], round[j]] = [round[j]!, round[i]!];
      }
      // Turns are taken from the end.
      const next = round.length - 1;
      if (next && round[next] === last) {
        const j = upTo(next);
        [round[next], round[j]] = [round[j]!, round[next]!];
      }
    }
    return (last = round.pop()!);
  };
}
