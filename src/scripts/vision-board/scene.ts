import { layouts, overlaps, type Arranger, type LayoutId, type Rect } from './layouts.ts';
import { moods, type Mood, type MoodId } from './moods.ts';
import { sizes, type BoardSize, type SizeId } from './sizes.ts';
import { badgeWidth, drawBadge } from './badge.ts';
import { titles, type TitleId } from './titles.ts';
import { addGrain, drawPaper, drawTape, isDark, softShadow, type Ctx } from './paper.ts';
import { drawWords, fit, measure, type Face, type Words } from './lettering.ts';
import { between, seeded, type Rng } from './random.ts';

/** How a photo sits in its frame: `x`/`y` pick the part shown, 0 to 1. */
export interface Placement {
  zoom: number;
  x: number;
  y: number;
}

export interface BoardPhoto {
  id: string;
  aspect: number;
  weight: number;
  placement: Placement;
}

export interface Board {
  photos: BoardPhoto[];
  phrases: string[];
  title: string;
  titleStyle: TitleId;
  mood: MoodId;
  layout: LayoutId;
  size: SizeId;
  seed: number;
}

interface Cutout {
  words: Words;
  rect: Rect;
  rot: number;
  look: (typeof cutoutLooks)[number];
}

export interface Scene {
  size: BoardSize;
  mood: Mood;
  tiles: { photo: number | null; phrase: string | null; words: Rect; rect: Rect; rot: number }[];
  /** Drawing order of `tiles`, back to front. */
  order: number[];
  cutouts: Cutout[];
  title: { words: Words; rect: Rect; id: TitleId } | null;
  badge: Rect;
  board: Board;
}

const cutoutLooks: { face: Face; paper: number; edge: 'cut' | 'torn'; size: number; tape: boolean }[] = [
  { face: 'typed', paper: 0, edge: 'torn', size: 1, tape: false },
  { face: 'serif', paper: 2, edge: 'cut', size: 1.05, tape: false },
  { face: 'hand', paper: 0, edge: 'cut', size: 1.45, tape: true },
  { face: 'bold', paper: 1, edge: 'cut', size: 0.92, tape: false },
];

const inflate = (r: Rect, by: number): Rect => ({ x: r.x - by, y: r.y - by, w: r.w + by * 2, h: r.h + by * 2 });

/** Decides where everything goes, in the saved image's own pixels. */
export function compose(ctx: Ctx, board: Board, arranger: Arranger): Scene {
  const size: BoardSize = sizes[board.size];
  const { width, height } = size;
  const mood: Mood = moods[board.mood];
  const layout = layouts[board.layout];
  const rng = seeded(board.seed);
  const unit = Math.sqrt(width * height) / 1000;

  const avoid: Rect[] = [];
  if (size.clock) {
    avoid.push({ x: 0, y: 0, w: width, h: height * size.clock.top });
    avoid.push({ x: 0, y: height * (1 - size.clock.bottom), w: width, h: height * size.clock.bottom });
  }

  let title: Scene['title'] = null;
  if (board.title.trim()) {
    const style = titles[board.titleStyle];
    const words = fit(ctx, board.title.trim(), style.face, width * (width > height ? 0.36 : 0.62), height * 0.2, unit * 330);
    const w = words.w + words.size * style.pad.x * 2;
    const h = words.h + words.size * style.pad.y * 2;
    title = { words, id: board.titleStyle, rect: { x: (width - w) / 2, y: height * (size.clock ? 0.5 : 0.47) - h / 2, w, h } };
    avoid.push(inflate(title.rect, unit * 12));
  }

  const badgeHeight = unit * 54;
  const badge = { w: badgeWidth(ctx, badgeHeight), h: badgeHeight, x: 0, y: 0 };
  badge.x = (width - badge.w) / 2;
  // On a lock screen this is the gap between the two buttons, just above the home bar.
  badge.y = height - badge.h - (size.clock ? height * 0.025 : unit * 22);

  const paperCount = layout.papers(board.photos.length, board.phrases.length, width, height);
  const items = board.photos.map((p) => ({ aspect: p.aspect, weight: p.weight, paper: false }));
  for (let i = 0; i < paperCount; i++) items.push({ aspect: 1.15, weight: 0.5, paper: true });
  const slots = arranger.arrange(board.layout, board.photos.map((p) => p.id), board.seed, { items, width, height, avoid, rng });

  const phrases = [...board.phrases];
  const tiles = slots.map((slot, i) => {
    const isPhoto = i < board.photos.length;
    const words = clearPart(slot.rect, [...avoid, badge], size);
    // A new title can cover a paper that stays put; its words then go elsewhere.
    const readable = words.h > unit * 60;
    return { photo: isPhoto ? i : null, phrase: !isPhoto && readable ? (phrases.shift() ?? null) : null, words, ...slot };
  });
  const order = tiles.map((_, i) => i);
  // Not `rng`: a kept arrangement leaves that one unused, and the order must match.
  const layers = seeded(board.seed + 2);
  // Papers go over the photos, so a neighbour never cuts off their words.
  const depth = tiles.map((tile) => layers() + (tile.photo === null ? 1 : 0));
  order.sort((a, b) => depth[a]! - depth[b]!);

  const taken = [...avoid, ...tiles.filter((t) => t.phrase).map((t) => t.rect), badge];
  // Its own stream of numbers, so editing a photo never moves the words.
  const cutouts = layout.cutouts ? placeCutouts(ctx, phrases, taken, size, unit, seeded(board.seed + 1)) : [];
  return { size, mood, tiles, order, cutouts, title, badge, board };
}

/** The tallest band of a paper that the board's edges, the title and the clock leave free. */
function clearPart(rect: Rect, avoid: readonly Rect[], size: BoardSize): Rect {
  const left = Math.max(0, rect.x);
  const w = Math.min(size.width, rect.x + rect.w) - left;
  let bands: [number, number][] = [[Math.max(0, rect.y), Math.min(size.height, rect.y + rect.h)]];
  for (const r of avoid.filter((a) => overlaps(a, rect)))
    bands = bands.flatMap(([from, to]): [number, number][] => [[from, Math.min(to, r.y)], [Math.max(from, r.y + r.h), to]]);
  const [from, to] = bands.reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a));
  return { x: left, y: from, w, h: Math.max(0, to - from) };
}

function placeCutouts(ctx: Ctx, phrases: string[], avoid: Rect[], size: BoardSize, unit: number, rng: Rng): Cutout[] {
  const placed: Cutout[] = [];
  const margin = unit * 26;
  const first = Math.floor(rng() * cutoutLooks.length);
  phrases.forEach((phrase, i) => {
    const look = cutoutLooks[(first + i) % cutoutLooks.length]!;
    const type = unit * 33 * look.size;
    const words = measure(ctx, phrase, look.face, type, unit * 270);
    const w = words.w + type * 1.3;
    const h = words.h + type * 0.95;
    let best: Rect | undefined;
    let bestRoom = 0;
    for (let trial = 0; trial < 160; trial++) {
      const rect = {
        x: between(rng, margin, size.width - w - margin),
        y: between(rng, margin, size.height - h - margin),
        w,
        h,
      };
      if (avoid.some((r) => overlaps(inflate(rect, unit * 10), r))) continue;
      const room = Math.min(
        unit * 600,
        ...placed.map((p) => Math.hypot(p.rect.x + p.rect.w / 2 - rect.x - w / 2, p.rect.y + p.rect.h / 2 - rect.y - h / 2)),
      );
      if (placed.some((p) => overlaps(inflate(p.rect, unit * 30), rect))) continue;
      if (room > bestRoom) [best, bestRoom] = [rect, room];
    }
    // No room left means the board is full: a missing line beats a pile of them.
    if (best) placed.push({ words, rect: best, rot: between(rng, -0.07, 0.07), look });
  });
  return placed;
}

export type PhotoSource = (index: number, longSide: number) => Promise<CanvasImageSource & { width: number; height: number }>;

/** Draws a scene. `scale` is 1 for the saved image and smaller for the preview. */
export async function paint(ctx: Ctx, scene: Scene, scale: number, source: PhotoSource): Promise<void> {
  const { size, mood, board } = scene;
  const { width, height } = size;
  const unit = Math.sqrt(width * height) / 1000;
  const around = (rect: Rect, rot: number, draw: () => void) => {
    ctx.save();
    ctx.translate(rect.x + rect.w / 2, rect.y + rect.h / 2);
    ctx.rotate(rot);
    draw();
    ctx.restore();
  };

  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = mood.papers[0]!;
  ctx.fillRect(0, 0, width, height);

  for (const i of scene.order) {
    const { photo, phrase, words, rect, rot } = scene.tiles[i]!;
    const rng = seeded(board.seed * 31 + i);
    if (photo !== null) {
      const { placement, aspect } = board.photos[photo]!;
      const cover = Math.max(rect.w / aspect, rect.h) * Math.max(1, aspect);
      const image = await source(photo, cover * placement.zoom * scale);
      const crop = cropOf(image.width, image.height, rect, placement);
      around(rect, rot, () => {
        if (board.layout !== 'grid') {
          ctx.save();
          softShadow(ctx, scale, unit * 16, 0.42);
          ctx.fillStyle = '#222';
          ctx.fillRect(-rect.w / 2 + 1, -rect.h / 2 + 1, rect.w - 2, rect.h - 2);
          ctx.restore();
        }
        ctx.drawImage(image, crop.x, crop.y, crop.w, crop.h, -rect.w / 2, -rect.h / 2, rect.w, rect.h);
      });
    } else {
      const color = mood.papers[i % 2]!;
      around(rect, rot, () => {
        if (board.layout === 'grid') {
          ctx.fillStyle = color;
          ctx.fillRect(-rect.w / 2, -rect.h / 2, rect.w, rect.h);
        } else drawPaper(ctx, scale, rng, rect.w, rect.h, { color, edge: 'cut' });
        if (phrase) {
          const face: Face = i % 2 ? 'serif' : 'hand';
          ctx.translate(words.x + words.w / 2 - rect.x - rect.w / 2, words.y + words.h / 2 - rect.y - rect.h / 2);
          drawWords(ctx, fit(ctx, phrase, face, words.w * 0.76, words.h * 0.66, unit * 92), isDark(color) ? mood.papers[0]! : mood.ink);
        }
      });
    }
  }
  addGrain(ctx, { x: 0, y: 0, w: width, h: height }, 0.04);

  scene.cutouts.forEach(({ words, rect, rot, look }, i) => {
    const rng = seeded(board.seed * 57 + i);
    const color = mood.papers[look.paper]!;
    around(rect, rot, () => {
      drawPaper(ctx, scale, rng, rect.w, rect.h, { color, edge: look.edge });
      drawWords(ctx, words, isDark(color) ? mood.papers[0]! : mood.ink);
      if (look.tape) drawTape(ctx, rng, 0, -rect.h / 2, Math.min(rect.w * 0.42, unit * 90));
    });
  });

  if (scene.title) {
    const { id, words, rect } = scene.title;
    const style = titles[id];
    around(rect, style.rot, () =>
      style.draw(ctx, { words, w: rect.w, h: rect.h, mood, rng: seeded(board.seed + 5), scale }),
    );
  }

  around(scene.badge, 0, () => drawBadge(ctx, scale, scene.badge.w, scene.badge.h));
}

export function cropOf(iw: number, ih: number, rect: Rect, { zoom, x, y }: Placement): Rect {
  const scale = Math.max(rect.w / iw, rect.h / ih) * zoom;
  const [w, h] = [rect.w / scale, rect.h / scale];
  return { x: (iw - w) * x, y: (ih - h) * y, w, h };
}

/** The photo under a point, front to back. */
export function photoAt(scene: Scene, x: number, y: number): number | null {
  for (const i of [...scene.order].reverse()) {
    const { rect, rot, photo } = scene.tiles[i]!;
    const [dx, dy] = [x - rect.x - rect.w / 2, y - rect.y - rect.h / 2];
    const lx = dx * Math.cos(-rot) - dy * Math.sin(-rot);
    const ly = dx * Math.sin(-rot) + dy * Math.cos(-rot);
    if (Math.abs(lx) <= rect.w / 2 && Math.abs(ly) <= rect.h / 2) return photo;
  }
  return null;
}
