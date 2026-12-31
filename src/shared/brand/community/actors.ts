import type { ThreatKind } from '../../../apps/tunotes/engine/yard-guard.ts';

type Brush = CanvasRenderingContext2D;
function token(c: Brush, color: string, width: number, height: number) {
  c.save();
  c.fillStyle = color;
  c.strokeStyle = '#133951';
  c.lineWidth = 3;
  c.beginPath();
  c.roundRect(-width / 2, -height / 2, width, height, 6);
  c.fill();
  c.stroke();
  c.restore();
}

export function createYardActors() {
  return {
    payload(c: Brush, kind: ThreatKind, scale = 1, mega = false) {
      const width = kind === 'limb' ? (mega ? 110 : 80) : 25;
      token(c, kind === 'acorn' ? '#ffbe47' : '#ff8362', width * scale, (kind === 'pinecone' ? 36 : 24) * scale);
    },
    squirrel(c: Brush, reach: number, _braced: boolean, _index: number) { token(c, '#ffbe47', 45 + reach * 4, 36); },
    bird(c: Brush, phase: number, _opened: boolean) { token(c, '#72c8ee', 55, 22 + Math.sin(phase) * 5); },
    drone(c: Brush, _wave: number, loaded: boolean) { token(c, loaded ? '#ff8362' : '#b7ccdb', 66, 26); },
  };
}
