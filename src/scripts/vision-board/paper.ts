import { between, seeded, type Rng } from './random.ts';
import type { Rect } from './layouts.ts';

export type Ctx = CanvasRenderingContext2D;

let grainTile: HTMLCanvasElement | undefined;

function grain(): HTMLCanvasElement {
  if (grainTile) return grainTile;
  const tile = document.createElement('canvas');
  tile.width = tile.height = 256;
  const ctx = tile.getContext('2d')!;
  const image = ctx.createImageData(256, 256);
  const rng = seeded(7);
  for (let i = 0; i < image.data.length; i += 4) {
    image.data[i] = image.data[i + 1] = image.data[i + 2] = rng() < 0.5 ? 0 : 255;
    image.data[i + 3] = rng() * 255;
  }
  ctx.putImageData(image, 0, 0);
  return (grainTile = tile);
}

/** Film grain over an area: what makes photos and paper look like one print. */
export function addGrain(ctx: Ctx, rect: Rect, alpha: number): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = ctx.createPattern(grain(), 'repeat')!;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  ctx.restore();
}

/** Shadows ignore the canvas transform, so the preview passes its own scale. */
export function softShadow(ctx: Ctx, scale: number, size: number, alpha = 0.34): void {
  ctx.shadowColor = `rgb(0 0 0 / ${alpha})`;
  ctx.shadowBlur = size * scale;
  ctx.shadowOffsetY = size * 0.28 * scale;
}

function noShadow(ctx: Ctx): void {
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = ctx.shadowOffsetY = 0;
}

function tornPath(rng: Rng, w: number, h: number, rough: number): Path2D {
  const path = new Path2D();
  const step = rough * 0.9;
  let drift = 0;
  const wobble = () => {
    drift = drift * 0.82 + between(rng, -rough, rough) * 0.32;
    return drift + between(rng, -rough, rough) * 0.16;
  };
  const points: [number, number][] = [];
  for (let x = 0; x < w; x += step) points.push([x, wobble()]);
  for (let y = 0; y < h; y += step) points.push([w + wobble(), y]);
  for (let x = w; x > 0; x -= step) points.push([x, h + wobble()]);
  for (let y = h; y > 0; y -= step) points.push([wobble(), y]);
  points.forEach(([x, y], i) => (i ? path.lineTo(x - w / 2, y - h / 2) : path.moveTo(x - w / 2, y - h / 2)));
  path.closePath();
  return path;
}

function cutPath(rng: Rng, w: number, h: number): Path2D {
  const off = () => between(rng, -0.025, 0.025) * h;
  const path = new Path2D();
  path.moveTo(-w / 2 + off(), -h / 2 + off());
  path.lineTo(w / 2 + off(), -h / 2 + off());
  path.lineTo(w / 2 + off(), h / 2 + off());
  path.lineTo(-w / 2 + off(), h / 2 + off());
  path.closePath();
  return path;
}

export interface PaperLook {
  color: string;
  edge: 'cut' | 'torn';
}

/** A piece of paper centred on the origin. */
export function drawPaper(ctx: Ctx, scale: number, rng: Rng, w: number, h: number, look: PaperLook): void {
  const size = Math.min(w, h);
  ctx.save();
  softShadow(ctx, scale, size * 0.12 + 6);
  let body: Path2D;
  if (look.edge === 'torn') {
    const rough = Math.max(5, size * 0.055);
    // The pale fibre a tear leaves behind, showing past the coloured face.
    ctx.fillStyle = '#fffdf8';
    ctx.fill(tornPath(rng, w + rough * 1.1, h + rough * 1.1, rough));
    noShadow(ctx);
    body = tornPath(rng, w, h, rough);
  } else {
    body = cutPath(rng, w, h);
  }
  ctx.fillStyle = look.color;
  ctx.fill(body);
  noShadow(ctx);
  ctx.clip(body);
  const light = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  light.addColorStop(0, 'rgb(255 255 255 / 0.12)');
  light.addColorStop(1, 'rgb(0 0 0 / 0.08)');
  ctx.fillStyle = light;
  ctx.fillRect(-w, -h, w * 2, h * 2);
  addGrain(ctx, { x: -w, y: -h, w: w * 2, h: h * 2 }, 0.07);
  ctx.restore();
}

export function drawTape(ctx: Ctx, rng: Rng, x: number, y: number, w: number): void {
  const h = w * 0.3;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(between(rng, -0.12, 0.12));
  ctx.fillStyle = 'rgb(244 234 208 / 0.72)';
  ctx.beginPath();
  const teeth = 5;
  ctx.moveTo(-w / 2, -h / 2);
  ctx.lineTo(w / 2, -h / 2);
  for (let i = 1; i <= teeth * 2; i++) ctx.lineTo(w / 2 - (i % 2 ? h * 0.1 : 0), -h / 2 + (h * i) / (teeth * 2));
  ctx.lineTo(-w / 2, h / 2);
  for (let i = 1; i < teeth * 2; i++) ctx.lineTo(-w / 2 + (i % 2 ? h * 0.1 : 0), h / 2 - (h * i) / (teeth * 2));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

const luma = (hex: string) =>
  parseInt(hex.slice(1, 3), 16) * 0.299 + parseInt(hex.slice(3, 5), 16) * 0.587 + parseInt(hex.slice(5, 7), 16) * 0.114;

export const isDark = (hex: string) => luma(hex) < 140;
