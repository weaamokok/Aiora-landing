// Drawn stand-ins for photos, so the page opens on a full board. Drawn rather
// than stock: nothing to license, nothing to download.
import { between, seeded, type Rng } from './random.ts';
import { addGrain, type Ctx } from './paper.ts';

type Draw = (ctx: Ctx, w: number, h: number, rng: Rng) => void;

function down(ctx: Ctx, h: number, stops: string[], from = 0): CanvasGradient {
  const g = ctx.createLinearGradient(0, from, 0, h);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
}

function glow(ctx: Ctx, x: number, y: number, r: number, color: string, alpha = 1): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgb(${color} / ${alpha})`);
  g.addColorStop(1, `rgb(${color} / 0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function ridge(ctx: Ctx, w: number, h: number, rng: Rng, y: number, height: number, color: string | CanvasGradient): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, h);
  const [a, b, c] = [rng() * 6, rng() * 6, rng() * 6];
  for (let x = 0; x <= w; x += 4) {
    const t = x / w;
    const rise = Math.sin(t * 5 + a) * 0.5 + Math.sin(t * 13 + b) * 0.25 + Math.abs(Math.sin(t * 29 + c)) * 0.16;
    ctx.lineTo(x, y - rise * height);
  }
  ctx.lineTo(w, h);
  ctx.fill();
}

function clouds(ctx: Ctx, w: number, rng: Rng, y: number, spread: number, color: string, count: number): void {
  for (let i = 0; i < count; i++) {
    ctx.save();
    ctx.translate(rng() * w, y + between(rng, -spread, spread));
    ctx.scale(between(rng, 2, 4), 0.55);
    glow(ctx, 0, 0, between(rng, 0.05, 0.13) * w, color, 0.55);
    ctx.restore();
  }
}

function disc(ctx: Ctx, x: number, y: number, r: number, fill: string | CanvasGradient): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

const sea: Draw = (ctx, w, h, rng) => {
  ctx.fillStyle = down(ctx, h * 0.6, ['#41507e', '#c4798a', '#ffb77c']);
  ctx.fillRect(0, 0, w, h);
  clouds(ctx, w, rng, h * 0.3, h * 0.14, '255 200 180', 9);
  glow(ctx, w * 0.6, h * 0.55, w * 0.55, '255 220 150', 0.8);
  disc(ctx, w * 0.6, h * 0.54, w * 0.07, '#fff1c9');
  ctx.fillStyle = down(ctx, h, ['#c98077', '#4c4a6d', '#23283f'], h * 0.6);
  ctx.fillRect(0, h * 0.6, w, h * 0.4);
  for (let i = 0; i < 90; i++) {
    const y = h * 0.605 + h * 0.39 * rng() ** 1.4;
    const depth = (y - h * 0.6) / (h * 0.4);
    ctx.fillStyle = `rgb(255 226 170 / ${0.5 - depth * 0.35})`;
    ctx.fillRect(w * 0.6 + between(rng, -1, 1) * w * (0.05 + depth * 0.2), y, w * between(rng, 0.03, 0.12), 2 + depth * 3);
  }
};

const mountains: Draw = (ctx, w, h, rng) => {
  ctx.fillStyle = down(ctx, h, ['#87a9c4', '#e8d6c4', '#f3e3cf']);
  ctx.fillRect(0, 0, w, h);
  clouds(ctx, w, rng, h * 0.2, h * 0.1, '255 255 255', 8);
  ['#a5b3bd', '#7d929c', '#53707a', '#2f4d50', '#1b3233'].forEach((c, i) =>
    ridge(ctx, w, h, rng, h * (0.46 + i * 0.12), h * (0.2 - i * 0.022), c),
  );
};

const planeWindow: Draw = (ctx, w, h, rng) => {
  ctx.fillStyle = down(ctx, h, ['#cfc7bf', '#a79c94']);
  ctx.fillRect(0, 0, w, h);
  const pane = new Path2D();
  pane.roundRect(w * 0.17, h * 0.1, w * 0.66, h * 0.8, w * 0.3);
  ctx.save();
  ctx.shadowColor = 'rgb(0 0 0 / 0.5)';
  ctx.shadowBlur = 40;
  ctx.fillStyle = '#efe9e2';
  ctx.fill(pane);
  ctx.restore();
  const glass = new Path2D();
  glass.roundRect(w * 0.23, h * 0.145, w * 0.54, h * 0.71, w * 0.25);
  ctx.save();
  ctx.clip(glass);
  ctx.fillStyle = down(ctx, h * 0.75, ['#3a5591', '#e58d72', '#ffcf8e'], h * 0.15);
  ctx.fillRect(0, 0, w, h);
  glow(ctx, w * 0.55, h * 0.56, w * 0.4, '255 236 180', 0.95);
  clouds(ctx, w, rng, h * 0.72, h * 0.08, '255 214 200', 26);
  clouds(ctx, w, rng, h * 0.82, h * 0.05, '120 90 130', 16);
  ctx.fillStyle = '#39404f';
  ctx.beginPath();
  ctx.moveTo(w * 0.8, h * 0.8);
  ctx.lineTo(w * 0.36, h * 0.61);
  ctx.lineTo(w * 0.345, h * 0.57);
  ctx.lineTo(w * 0.42, h * 0.61);
  ctx.lineTo(w * 0.8, h * 0.69);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgb(60 50 46 / 0.4)';
  ctx.lineWidth = 5;
  ctx.stroke(glass);
};

const linen = (ctx: Ctx, w: number, h: number, rng: Rng, base: string) => {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 9; i++) {
    ctx.save();
    ctx.translate(rng() * w, rng() * h);
    ctx.rotate(between(rng, 0.4, 1.1));
    ctx.scale(5, 0.5);
    glow(ctx, 0, 0, w * 0.13, i % 2 ? '70 48 34' : '255 250 240', 0.34);
    ctx.restore();
  }
};

const coffee: Draw = (ctx, w, h, rng) => {
  linen(ctx, w, h, rng, '#d9c8b2');
  ctx.save();
  ctx.translate(w * 0.24, h * 0.24);
  ctx.rotate(-0.3);
  ctx.shadowColor = 'rgb(40 20 10 / 0.45)';
  ctx.shadowBlur = 36;
  ctx.shadowOffsetY = 16;
  ctx.fillStyle = '#f8f1e4';
  ctx.fillRect(-w * 0.36, -h * 0.24, w * 0.72, h * 0.44);
  ctx.shadowColor = 'transparent';
  glow(ctx, 0, 0, w * 0.12, '120 90 60', 0.35);
  ctx.fillStyle = 'rgb(60 45 35 / 0.55)';
  for (let side = 0; side < 2; side++)
    for (let i = 0; i < 9; i++)
      ctx.fillRect(-w * 0.32 + side * w * 0.36, -h * 0.19 + i * h * 0.04, w * between(rng, 0.18, 0.27), 4);
  ctx.restore();
  const [x, y, r] = [w * 0.62, h * 0.64, Math.min(w, h) * 0.29];
  ctx.save();
  ctx.shadowColor = 'rgb(40 20 10 / 0.5)';
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 20;
  disc(ctx, x, y, r * 1.3, '#efe6da');
  ctx.shadowBlur = 20;
  disc(ctx, x, y, r, '#fbf6ee');
  ctx.restore();
  disc(ctx, x, y, r * 0.88, '#4b2a18');
  disc(ctx, x, y, r * 0.8, '#a86f43');
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? '#a86f43' : '#f2dcc0';
    ctx.beginPath();
    const s = r * (0.62 - i * 0.12);
    ctx.moveTo(x, y + s * 0.85);
    ctx.bezierCurveTo(x - s * 1.5, y - s * 0.1, x - s * 0.6, y - s * 1.1, x, y - s * 0.4);
    ctx.bezierCurveTo(x + s * 0.6, y - s * 1.1, x + s * 1.5, y - s * 0.1, x, y + s * 0.85);
    ctx.fill();
  }
};

const night: Draw = (ctx, w, h, rng) => {
  ctx.fillStyle = down(ctx, h, ['#0b1230', '#26345f', '#6d6a92']);
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 130; i++) disc(ctx, rng() * w, rng() * h * 0.75, between(rng, 0.6, 2.4), `rgb(255 250 235 / ${between(rng, 0.3, 1)})`);
  glow(ctx, w * 0.66, h * 0.28, w * 0.34, '255 244 214', 0.6);
  disc(ctx, w * 0.66, h * 0.28, w * 0.1, '#fdf4dc');
  ridge(ctx, w, h, rng, h * 0.8, h * 0.12, '#1a2140');
  ridge(ctx, w, h, rng, h * 0.9, h * 0.1, '#0a0e20');
};

const windowLight: Draw = (ctx, w, h, rng) => {
  ctx.fillStyle = down(ctx, h, ['#b98d6a', '#94664a']);
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.transform(1, 0.22, -0.18, 1, w * 0.18, -h * 0.02);
  ctx.shadowColor = 'rgb(255 222 170 / 0.9)';
  ctx.shadowBlur = 22;
  ctx.fillStyle = 'rgb(255 222 166 / 0.85)';
  for (let c = 0; c < 2; c++) for (let r = 0; r < 3; r++) ctx.fillRect(w * (0.14 + c * 0.31), h * (0.12 + r * 0.23), w * 0.28, h * 0.2);
  ctx.restore();
  ctx.save();
  ctx.shadowColor = 'rgb(66 38 24 / 0.6)';
  ctx.shadowBlur = 14;
  ctx.fillStyle = 'rgb(78 46 30 / 0.55)';
  for (let i = 0; i < 13; i++) {
    ctx.save();
    ctx.translate(w * 0.22 + i * w * 0.03, h * 0.98 - i * h * 0.055);
    ctx.rotate((i % 2 ? -0.9 : 0.5) + between(rng, -0.15, 0.15));
    ctx.beginPath();
    ctx.ellipse(w * 0.09, 0, w * 0.11, h * 0.022, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
};

const city: Draw = (ctx, w, h, rng) => {
  ctx.fillStyle = down(ctx, h, ['#2f3d6b', '#b0637c', '#ffb27a']);
  ctx.fillRect(0, 0, w, h);
  glow(ctx, w * 0.35, h * 0.62, w * 0.5, '255 210 150', 0.7);
  for (let layer = 0; layer < 3; layer++) {
    let x = -10;
    while (x < w) {
      const bw = w * between(rng, 0.06, 0.13);
      const top = h * (0.42 + layer * 0.14 + between(rng, -0.12, 0.1));
      ctx.fillStyle = ['#8a5a78', '#4d3f63', '#1d2038'][layer]!;
      ctx.fillRect(x, top, bw, h);
      if (rng() < 0.25) ctx.fillRect(x + bw * 0.46, top - h * 0.07, 3, h * 0.07);
      if (layer)
        for (let wy = top + 10; wy < h; wy += 15)
          for (let wx = x + 6; wx < x + bw - 7; wx += 11)
            if (rng() < 0.32) {
              ctx.fillStyle = `rgb(255 216 140 / ${between(rng, 0.35, 0.95)})`;
              ctx.fillRect(wx, wy, 5, 8);
            }
      x += bw + between(rng, 0, 4);
    }
  }
};

const flowers: Draw = (ctx, w, h, rng) => {
  linen(ctx, w, h, rng, '#6f7f63');
  const tones = ['#f7d9da', '#eeb0b8', '#fbeee6', '#d9848f'];
  const heads = Array.from({ length: 13 }, () => [between(rng, 0.05, 0.95) * w, between(rng, 0.05, 0.95) * h, between(rng, 0.13, 0.23) * w]);
  heads.push([w * 0.5, h * 0.48, w * 0.27]);
  for (const [x, y, r] of heads as [number, number, number][]) {
    const tone = tones[Math.floor(rng() * tones.length)]!;
    for (let ring = 0; ring < 5; ring++) {
      const at = r * (1 - ring * 0.2);
      const petals = 9 - ring;
      const turn = rng() * 6;
      for (let p = 0; p < petals; p++) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(turn + (p / petals) * Math.PI * 2);
        ctx.shadowColor = 'rgb(90 30 40 / 0.4)';
        ctx.shadowBlur = r * 0.12;
        const g = ctx.createRadialGradient(at * 0.2, 0, 0, at * 0.6, 0, at * 0.6);
        g.addColorStop(0, '#c9707e');
        g.addColorStop(0.55, tone);
        g.addColorStop(1, '#fff6f2');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(at * 0.55, 0, at * 0.48, at * 0.36, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }
};

const road: Draw = (ctx, w, h, rng) => {
  ctx.fillStyle = down(ctx, h * 0.5, ['#7fa3c0', '#f6dcb8']);
  ctx.fillRect(0, 0, w, h);
  glow(ctx, w * 0.5, h * 0.44, w * 0.45, '255 240 200', 0.9);
  ridge(ctx, w, h, rng, h * 0.48, h * 0.09, '#8f8f98');
  ctx.fillStyle = down(ctx, h, ['#c7a068', '#8a6236'], h * 0.5);
  ctx.fillRect(0, h * 0.5, w, h * 0.5);
  for (let i = 0; i < 500; i++) {
    const t = rng() ** 0.6;
    ctx.fillStyle = `rgb(${rng() < 0.5 ? '90 62 30' : '236 204 140'} / 0.35)`;
    ctx.fillRect(rng() * w, h * 0.5 + t * h * 0.5, 2 + t * 3, 4 + t * 20);
  }
  const lane = (l: number, r: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 0.5);
    ctx.lineTo(w * r, h);
    ctx.lineTo(w * l, h);
    ctx.fill();
  };
  lane(0.12, 0.88, '#4a4748');
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 9; i++) ctx.rect(0, h * (0.5 + 0.5 * (i / 9) ** 1.6), w, h * 0.012 * (i + 1) * 0.6);
  ctx.clip();
  lane(0.48, 0.52, '#f0e2c4');
  ctx.restore();
};

const candle: Draw = (ctx, w, h, rng) => {
  ctx.fillStyle = down(ctx, h, ['#2a1710', '#4a2816', '#24130c']);
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 16; i++) glow(ctx, rng() * w, rng() * h * 0.6, between(rng, 0.03, 0.08) * w, '255 176 96', 0.5);
  glow(ctx, w * 0.5, h * 0.42, w * 0.62, '255 170 84', 0.75);
  ctx.fillStyle = 'rgb(20 9 5 / 0.8)';
  ctx.fillRect(0, h * 0.84, w, h * 0.16);
  const jar = new Path2D();
  jar.roundRect(w * 0.31, h * 0.48, w * 0.38, h * 0.39, 22);
  ctx.fillStyle = down(ctx, h * 0.87, ['#ffdc9f', '#e7a45f', '#8d4f28'], h * 0.48);
  ctx.fill(jar);
  ctx.fillStyle = '#f7ead7';
  ctx.fillRect(w * 0.38, h * 0.63, w * 0.24, h * 0.13);
  ctx.fillStyle = '#6b4630';
  ctx.fillRect(w * 0.42, h * 0.68, w * 0.16, 5);
  ctx.fillRect(w * 0.45, h * 0.71, w * 0.1, 4);
  ctx.save();
  ctx.shadowColor = '#ffb75a';
  ctx.shadowBlur = 40;
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.moveTo(w * 0.5, h * 0.33);
  ctx.quadraticCurveTo(w * 0.57, h * 0.44, w * 0.5, h * 0.48);
  ctx.quadraticCurveTo(w * 0.43, h * 0.44, w * 0.5, h * 0.33);
  ctx.fill();
  ctx.restore();
};

const books: Draw = (ctx, w, h, rng) => {
  ctx.fillStyle = down(ctx, h, ['#5b4032', '#33221a']);
  ctx.fillRect(0, 0, w, h);
  const covers = ['#8d3f32', '#d7b98c', '#3d5a52', '#ece0c9', '#2d3b52', '#b8763f', '#6b7a58', '#5a2d37'];
  for (let shelf = 0; shelf < 3; shelf++) {
    const floor = h * (0.31 + shelf * 0.335);
    let x = w * 0.02;
    while (x < w * 0.98) {
      const bw = w * between(rng, 0.045, 0.095);
      const bh = h * between(rng, 0.2, 0.27);
      const g = ctx.createLinearGradient(x, 0, x + bw, 0);
      const c = covers[Math.floor(rng() * covers.length)]!;
      g.addColorStop(0, c);
      g.addColorStop(0.3, c);
      g.addColorStop(1, '#1c120d');
      ctx.fillStyle = g;
      ctx.fillRect(x, floor - bh, bw, bh);
      ctx.fillStyle = 'rgb(250 226 170 / 0.6)';
      ctx.fillRect(x + bw * 0.2, floor - bh * 0.85, bw * 0.5, 3);
      ctx.fillRect(x + bw * 0.2, floor - bh * 0.2, bw * 0.5, 3);
      x += bw + 1;
    }
    ctx.fillStyle = '#7a553d';
    ctx.fillRect(0, floor, w, h * 0.03);
  }
  glow(ctx, w * 0.8, h * 0.1, w * 0.8, '255 196 120', 0.35);
};

const hills: Draw = (ctx, w, h, rng) => {
  ctx.fillStyle = down(ctx, h, ['#bcd3dc', '#f6e6cc']);
  ctx.fillRect(0, 0, w, h);
  glow(ctx, w * 0.25, h * 0.3, w * 0.5, '255 246 214', 0.9);
  ['#b9c39a', '#93a673', '#6d8551', '#47613a'].forEach((c, i) => ridge(ctx, w, h, rng, h * (0.52 + i * 0.13), h * 0.09, c));
};

const drawings: [Draw, number, number][] = [
  [planeWindow, 700, 940], [sea, 700, 900], [coffee, 800, 800], [mountains, 900, 640], [flowers, 700, 860],
  [windowLight, 640, 900], [city, 700, 940], [books, 760, 760], [night, 640, 860], [candle, 640, 840],
  [road, 720, 900], [hills, 900, 620],
];

export function drawExamples(): HTMLCanvasElement[] {
  return drawings.map(([draw, w, h], i) => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    draw(ctx, w, h, seeded(100 + i * 13));
    addGrain(ctx, { x: 0, y: 0, w, h }, 0.07);
    return canvas;
  });
}
