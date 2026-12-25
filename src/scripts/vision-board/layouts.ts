import { between, shuffled, type Rng } from './random.ts';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LayoutItem {
  /** Width over height of the photo, so its cell can be close to it. */
  aspect: number;
  weight: number;
  /** Paper with words on it: kept out from under the title and the clock. */
  paper: boolean;
}

/** Where item `i` goes. `rect` is before rotation, which is around its centre. */
export interface Slot {
  rect: Rect;
  rot: number;
}

export interface LayoutInput {
  items: readonly LayoutItem[];
  width: number;
  height: number;
  avoid: readonly Rect[];
  rng: Rng;
}

export interface Layout {
  /** How many papers to mix in with this many photos, to carry the words. */
  papers(photos: number, phrases: number, width: number, height: number): number;
  arrange(input: LayoutInput): Slot[];
  /** Small cut-outs lie on top of the photos. */
  cutouts: boolean;
  /** A photo can be given a bigger frame than the others. */
  weights: boolean;
}

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** The area two rectangles have in common. */
function shared(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return Math.max(0, w) * Math.max(0, h);
}

function slice(order: number[], weights: number[], rect: Rect, rng: Rng, out: Rect[]): void {
  if (order.length === 1) {
    out[order[0]!] = rect;
    return;
  }
  const cut = Math.max(1, Math.min(order.length - 1, Math.round(order.length * between(rng, 0.3, 0.7))));
  const [a, b] = [order.slice(0, cut), order.slice(cut)];
  const sum = (list: number[]) => list.reduce((s, i) => s + weights[i]!, 0);
  const share = sum(a) / (sum(a) + sum(b));
  const sideways = rect.w / rect.h > between(rng, 0.75, 1.3);
  if (sideways) {
    slice(a, weights, { ...rect, w: rect.w * share }, rng, out);
    slice(b, weights, { ...rect, x: rect.x + rect.w * share, w: rect.w * (1 - share) }, rng, out);
  } else {
    slice(a, weights, { ...rect, h: rect.h * share }, rng, out);
    slice(b, weights, { ...rect, y: rect.y + rect.h * share, h: rect.h * (1 - share) }, rng, out);
  }
}

/**
 * The Pinterest look: photos edge to edge, a little on top of each other.
 * Tries many random cuts of the page and keeps the one that crops photos least,
 * then grows every cell past its edges so tilting one never opens a gap.
 */
const packed: Layout = {
  // The cut-outs carry the rest of the words, so a paper is never blank.
  papers: (photos, phrases) => Math.min(phrases, photos < 3 ? 1 : photos < 12 ? 2 : photos < 24 ? 1 : 0),
  cutouts: true,
  weights: true,
  arrange({ items, width, height, avoid, rng }) {
    const spread = Math.min(1, items.length / 10);
    let best: Rect[] = [];
    let bestScore = Infinity;
    for (let trial = 0; trial < 240; trial++) {
      const weights = items.map((item) => item.weight * between(rng, 1 - 0.45 * spread, 1 + 0.9 * spread));
      const cells: Rect[] = [];
      slice(shuffled(rng, items.map((_, i) => i)), weights, { x: 0, y: 0, w: width, h: height }, rng, cells);
      let score = 0;
      cells.forEach((cell, i) => {
        const off = Math.abs(Math.log(cell.w / cell.h / items[i]!.aspect));
        score += off * off;
        if (items[i]!.paper && avoid.some((r) => overlaps(cell, r))) score += 4;
      });
      if (score < bestScore) [best, bestScore] = [cells, score];
    }
    return best.map((cell) => {
      const rot = rng() < 0.45 ? between(rng, -0.035, 0.035) : 0;
      const grow = 0.035 * Math.min(cell.w, cell.h) + (Math.max(cell.w, cell.h) / 2) * Math.abs(Math.sin(rot)) * 1.05;
      return { rect: { x: cell.x - grow, y: cell.y - grow, w: cell.w + grow * 2, h: cell.h + grow * 2 }, rot };
    });
  },
};

const columnsFor = (count: number, width: number, height: number) =>
  Math.max(1, Math.round(Math.sqrt((count * width) / height)));

const grid: Layout = {
  // At least one when there are words, as they have nowhere else to go, then as
  // many as it takes for the last row not to be stretched from a cell or two.
  papers(photos, phrases, width, height) {
    let papers = phrases ? 1 : 0;
    for (;;) {
      const cols = columnsFor(photos + papers, width, height);
      const inLastRow = (photos + papers) % cols;
      if (inLastRow === 0 || inLastRow * 2 >= cols) return papers;
      papers++;
    }
  },
  cutouts: false,
  weights: false,
  arrange({ items, width, height, avoid, rng }) {
    const cols = columnsFor(items.length, width, height);
    const rows = Math.ceil(items.length / cols);
    const gap = Math.sqrt(width * height) * 0.008;
    const h = (height - gap * (rows + 1)) / rows;
    const cells = items.map((_, at): Rect => {
      const row = Math.floor(at / cols);
      const inRow = row === rows - 1 ? items.length - cols * (rows - 1) : cols;
      const w = (width - gap * (inRow + 1)) / inRow;
      return { x: gap + (at % cols) * (w + gap), y: gap + row * (h + gap), w, h };
    });
    // Papers take the cells the title and the clock cover least; photos fill the rest in order.
    const covered = cells.map((cell) => avoid.reduce((sum, r) => sum + shared(cell, r), 0));
    const clearest = shuffled(rng, cells.map((_, at) => at)).sort((a, b) => covered[a]! - covered[b]!);
    const forPapers = clearest.slice(0, items.filter((item) => item.paper).length);
    const forPhotos = cells.map((_, at) => at).filter((at) => !forPapers.includes(at));
    return items.map((item) => ({ rect: cells[(item.paper ? forPapers : forPhotos).shift()!]!, rot: 0 }));
  },
};

export const layouts = { packed, grid } satisfies Record<string, Layout>;
export type LayoutId = keyof typeof layouts;

/**
 * Keeps an arrangement until something that should move the photos changes.
 * Swapping two changes their shapes but must only trade their places, so the
 * photos count as a set.
 */
export class Arranger {
  #last: { key: string; slots: Slot[] } | undefined;

  arrange(layout: LayoutId, photos: readonly string[], seed: number, input: LayoutInput): Slot[] {
    const weights = input.items.map((item) => item.weight);
    const key = JSON.stringify([layout, input.width, input.height, seed, weights, [...photos].sort()]);
    if (this.#last?.key !== key) this.#last = { key, slots: layouts[layout].arrange(input) };
    return this.#last.slots;
  }
}
