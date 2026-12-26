import type { Ctx } from './paper.ts';

/** Each face is a font per script (Latin, Arabic, Cyrillic, Korean): the browser picks per letter. */
export const faces = {
  serif: "'Abril Fatface', 'Amiri', 'Yeseva One', 'Song Myung', serif",
  poster: "'Lilita One', 'Lalezar', 'Dela Gothic One', 'Black Han Sans', sans-serif",
  hand: "'Caveat', 'Aref Ruqaa', 'Nanum Pen Script', cursive",
  typed: "'Special Elite', 'Amiri', 'PT Mono', 'Gowun Batang', monospace",
  bold: "800 'Roboto Flex Variable', 'Cairo Variable', 'Gowun Batang', sans-serif",
} as const;
export type Face = keyof typeof faces;

const isArabic = (text: string) => /[\u0600-\u06ff]/.test(text);

function setFont(ctx: Ctx, face: Face, size: number, text: string): void {
  const [, weight = '', family = ''] = /^(\d+ )?(.*)$/.exec(faces[face])!;
  // Lilita has no ş, ğ or İ. Picking per letter would mix two fonts inside a Turkish word.
  const whole = face === 'poster' && /[ĞğİŞş]/.test(text) ? family.replace("'Lilita One', ", '') : family;
  ctx.font = `${weight}${size}px ${whole}`;
  ctx.direction = isArabic(text) ? 'rtl' : 'ltr';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
}

const hangul = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/;
/** Almost 2 MB, so only for words that need them. */
const korean = /Song Myung|Black Han Sans|Nanum Pen Script|Gowun Batang/;

/** Canvas text doesn't wait for web fonts, so they load before the first draw. */
export async function loadFaces(text: string): Promise<void> {
  // Korean fonts come as hundreds of small files whose list alone is heavy, so only that page loads it.
  if (document.documentElement.lang === 'ko') await import('./faces-ko').catch(() => {}); // the system's Korean font will do
  const wanted = Object.values(faces).flatMap((face) => {
    const [, weight = '', families = ''] = /^(\d+ )?(.*)$/.exec(face)!;
    return families.split(', ').filter((f) => f.startsWith("'") && (hangul.test(text) || !korean.test(f))).map((f) => `${weight}40px ${f}`);
  });
  await Promise.allSettled(wanted.map((font) => document.fonts.load(font, text || 'a')));
}

export interface Words {
  lines: { text: string; struck: boolean }[];
  face: Face;
  size: number;
  leading: number;
  w: number;
  h: number;
}

const lineHeight = (face: Face, text: string) => (isArabic(text) ? 1.5 : face === 'hand' ? 1 : 1.16);

/** Wraps at a size. `~words~` on a line of its own is crossed out. */
export function measure(ctx: Ctx, text: string, face: Face, size: number, maxWidth: number): Words {
  setFont(ctx, face, size, text);
  const lines: Words['lines'] = [];
  for (const raw of text.split('\n')) {
    const struck = /^~.*~$/.test(raw);
    let line = '';
    for (const word of raw.replace(/^~|~$/g, '').split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > maxWidth) {
        lines.push({ text: line, struck });
        line = word;
      } else line = next;
    }
    if (line) lines.push({ text: line, struck });
  }
  const leading = size * lineHeight(face, text);
  const w = Math.max(0, ...lines.map((l) => ctx.measureText(l.text).width));
  return { lines, face, size, leading, w, h: leading * lines.length };
}

/** The largest size at which the words fit the box. */
export function fit(ctx: Ctx, text: string, face: Face, w: number, h: number, max: number): Words {
  let [low, high] = [1, max];
  for (let i = 0; i < 14; i++) {
    const mid = (low + high) / 2;
    const at = measure(ctx, text, face, mid, w);
    if (at.w <= w && at.h <= h) low = mid;
    else high = mid;
  }
  return measure(ctx, text, face, low, w);
}

/** Words centred on the origin; `paint` lets a title draw each line its own way. */
export function eachLine(ctx: Ctx, words: Words, paint: (text: string, y: number) => void): void {
  const all = words.lines.map((l) => l.text).join(' ');
  setFont(ctx, words.face, words.size, all);
  words.lines.forEach((line, i) => {
    const m = ctx.measureText(line.text);
    const middle = -words.h / 2 + words.leading * (i + 0.5);
    // Centred on the ink, because faces sit very differently on their baseline.
    const ref = ctx.measureText(isArabic(line.text) ? line.text : 'x0');
    const y = middle + (ref.actualBoundingBoxAscent - ref.actualBoundingBoxDescent) / 2;
    paint(line.text, y);
    if (line.struck) {
      ctx.save();
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = words.size * 0.07;
      ctx.beginPath();
      ctx.moveTo(-m.width / 2 - words.size * 0.12, middle);
      ctx.lineTo(m.width / 2 + words.size * 0.12, middle);
      ctx.stroke();
      ctx.restore();
    }
  });
}

export function drawWords(ctx: Ctx, words: Words, color: string): void {
  ctx.save();
  ctx.fillStyle = color;
  eachLine(ctx, words, (text, y) => ctx.fillText(text, 0, y));
  ctx.restore();
}
