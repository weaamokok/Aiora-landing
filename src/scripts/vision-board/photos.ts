import { grade, moods, type MoodId } from './moods.ts';

const PREVIEW = 560;

interface Entry {
  open(): Promise<ImageBitmap | HTMLCanvasElement>;
  preview: HTMLCanvasElement;
  graded?: { mood: MoodId; canvas: HTMLCanvasElement };
}

function scaled(image: ImageBitmap | HTMLCanvasElement, longSide: number): HTMLCanvasElement {
  const k = Math.min(1, longSide / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * k));
  canvas.height = Math.max(1, Math.round(image.height * k));
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function recolour(canvas: HTMLCanvasElement, mood: MoodId): HTMLCanvasElement {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  grade(image.data, moods[mood]);
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/**
 * The person's photos, which never leave the browser. Only a small copy of each
 * stays in memory: forty phone photos at full size would crash a phone's tab,
 * so saving opens the originals one at a time.
 */
export class PhotoStore {
  #entries = new Map<string, Entry>();
  #next = 0;

  #keep(preview: HTMLCanvasElement, open: Entry['open']): { id: string; aspect: number } {
    const id = `p${this.#next++}`;
    this.#entries.set(id, { open, preview });
    return { id, aspect: preview.width / preview.height };
  }

  /** Throws when the browser can't read the file, such as HEIC outside Safari. */
  async addFile(file: File): Promise<{ id: string; aspect: number }> {
    const open = () => createImageBitmap(file, { imageOrientation: 'from-image' });
    const bitmap = await open();
    const preview = scaled(bitmap, PREVIEW);
    bitmap.close();
    return this.#keep(preview, open);
  }

  addDrawing(canvas: HTMLCanvasElement): { id: string; aspect: number } {
    return this.#keep(scaled(canvas, PREVIEW), async () => canvas);
  }

  remove(id: string): void {
    this.#entries.delete(id);
  }

  thumbnail(id: string): HTMLCanvasElement {
    return this.#entries.get(id)!.preview;
  }

  async get(id: string, mood: MoodId, longSide: number, full: boolean): Promise<HTMLCanvasElement> {
    const entry = this.#entries.get(id)!;
    if (full && longSide > PREVIEW) {
      // The file may have been moved or deleted since; the small copy still saves the board.
      const original = await entry.open().catch(() => null);
      if (original) {
        const canvas = recolour(scaled(original, longSide), mood);
        if ('close' in original) original.close();
        return canvas;
      }
    }
    if (entry.graded?.mood !== mood) entry.graded = { mood, canvas: recolour(scaled(entry.preview, PREVIEW), mood) };
    return entry.graded.canvas;
  }
}
