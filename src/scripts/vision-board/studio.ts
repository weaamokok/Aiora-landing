import { track } from '../analytics';
import { detectPlatform } from '../store-links';
import { loadFaces } from './lettering';
import { PhotoStore } from './photos';
import { compose, cropOf, paint, photoAt, type Board, type BoardPhoto, type Scene } from './scene';
import type { SiteCopy } from '../../i18n/site/en';
import { Arranger, layouts, type LayoutId } from './layouts';
import type { MoodId } from './moods';
import type { SizeId } from './sizes';
import { exampleBoards, exampleIds, type ExampleId } from '../../data/example-boards';
import type { TitleId } from './titles';

const MAX_PHOTOS = 40;
const BIGGER = 2.4;

const form = document.querySelector<HTMLFormElement>('[data-studio]')!;
const find = <T extends HTMLElement>(name: string) => document.querySelector<T>(`[data-${name}]`)!;
const copy = JSON.parse(form.dataset.copy!) as SiteCopy['visionBoard'];
const canvas = find<HTMLCanvasElement>('canvas');
const ctx = canvas.getContext('2d')!;
const stage = find('stage');
const frame = find('frame');
const zoom = find<HTMLInputElement>('zoom');
const dialog = find<HTMLDialogElement>('dialog');

const store = new PhotoStore();
const arranger = new Arranger();
let photos: BoardPhoto[] = [];
let examples = true;
let seed = 11;
let selected: number | null = null;
let swapping = false;
let scene: Scene | undefined;
let scale = 1;

const place = (photo: { id: string; aspect: number }): BoardPhoto => ({
  ...photo,
  weight: 1,
  // A little above the middle, where faces usually are.
  placement: { zoom: 1, x: 0.5, y: 0.4 },
});

function readBoard(): Board {
  const data = new FormData(form);
  return {
    photos: [...photos],
    phrases: data.getAll('phrase') as string[],
    title: String(data.get('title')),
    titleStyle: data.get('titleStyle') as TitleId,
    mood: data.get('mood') as MoodId,
    layout: data.get('layout') as LayoutId,
    size: data.get('size') as SizeId,
    seed,
  };
}

/** Reading photos and saving take a while, and each needs the photos to stay as they are. */
let work: Promise<void> = Promise.resolve();
const inTurn = (job: () => Promise<void>) => (work = work.then(job).catch(console.error));

// ─── Preview ─────────────────────────────────────────────────────────────────
let stale = false;
let painting: Promise<void> | null = null;

/** One paint at a time; changes made meanwhile become a single next one. */
function refresh(): void {
  stale = true;
  painting ??= (async () => {
    while (stale) {
      stale = false;
      // One failed paint must not stop the ones after it.
      await paintPreview().catch(console.error);
    }
    painting = null;
  })();
}

async function paintPreview(): Promise<void> {
  const board = readBoard();
  // The example's photos are still on their way.
  if (!board.photos.length) return;
  await loadFaces(board.title + board.phrases.join(''));
  const next = compose(ctx, board, arranger);
  const fit = Math.min(frame.clientWidth / next.size.width, frame.clientHeight / next.size.height);
  const ratio = Math.min(2, devicePixelRatio || 1);
  const [w, h] = [Math.round(next.size.width * fit), Math.round(next.size.height * fit)];
  const buffer = document.createElement('canvas');
  buffer.width = Math.round(w * ratio);
  buffer.height = Math.round(h * ratio);
  const bufferScale = buffer.width / next.size.width;
  const bc = buffer.getContext('2d')!;
  await paint(bc, next, bufferScale, (i, longSide) => store.get(board.photos[i]!.id, board.mood, longSide, false));
  if (next.size.clock) drawClock(bc, next);

  canvas.width = buffer.width;
  canvas.height = buffer.height;
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  scene = next;
  scale = fit;
  ctx.drawImage(buffer, 0, 0);
  outlineSelected(bufferScale);
}

function drawClock(bc: CanvasRenderingContext2D, { size }: Scene): void {
  bc.save();
  bc.fillStyle = 'rgb(255 255 255 / 0.88)';
  bc.shadowColor = 'rgb(0 0 0 / 0.35)';
  bc.shadowBlur = 8;
  bc.textAlign = 'center';
  bc.direction = 'ltr';
  bc.font = `600 ${size.width * 0.052}px 'Roboto Flex Variable', sans-serif`;
  const day = new Intl.DateTimeFormat(document.documentElement.lang, { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(2027, 0, 1));
  bc.fillText(day, size.width / 2, size.height * 0.1);
  bc.font = `650 ${size.width * 0.235}px 'Roboto Flex Variable', sans-serif`;
  bc.fillText('9:41', size.width / 2, size.height * 0.193);
  bc.restore();
}

function outlineSelected(bufferScale: number): void {
  const tile = selected === null ? undefined : scene?.tiles[selected];
  if (!tile) return;
  const { rect, rot } = tile;
  ctx.save();
  ctx.scale(bufferScale, bufferScale);
  ctx.translate(rect.x + rect.w / 2, rect.y + rect.h / 2);
  ctx.rotate(rot);
  for (const [color, width] of [['#fff', 7], ['#8a63b8', 4]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width / (bufferScale / (canvas.width / canvas.clientWidth || 1));
    ctx.strokeRect(-rect.w / 2, -rect.h / 2, rect.w, rect.h);
  }
  ctx.restore();
}

// ─── Photos ──────────────────────────────────────────────────────────────────
function openPanel(id: string): void {
  form.querySelectorAll<HTMLElement>('[data-panel]').forEach((panel) => panel.toggleAttribute('data-open', panel.dataset.panel === id));
  form.querySelectorAll<HTMLElement>('[data-tab]').forEach((tab) => tab.setAttribute('aria-pressed', String(tab.dataset.tab === id)));
}
form.addEventListener('click', (e) => {
  const tab = (e.target as HTMLElement).closest<HTMLElement>('[data-tab]');
  if (!tab) return;
  openPanel(tab.dataset.tab!);
  tab.scrollIntoView({ block: 'nearest', inline: 'center' });
});

const say = (text: string) => (find('status').textContent = text);

function showNote(): void {
  const board = readBoard();
  find('bigger').hidden = !layouts[board.layout].weights;
  find('note').textContent = examples
    ? copy.exampleNote
    : selected !== null
      ? swapping ? copy.selected.swapHint : copy.selected.hint
      : board.size === 'phone' ? copy.clockNote : copy.tapNote;
}

async function addFiles(files: File[]): Promise<void> {
  const images = files.filter((f) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name));
  if (!images.length) return;
  const room = MAX_PHOTOS - (examples ? 0 : photos.length);
  let unreadable = 0;
  const added: BoardPhoto[] = [];
  const reading = images.slice(0, room);
  for (const [i, file] of reading.entries()) {
    if (reading.length > 1) say(`${i + 1}/${reading.length}`);
    try {
      added.push(place(await store.addFile(file)));
    } catch {
      unreadable++;
    }
  }
  if (added.length) {
    if (examples) track('vision_board_started', { photos: added.length });
    const old = examples ? photos : [];
    photos = examples ? added : [...photos, ...added];
    examples = false;
    select(null);
    forget(old);
  }
  say([
    images.length > room ? copy.tooMany.replace('{max}', String(MAX_PHOTOS)) : '',
    unreadable ? copy.unreadable.replace('{count}', String(unreadable)) : '',
  ].filter(Boolean).join(' '));
}

/** Waits for the current paint, which may still be drawing them. */
async function forget(old: BoardPhoto[]): Promise<void> {
  refresh();
  await painting;
  for (const { id } of old) store.remove(id);
}

function select(index: number | null): void {
  selected = index;
  say('');
  swapping = false;
  stage.toggleAttribute('data-editing', index !== null);
  find('selected').hidden = index === null;
  find('actions').hidden = index !== null;
  if (index !== null) {
    zoom.value = String(photos[index]!.placement.zoom);
    find('bigger').setAttribute('aria-pressed', String(photos[index]!.weight > 1));
  }
  find('swap').setAttribute('aria-pressed', 'false');
  drawThumbs();
  showNote();
  refresh();
}

function pick(index: number | null): void {
  if (swapping && selected !== null && index !== null && index !== selected) {
    const [a, b] = [photos[selected]!, photos[index]!];
    // The frame's size belongs to the place, not to the photo that leaves it.
    photos[selected] = { ...b, weight: a.weight };
    photos[index] = { ...a, weight: b.weight };
    select(index);
  } else select(index === selected ? null : index);
}

function drawThumbs(): void {
  const strip = find('thumbs');
  strip.hidden = examples;
  find('examples').hidden = !examples;
  form.toggleAttribute('data-mine', !examples);
  strip.replaceChildren(
    ...(examples ? [] : photos).map((photo, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-label', `${copy.selected.label} ${i + 1}`);
      button.setAttribute('aria-pressed', String(i === selected));
      const source = store.thumbnail(photo.id);
      const thumb = document.createElement('canvas');
      const k = 160 / Math.min(source.width, source.height);
      thumb.width = source.width * k;
      thumb.height = source.height * k;
      thumb.getContext('2d')!.drawImage(source, 0, 0, thumb.width, thumb.height);
      button.append(thumb);
      button.addEventListener('click', () => {
        pick(i);
        strip.querySelectorAll('button')[i]?.focus();
      });
      return button;
    }),
  );
}

// ─── Touching the board ──────────────────────────────────────────────────────
let drag: { x: number; y: number; moved: boolean } | null = null;
const fingers = new Map<number, { x: number; y: number }>();
/** Two fingers on the picked photo: how far apart they started, and its zoom then. */
let pinch: { apart: number; zoom: number } | null = null;

function apart(): number {
  const [a, b] = [...fingers.values()];
  return Math.hypot(a!.x - b!.x, a!.y - b!.y);
}

canvas.addEventListener('pointerdown', (e) => {
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  canvas.setPointerCapture(e.pointerId);
  // A second finger ends the drag, or the photo would jump between the two.
  drag = fingers.size === 1 ? { x: e.clientX, y: e.clientY, moved: false } : null;
  pinch = fingers.size === 2 && selected !== null && !swapping ? { apart: apart(), zoom: photos[selected]!.placement.zoom } : null;
});

canvas.addEventListener('pointermove', (e) => {
  if (!fingers.has(e.pointerId)) return;
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && selected !== null) {
    const { placement } = photos[selected]!;
    placement.zoom = Math.min(Number(zoom.max), Math.max(1, (pinch.zoom * apart()) / Math.max(1, pinch.apart)));
    zoom.value = String(placement.zoom);
    refresh();
    return;
  }
  if (!drag) return;
  const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y];
  if (!drag.moved && Math.hypot(dx, dy) < 6) return;
  drag.moved = true;
  if (selected === null || swapping || !scene) return;
  const { rect } = scene.tiles[selected]!;
  const { placement, aspect } = photos[selected]!;
  const crop = cropOf(aspect, 1, rect, placement);
  const perPixel = crop.w / rect.w / scale;
  const shift = (at: number, by: number, slack: number) => (slack < 1e-6 ? at : Math.min(1, Math.max(0, at - (by * perPixel) / slack)));
  placement.x = shift(placement.x, dx, aspect - crop.w);
  placement.y = shift(placement.y, dy, 1 - crop.h);
  drag = { x: e.clientX, y: e.clientY, moved: true };
  refresh();
});

canvas.addEventListener('pointerup', (e) => {
  fingers.delete(e.pointerId);
  pinch = null;
  const tapped = drag && !drag.moved;
  drag = null;
  if (!tapped || !scene || examples) return;
  const box = canvas.getBoundingClientRect();
  pick(photoAt(scene, (e.clientX - box.left) / scale, (e.clientY - box.top) / scale));
});
canvas.addEventListener('pointercancel', (e) => {
  fingers.delete(e.pointerId);
  drag = pinch = null;
});

zoom.addEventListener('input', () => {
  photos[selected!]!.placement.zoom = Number(zoom.value);
  refresh();
});
find('bigger').addEventListener('click', () => {
  const photo = photos[selected!]!;
  photo.weight = photo.weight > 1 ? 1 : BIGGER;
  select(selected);
});
find('swap').addEventListener('click', () => {
  swapping = !swapping;
  find('swap').setAttribute('aria-pressed', String(swapping));
  showNote();
});
find('remove').addEventListener('click', () => {
  const [gone] = photos.splice(selected!, 1);
  if (!photos.length) {
    openPanel('mood');
    showExample(example);
  }
  select(null);
  forget([gone!]);
});
find('done').addEventListener('click', () => select(null));

// ─── Choices ─────────────────────────────────────────────────────────────────
form.addEventListener('submit', (e) => e.preventDefault());
form.addEventListener('input', (e) => {
  if (!(e.target as HTMLInputElement).name) return;
  say('');
  showNote();
  refresh();
});
find('shuffle').addEventListener('click', () => {
  seed = Math.floor(Math.random() * 1e6);
  refresh();
});

const own = find<HTMLInputElement>('own');
function addOwnWords(): void {
  const text = own.value.trim();
  if (!text) return;
  const list = find('phrases');
  const chip = list.firstElementChild!.cloneNode(true) as HTMLElement;
  const input = chip.querySelector('input')!;
  input.value = text;
  input.checked = true;
  chip.querySelector('span')!.textContent = text;
  // First, so a full board drops one of our lines rather than theirs.
  list.prepend(chip);
  list.scrollLeft = 0;
  own.value = '';
  refresh();
}
find('own-add').addEventListener('click', addOwnWords);
own.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.isComposing) return;
  e.preventDefault();
  addOwnWords();
});

const files = find<HTMLInputElement>('files');
files.addEventListener('change', () => {
  const chosen = [...files.files!];
  files.value = '';
  inTurn(() => addFiles(chosen));
});
addEventListener('dragover', (e) => {
  if (!e.dataTransfer?.types.includes('Files')) return;
  e.preventDefault();
  stage.dataset.dropping = '';
});
addEventListener('dragleave', (e) => {
  if (!e.relatedTarget) delete stage.dataset.dropping;
});
addEventListener('drop', (e) => {
  if (!e.dataTransfer?.files.length) return;
  e.preventDefault();
  delete stage.dataset.dropping;
  const dropped = [...e.dataTransfer.files];
  inTurn(() => addFiles(dropped));
});
new ResizeObserver(refresh).observe(frame);

// ─── Saving ──────────────────────────────────────────────────────────────────
let resultUrl = '';

async function render(board: Board): Promise<Blob> {
  await loadFaces(board.title + board.phrases.join(''));
  const full = document.createElement('canvas');
  const target = full.getContext('2d')!;
  const board_ = compose(target, board, arranger);
  full.width = board_.size.width;
  full.height = board_.size.height;
  await paint(target, board_, 1, (i, longSide) => store.get(board.photos[i]!.id, board.mood, longSide, true));
  const blob = await new Promise<Blob | null>((done) => full.toBlob(done, 'image/png'));
  // Safari frees a canvas late; an empty one gives its memory back now.
  full.width = full.height = 0;
  if (!blob) throw new Error('empty image');
  return blob;
}

find('save').addEventListener('click', () => {
  form.inert = true;
  find('save').textContent = copy.saving;
  inTurn(save);
});

async function save(): Promise<void> {
  const board = readBoard();
  say('');
  try {
    await arriving;
    await painting;
    const file = new File([await render(board)], `aiora-vision-board-${board.size}.png`, { type: 'image/png' });
    showResult(file, board);
    track('vision_board_saved', { size: board.size, mood: board.mood, layout: board.layout, title: board.titleStyle, photos: examples ? 0 : photos.length });
  } catch {
    say(copy.saveFailed);
  } finally {
    form.inert = false;
    find('save').textContent = copy.save;
  }
}

function showResult(file: File, board: Board): void {
  URL.revokeObjectURL(resultUrl);
  resultUrl = URL.createObjectURL(file);
  find<HTMLImageElement>('result').src = resultUrl;
  const download = find<HTMLAnchorElement>('download');
  download.href = resultUrl;
  download.download = file.name;
  // On a phone, a download lands in Files; the share sheet can save to Photos.
  const canShare = detectPlatform() !== 'other' && !!navigator.canShare?.({ files: [file] });
  const share = find<HTMLButtonElement>('share');
  share.hidden = !canShare;
  download.classList.toggle('btn--lilac', !canShare);
  download.classList.toggle('btn--quiet', canShare);
  share.onclick = () => navigator.share({ files: [file] }).catch(() => {}); // closing the sheet rejects
  find('wallpaper').hidden = board.size !== 'phone';
  dialog.showModal();
}
find('close').addEventListener('click', () => dialog.close());

let example: ExampleId = exampleIds[0]!;
let arriving: Promise<void> = Promise.resolve();

function showExample(id: ExampleId): void {
  example = id;
  examples = true;
  form.querySelectorAll<HTMLElement>('[data-example]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.example === id)));
  arriving = loadExample(id).catch(console.error);
}

/** Not in turn with the rest of the work: someone's own photos never wait for an example. */
async function loadExample(id: ExampleId): Promise<void> {
  const { photos: count, mood, title, seed: look } = exampleBoards[id];
  const loaded = await Promise.all(
    Array.from({ length: count }, async (_, i) => {
      const response = await fetch(`/boards/examples/${id}/${i + 1}.webp`);
      if (!response.ok) throw new Error(`${response.url}: ${response.status}`);
      return place(await store.addFile(await response.blob()));
    }),
  );
  if (!examples || example !== id) {
    for (const photo of loaded) store.remove(photo.id);
    return;
  }
  const old = photos;
  photos = loaded;
  seed = look;
  form.querySelector<HTMLInputElement>(`[name=mood][value=${mood}]`)!.checked = true;
  form.querySelector<HTMLInputElement>(`[name=titleStyle][value=${title}]`)!.checked = true;
  await forget(old);
}

find('examples').addEventListener('click', (e) => {
  const button = (e.target as HTMLElement).closest<HTMLElement>('[data-example]');
  if (button) showExample(button.dataset.example as ExampleId);
});

showExample(example);
showNote();
