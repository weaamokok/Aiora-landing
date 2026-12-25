import { drawPaper, isDark, softShadow, type Ctx } from './paper.ts';
import { drawWords, eachLine, type Face, type Words } from './lettering.ts';
import type { Mood } from './moods.ts';
import type { Rng } from './random.ts';

export interface TitleStyle {
  face: Face;
  /** Space around the words, as a share of the letter size. */
  pad: { x: number; y: number };
  rot: number;
  draw(ctx: Ctx, args: { words: Words; w: number; h: number; mood: Mood; rng: Rng; scale: number }): void;
}

const torn: TitleStyle = {
  face: 'serif',
  pad: { x: 0.36, y: 0.06 },
  rot: -0.035,
  draw(ctx, { words, w, h, mood, rng, scale }) {
    drawPaper(ctx, scale, rng, w, h, { color: mood.papers[0]!, edge: 'torn' });
    drawWords(ctx, words, mood.ink);
  },
};

const block: TitleStyle = {
  face: 'poster',
  pad: { x: 0.32, y: 0.06 },
  rot: 0,
  draw(ctx, { words, w, h, mood, rng, scale }) {
    drawPaper(ctx, scale, rng, w, h, { color: mood.accent, edge: 'cut' });
    drawWords(ctx, words, isDark(mood.accent) ? mood.papers[0]! : mood.ink);
  },
};

const serif: TitleStyle = {
  face: 'serif',
  pad: { x: 0.05, y: 0 },
  rot: 0,
  draw(ctx, { words, scale }) {
    ctx.save();
    softShadow(ctx, scale, words.size * 0.22, 0.75);
    // Twice: one soft shadow isn't enough to lift white letters off a bright photo.
    drawWords(ctx, words, '#fffaf2');
    drawWords(ctx, words, '#fffaf2');
    ctx.restore();
  },
};

const balloon: TitleStyle = {
  face: 'poster',
  pad: { x: 0.16, y: 0.08 },
  rot: 0.02,
  draw(ctx, { words, w, h, mood, scale }) {
    const { dark, mid, light } = mood.balloon;
    const s = words.size;
    // Numbers and capitals can swell; the small holes in other letters would fill in.
    const puff = words.lines.every((l) => /^[\d\s\p{P}\p{Lu}]+$/u.test(l.text)) ? 1 : 0.5;
    ctx.save();
    ctx.lineJoin = 'round';
    const line = (text: string, y: number, width: number, style: string | CanvasGradient) => {
      ctx.lineWidth = s * width;
      ctx.strokeStyle = style;
      ctx.strokeText(text, 0, y);
    };
    eachLine(ctx, words, (text, y) => {
      ctx.save();
      softShadow(ctx, scale, s * 0.16, 0.45);
      line(text, y, 0.17 * puff, dark);
      ctx.restore();
      const skin = ctx.createLinearGradient(0, y - s * 0.78, 0, y + s * 0.08);
      skin.addColorStop(0, light);
      skin.addColorStop(0.42, mid);
      skin.addColorStop(0.72, dark);
      skin.addColorStop(1, mid);
      line(text, y, 0.12 * puff, skin);
      ctx.fillStyle = skin;
      ctx.fillText(text, 0, y);
    });
    ctx.restore();

    // The shine: letters minus the same letters moved a little, which leaves
    // a bright rim on the lit side of every curve.
    const shine = document.createElement('canvas');
    shine.width = Math.ceil(w * scale);
    shine.height = Math.ceil(h * scale);
    const sc = shine.getContext('2d')!;
    sc.setTransform(scale, 0, 0, scale, shine.width / 2, shine.height / 2);
    sc.lineJoin = 'round';
    eachLine(sc, words, (text, y) => {
      sc.fillStyle = sc.strokeStyle = '#fff';
      sc.lineWidth = s * 0.05 * puff;
      sc.fillText(text, 0, y);
      sc.strokeText(text, 0, y);
      sc.globalCompositeOperation = 'destination-out';
      sc.fillText(text, s * 0.018, y + s * 0.03);
      sc.strokeText(text, s * 0.018, y + s * 0.03);
      sc.globalCompositeOperation = 'source-over';
    });
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.drawImage(shine, -w / 2, -h / 2, w, h);
    ctx.restore();
  },
};

export const titles = { torn, serif, block, balloon } satisfies Record<string, TitleStyle>;
export type TitleId = keyof typeof titles;
