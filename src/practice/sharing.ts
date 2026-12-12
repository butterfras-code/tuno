import type { Action, PracticeStore } from './state.ts';
import { toolKeys, type ToolActivity } from '../shared/sharing/tools.ts';
export { toolAdapter, type ToolActivity } from '../shared/sharing/tools.ts';

const actions = {
  focus:'focus', tunerAccuracy:'tuner-accuracy', toneNote:'tone-note', octave:'octave', sustain:'sustain', toneSound:'tone-sound',
  tempo:'tempo', meter:'meter', numbered:'numbered', subdivision:'subdivision', accent:'accent', clickSound:'click-sound',
} as const;
export function captureTools(store: PracticeStore): ToolActivity {
  return Object.fromEntries(toolKeys.map(k => [k,structuredClone(store.get()[k])])) as ToolActivity;
}
export function applyTools(store: PracticeStore, value: ToolActivity) {
  store.dispatch({type:'settings',value:{a4:value.a4,transposition:value.transposition,showUno:value.showUno}});
  for (const [key,type] of Object.entries(actions)) store.dispatch({type,value:value[key as keyof typeof actions]} as Action);
  store.dispatch({type:'pitch',value:value.manualHz});
  value.beatAccents.forEach((v,i) => { if (store.get().beatAccents[i] !== v) store.dispatch({type:'beat-accent',value:i}); });
}
