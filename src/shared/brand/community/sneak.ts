import type { Buddy } from '../../theme/buddy.ts';
import type { Walker } from '../../../official/shared/ui/sneak.ts';

/** The neutral mascot has no walk. It fades in and out. */
export function sneak(_id: Buddy): Walker | undefined {
  return undefined;
}
