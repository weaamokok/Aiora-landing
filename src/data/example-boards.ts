import type { MoodId } from '../scripts/vision-board/moods';
import type { TitleId } from '../scripts/vision-board/titles';

interface ExampleBoard {
  mood: MoodId;
  title: TitleId;
  seed: number;
  photos: number;
}

/**
 * The example boards: fanned out on the homepage, and what the maker opens on,
 * first one first. A new one is a line here, its photos in
 * public/boards/examples/<id>/1.webp and up (where they came from goes in
 * example-photos.md), its name in the site copy, then
 * `node scripts/make-example-boards.mjs` to draw its pictures.
 */
export const exampleBoards = {
  health: { mood: 'green', title: 'block', seed: 14, photos: 11 },
  workout: { mood: 'dark', title: 'serif', seed: 14, photos: 9 },
  money: { mood: 'warm', title: 'torn', seed: 14, photos: 11 },
  travel: { mood: 'original', title: 'torn', seed: 14, photos: 11 },
  selfcare: { mood: 'pink', title: 'balloon', seed: 13, photos: 11 },
} satisfies Record<string, ExampleBoard>;

export type ExampleId = keyof typeof exampleBoards;
export const exampleIds = Object.keys(exampleBoards) as ExampleId[];
