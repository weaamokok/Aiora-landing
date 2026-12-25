export interface BoardSize {
  width: number;
  height: number;
  /** Shares of the height where a lock screen draws its clock and buttons. */
  clock?: { top: number; bottom: number };
}

export const sizes = {
  phone: { width: 1290, height: 2796, clock: { top: 0.3, bottom: 0.1 } },
  laptop: { width: 2880, height: 1800 },
  story: { width: 1080, height: 1920 },
  post: { width: 1080, height: 1350 },
  square: { width: 1080, height: 1080 },
  a4: { width: 2480, height: 3508 },
  letter: { width: 2550, height: 3300 },
} satisfies Record<string, BoardSize>;

export type SizeId = keyof typeof sizes;
