import { mark } from '../../data/mark.ts';
import { drawWords, measure } from './lettering.ts';
import { softShadow, type Ctx } from './paper.ts';

/** Sizes as shares of the badge's height. */
const LOGO = 0.68;
const PAD = (1 - LOGO) / 2;

const nameIn = (ctx: Ctx, h: number) => measure(ctx, 'Aiora', 'poster', h * 0.56, Infinity);

export function badgeWidth(ctx: Ctx, h: number): number {
  return h * (PAD * 2 + LOGO + 0.24) + nameIn(ctx, h).w;
}

/** Who made the board: on every one, on its own light ground so any photo can sit behind it. */
export function drawBadge(ctx: Ctx, scale: number, w: number, h: number): void {
  const shape = (x: number, y: number, bw: number, bh: number, r: number) => {
    ctx.beginPath();
    ctx.roundRect(x, y, bw, bh, r);
  };
  ctx.save();
  softShadow(ctx, scale, h * 0.2, 0.35);
  ctx.fillStyle = 'rgb(255 255 255 / 0.94)';
  shape(-w / 2, -h / 2, w, h, h * 0.32);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(-w / 2 + h * PAD, (-h * LOGO) / 2);
  ctx.scale((h * LOGO) / 100, (h * LOGO) / 100);
  ctx.fillStyle = mark.tile;
  shape(0, 0, 100, 100, 27);
  ctx.fill();
  ctx.strokeStyle = ctx.fillStyle = mark.ink;
  ctx.lineWidth = 3.1;
  shape(15.5, 15.5, 69, 69, 12.5);
  ctx.stroke();
  for (const d of [mark.star, ...mark.rays]) ctx.fill(new Path2D(d));
  ctx.restore();

  const name = nameIn(ctx, h);
  ctx.save();
  ctx.translate(-w / 2 + h * (PAD + LOGO + 0.16) + name.w / 2, 0);
  drawWords(ctx, name, '#1c2b2f');
  ctx.restore();
}
