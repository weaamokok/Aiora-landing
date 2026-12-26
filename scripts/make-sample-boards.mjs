// Draws the homepage's sample boards (public/boards/<mood>.webp, and a -mini
// for the link in the hero) with the maker itself. Run it again when the boards
// or the year change, with the dev server up:
//
//   npm run dev
//   CHROME=/path/to/chrome SITE=http://localhost:4321 node scripts/make-sample-boards.mjs
//
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { sampleBoards } from '../src/data/sample-boards.ts';

const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const site = process.env.SITE ?? 'http://localhost:4321';
const browser = await puppeteer.launch({ executablePath: chrome, headless: true });

await Promise.all(
  sampleBoards.map(async ({ mood, title, seed }) => {
    // Its own context: pages in one share a window, and hidden ones don't draw.
    const page = await (await browser.createBrowserContext()).newPage();
    await page.setViewport({ width: 1300, height: 1500, deviceScaleFactor: 2 });
    await page.goto(`${site}/vision-board/`, { waitUntil: 'networkidle0' });
    await page.evaluate(
      (picks, value) => {
        Math.random = () => value;
        // No words: the same pictures serve every language.
        document.querySelectorAll('[name=phrase]:checked').forEach((c) => c.click());
        for (const [name, v] of picks) document.querySelector(`[name=${name}][value=${v}]`).click();
        document.querySelector('[data-shuffle]').click();
      },
      [['size', 'story'], ['mood', mood], ['titleStyle', title]],
      seed,
    );
    await new Promise((r) => setTimeout(r, 1500));
    const url = await page.evaluate(() => document.querySelector('[data-canvas]').toDataURL('image/png'));
    const board = sharp(Buffer.from(url.split(',')[1], 'base64'));
    await board.clone().resize(600).webp({ quality: 82 }).toFile(`public/boards/${mood}.webp`);
    await board.clone().resize(66).webp({ quality: 80 }).toFile(`public/boards/${mood}-mini.webp`);
  }),
);
await browser.close();
