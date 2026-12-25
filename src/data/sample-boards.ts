/**
 * The boards the homepage shows, front one first. A new one is a line here,
 * then `node scripts/make-sample-boards.mjs` to draw its pictures.
 */
export const sampleBoards = [
  { mood: 'warm', title: 'torn', seed: 0.62 },
  { mood: 'pink', title: 'balloon', seed: 0.31 },
  { mood: 'dark', title: 'serif', seed: 0.18 },
  { mood: 'green', title: 'block', seed: 0.77 },
] as const;
