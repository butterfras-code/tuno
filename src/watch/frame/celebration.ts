import { showCelebration } from '../../shared/ui/celebration.ts';
import { signature } from '../../official/shared/ui/signature.ts';
import { initTheme } from '../../shared/theme/state.ts';
import { arm, ring } from '../../board/alarm.ts';

/** The board's celebration on a page of its own, with the same performance, message and chime. */
initTheme();
arm();
const call = document.createElement('button');
call.type = 'button';
call.ariaLabel = 'Super celebration';
call.onclick = () => showCelebration('Ollie', 'Look at you go!', document.createElement('button'), ring, { act: signature('Ollie'), manual: false });
document.querySelector('#app')!.append(call);
