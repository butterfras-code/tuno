import { el } from '../../../shared/ui/components.ts';
import { C_MAJOR, parsePitch } from '../domain/notation.ts';
import type { vocalRanges } from '../domain/presets.ts';
import { renderStaff } from './staff.ts';
import trumpet from '../../../assets/icons/trumpet.svg';
import violin from '../../../assets/icons/violin.svg';
import score from '../../../assets/icons/choir-score.svg';

export const ensembleIcons = {Band:trumpet,Orchestra:violin,Vocal:score};

export function instrumentIcon(asset: string) {
  const icon = el('span','range-picker-instrument-icon');
  icon.setAttribute('aria-hidden','true');
  icon.style.maskImage = `url(${JSON.stringify(asset)})`;
  return icon;
}

export function voiceIcon(voice: typeof vocalRanges[number]) {
  const staff = renderStaff(parsePitch(voice.ranges[2][1]), voice.clef, C_MAJOR);
  staff.setAttribute('class','voice-register-icon');
  staff.setAttribute('aria-hidden','true');
  return staff;
}
