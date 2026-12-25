type Rgb = [number, number, number];

export interface Mood {
  shadow: Rgb;
  light: Rgb;
  /** How far colours move onto the shadow–light line. 0 leaves the photo alone. */
  tint: number;
  saturation: number;
  /** Average brightness every photo is pulled towards; null keeps its own. */
  brightness: number | null;
  papers: string[];
  ink: string;
  accent: string;
  balloon: { dark: string; mid: string; light: string };
}

export const moods = {
  warm: {
    shadow: [46, 22, 9], light: [255, 222, 178], tint: 0.46, saturation: 0.72, brightness: 106,
    papers: ['#f3e8d8', '#e4d2ba', '#8a5f43'], ink: '#33211a', accent: '#6e3f28',
    balloon: { dark: '#6b3d22', mid: '#bd8354', light: '#f4d3ac' },
  },
  dark: {
    shadow: [9, 9, 12], light: [216, 211, 205], tint: 0.5, saturation: 0.32, brightness: 66,
    papers: ['#e2ded8', '#26262a', '#b9b4ad'], ink: '#17171a', accent: '#1c1c20',
    balloon: { dark: '#3a3b42', mid: '#a3a6b0', light: '#f7f8fb' },
  },
  pink: {
    shadow: [74, 24, 44], light: [255, 232, 236], tint: 0.42, saturation: 0.72, brightness: 142,
    papers: ['#fff3f4', '#f5c6d2', '#a3264f'], ink: '#6d1735', accent: '#c63a69',
    balloon: { dark: '#a81e54', mid: '#f06a9b', light: '#ffd3e1' },
  },
  green: {
    shadow: [22, 33, 23], light: [243, 241, 220], tint: 0.42, saturation: 0.6, brightness: 118,
    papers: ['#f4f1e2', '#cdd3b4', '#4d5f43'], ink: '#26331f', accent: '#53683f',
    balloon: { dark: '#3c5230', mid: '#8faa73', light: '#e3efcc' },
  },
  original: {
    shadow: [0, 0, 0], light: [255, 255, 255], tint: 0, saturation: 1, brightness: null,
    papers: ['#fbf8f2', '#e2d8ee', '#4c7b8b'], ink: '#1c2b2f', accent: '#8a63b8',
    balloon: { dark: '#6a469a', mid: '#b399d4', light: '#efe4fb' },
  },
} satisfies Record<string, Mood>;

export type MoodId = keyof typeof moods;

/**
 * Recolours pixels in place. Photos from one camera roll differ most in
 * brightness and hue, so each is pulled to the mood's brightness first and then
 * onto its two colours. Done by hand because Safari has no canvas `filter`.
 */
export function grade(px: Uint8ClampedArray, mood: Mood): void {
  if (mood.tint === 0 && mood.saturation === 1 && mood.brightness === null) return;
  let total = 0;
  for (let i = 0; i < px.length; i += 4) total += px[i]! * 0.299 + px[i + 1]! * 0.587 + px[i + 2]! * 0.114;
  const mean = total / (px.length / 4) || 1;
  // A power curve rather than a multiplier: highlights and blacks keep detail.
  const wanted = mood.brightness === null ? 1 : Math.log(mood.brightness / 255) / Math.log(Math.min(250, Math.max(6, mean)) / 255);
  const gamma = Math.min(2.4, Math.max(0.55, 1 + (wanted - 1) * 0.75));
  const curve = Float32Array.from({ length: 256 }, (_, v) => 255 * (v / 255) ** gamma);
  const { shadow, light, tint, saturation } = mood;
  for (let i = 0; i < px.length; i += 4) {
    const r = curve[px[i]!]!;
    const g = curve[px[i + 1]!]!;
    const b = curve[px[i + 2]!]!;
    const l = r * 0.299 + g * 0.587 + b * 0.114;
    const at = l / 255;
    px[i] = (l + (r - l) * saturation) * (1 - tint) + (shadow[0] + (light[0] - shadow[0]) * at) * tint;
    px[i + 1] = (l + (g - l) * saturation) * (1 - tint) + (shadow[1] + (light[1] - shadow[1]) * at) * tint;
    px[i + 2] = (l + (b - l) * saturation) * (1 - tint) + (shadow[2] + (light[2] - shadow[2]) * at) * tint;
  }
}
