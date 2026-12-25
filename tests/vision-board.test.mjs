// The promise of a packed board is that no background ever shows, whatever the
// number of photos, their shapes or the size of the board.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { Arranger, layouts, overlaps } = await import('../src/scripts/vision-board/layouts.ts');
const { sizes } = await import('../src/scripts/vision-board/sizes.ts');
const { seeded } = await import('../src/scripts/vision-board/random.ts');
const { grade, moods } = await import('../src/scripts/vision-board/moods.ts');

const shapes = [0.56, 0.75, 1, 1.33, 1.78, 3];

function arrange(layout, photos, { width, height }, phrases = 7, avoid = []) {
  const items = Array.from({ length: photos }, (_, i) => ({ aspect: shapes[i % shapes.length], weight: i === 0 ? 2 : 1, paper: false }));
  for (let i = 0; i < layout.papers(photos, phrases, width, height); i++) items.push({ aspect: 1.15, weight: 0.5, paper: true });
  return { items, slots: layout.arrange({ items, width, height, avoid, rng: seeded(photos) }) };
}

const covers = ({ rect, rot }, x, y) => {
  const [dx, dy] = [x - rect.x - rect.w / 2, y - rect.y - rect.h / 2];
  const lx = dx * Math.cos(-rot) - dy * Math.sin(-rot);
  const ly = dx * Math.sin(-rot) + dy * Math.cos(-rot);
  return Math.abs(lx) <= rect.w / 2 && Math.abs(ly) <= rect.h / 2;
};

test('a packed board has no gaps, from 1 photo to 40, at every size', () => {
  for (const [id, size] of Object.entries(sizes))
    for (let photos = 1; photos <= 40; photos += 3) {
      const { slots, items } = arrange(layouts.packed, photos, size);
      assert.equal(slots.filter(Boolean).length, items.length);
      for (let i = 0; i <= 40; i++)
        for (let j = 0; j <= 40; j++) {
          const [x, y] = [(size.width * i) / 40, (size.height * j) / 40];
          assert.ok(slots.some((s) => covers(s, x, y)), `${id}, ${photos} photos: gap at ${x},${y}`);
        }
    }
});

test('a grid gives every photo a cell inside the board, none overlapping', () => {
  for (const size of Object.values(sizes))
    for (let photos = 1; photos <= 40; photos++) {
      const { slots, items } = arrange(layouts.grid, photos, size);
      assert.equal(slots.filter(Boolean).length, items.length);
      slots.forEach(({ rect: a }, i) => {
        assert.ok(a.w > 0 && a.h > 0 && a.x >= 0 && a.y >= 0 && a.x + a.w <= size.width + 0.01 && a.y + a.h <= size.height + 0.01);
        slots.slice(i + 1).forEach(({ rect: b }) => {
          assert.ok(a.x + a.w <= b.x + 0.01 || b.x + b.w <= a.x + 0.01 || a.y + a.h <= b.y + 0.01 || b.y + b.h <= a.y + 0.01);
        });
      });
    }
});

test('chosen words always get a paper in a grid, clear of the title when there is room', () => {
  for (const [id, size] of Object.entries(sizes))
    for (let photos = 1; photos <= 40; photos++) {
      const title = { x: size.width * 0.2, y: size.height * 0.42, w: size.width * 0.6, h: size.height * 0.14 };
      const { items, slots } = arrange(layouts.grid, photos, size, 1, [title]);
      const papers = slots.filter((_, i) => items[i].paper);
      assert.ok(papers.length >= 1 && papers.length <= 9, `${id}, ${photos} photos: ${papers.length} papers`);
      if (slots.filter((s) => !overlaps(s.rect, title)).length >= papers.length)
        assert.ok(papers.every((s) => !overlaps(s.rect, title)), `${id}, ${photos} photos`);
    }
});

test('swapping two photos keeps the arrangement, other photos get their own', () => {
  const arranger = new Arranger();
  const put = (ids, aspect) => arranger.arrange('packed', ids, 11, {
    items: ids.map(() => ({ aspect, weight: 1, paper: false })), width: 1000, height: 2000, avoid: [], rng: seeded(11),
  });
  const first = put(['a', 'b', 'c', 'd'], 1.4);
  assert.equal(put(['c', 'b', 'a', 'd'], 0.6), first);
  assert.notDeepEqual(put(['e', 'f', 'g', 'h'], 0.6), first);
});

test('a mood brings a dark and a bright photo closer together', () => {
  const flat = (v) => Uint8ClampedArray.from([v, v, v, 255, v, v, v, 255]);
  for (const [id, mood] of Object.entries(moods)) {
    const [dark, bright] = [flat(50), flat(210)];
    grade(dark, mood);
    grade(bright, mood);
    if (id === 'original') assert.deepEqual([dark[0], bright[0]], [50, 210]);
    else assert.ok(Math.abs(bright[0] - dark[0]) < 100, `${id}: ${dark[0]} and ${bright[0]}`);
  }
});

test('every language has all of the page, with its own cut-outs', async () => {
  const load = async (l) => (await import(`../src/i18n/site/${l}.ts`));
  const en = (await load('en')).en.visionBoard;
  const shape = (v) => (Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v);
  for (const l of ['ar', 'fr', 'es', 'ru', 'tr', 'sw', 'it', 'ko']) {
    const copy = (await load(l)).default.visionBoard;
    // The year is the same everywhere, so it may fall back to English.
    assert.deepEqual(shape({ titleDefault: en.titleDefault, ...copy }), shape(en), l);
    assert.ok(copy.tooMany.includes('{max}') && copy.unreadable.includes('{count}'), l);
  }
});
