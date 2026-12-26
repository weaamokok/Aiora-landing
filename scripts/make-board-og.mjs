// Renders the vision board page's share cards (public/og/vision-board-<locale>.png)
// from the page's own example board. Run locally with the dev server up:
//
//   npm run dev
//   CHROME=/path/to/chrome SITE=http://localhost:4321 node scripts/make-board-og.mjs
//
import puppeteer from 'puppeteer-core';

const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const site = process.env.SITE ?? 'http://localhost:4321';
const browser = await puppeteer.launch({ executablePath: chrome, headless: true });

async function card(locale) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 1100 });
  await page.goto(`${site}${locale === 'en' ? '' : `/${locale}`}/vision-board/`, { waitUntil: 'networkidle0' });
  const boards = [];
  for (const [mood, title] of [['pink', 'balloon'], ['warm', 'torn'], ['dark', 'serif']]) {
    // The story size: the same tall shape as a phone, without the clock.
    await page.evaluate((picks) => picks.forEach(([n, v]) => document.querySelector(`[name=${n}][value=${v}]`).click()), [['size', 'story'], ['mood', mood], ['titleStyle', title]]);
    await new Promise((r) => setTimeout(r, 800));
    boards.push(await page.evaluate(() => document.querySelector('[data-canvas]').toDataURL('image/png')));
  }
  await page.setViewport({ width: 1200, height: 630 });
  await page.evaluate(async (images) => {
    const heading = document.querySelector('.vb h1').textContent;
    document.body.innerHTML = `<div style="position:fixed;inset:0;background:var(--ground);display:grid;grid-template-columns:1fr 640px;align-items:center;padding-inline-start:64px">
      <div><h1 class="display" style="font-size:62px;overflow-wrap:normal"></h1><p style="margin-top:20px;font-size:28px"><bdi>aioraspace.com</bdi></p></div>
      <div style="position:relative;height:630px" dir="ltr">${images.map((src, i) => `<img src="${src}" style="position:absolute;height:${i === 1 ? 560 : 470}px;top:${i === 1 ? 35 : 80}px;left:${[20, 160, 350][i]}px;z-index:${i === 1 ? 2 : 1};rotate:${[-6, 0, 6][i]}deg;border-radius:22px;box-shadow:0 12px 40px rgb(0 0 0 / .3)">`).join('')}</div></div>`;
    document.querySelector('h1').textContent = heading;
    document.querySelector('astro-dev-toolbar')?.remove();
    await Promise.all([...document.images].map((i) => i.decode()));
  }, boards);
  await page.screenshot({ path: `public/og/vision-board-${locale}.png` });
  await page.close();
}

const locales = ['en', 'ar', 'fr', 'es', 'ru', 'tr', 'sw', 'it', 'ko'];
for (let i = 0; i < locales.length; i += 3) await Promise.all(locales.slice(i, i + 3).map(card));
await browser.close();
