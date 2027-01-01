import { sheet, tile } from '../../../official/shared/ui/dig/art.ts';

export const helpers = [{ name: 'Daisy', side: -1 }, { name: 'Trooper', side: 1 }] as const;
type Role = Parameters<typeof tile>[0];

/** One decoded sheet for the yard. Copy only when the film advances, independently of the hop. */
export function cast() {
  const sheetImage = new Image();
  sheetImage.src = sheet;
  function actor(role: Role, className: string) {
    const image = document.createElement('canvas');
    image.className = className;
    image.setAttribute('aria-hidden', 'true');
    const pen = image.getContext('2d')!;
    const { width, height } = tile(role, null);
    image.width = width || 128;
    image.height = height || 128;
    let previous = -1, time: number | null = null, away = false;
    function show(seconds: number | null, travelling = false) {
      away = travelling;
      image.hidden = !width && away;
      time = seconds;
      if (!sheetImage.naturalWidth) return;
      const { x, y } = tile(role, seconds, away);
      const at = y * sheetImage.naturalWidth + x;
      if (at === previous) return;
      previous = at;
      pen.clearRect(0, 0, image.width, image.height);
      if (width) pen.drawImage(sheetImage, x, y, width, height, 0, 0, width, height);
      else pen.drawImage(sheetImage, 0, 0, image.width, image.height);
    }
    sheetImage.addEventListener('load', () => show(time, away), { once: true });
    function place(wide: number, x: number, floor: number) {
      const tall = wide * image.height / image.width;
      image.style.width = wide + 'px';
      image.style.height = tall + 'px';
      image.style.left = x - wide / 2 + 'px';
      image.style.top = floor - tall + 'px';
      return tall;
    }
    return { image, show, place, margin: width ? 1.25 : 1 };
  }
  const pair = actor('pair', 'dig-digger'), solo = actor('solo', 'dig-runner');
  const friends = helpers.map(({ name, side }) => {
    const friend = actor(side < 0 ? 'left' : 'right', 'dig-friend');
    if (side > 0) friend.image.style.transform = 'scaleX(-1)';
    return { ...friend, name, side };
  });
  return { pair, solo, friends };
}
