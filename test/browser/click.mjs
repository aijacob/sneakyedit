// Clicks through the real page. Needs Playwright: npm install --no-save playwright
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url)('playwright');
const page = new URL('../../docs/index.html', import.meta.url).href, S = (f) => fileURLToPath(new URL(`../../samples/${f}`, import.meta.url));
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
for (const viewport of [{ width: 1280, height: 860 }, { width: 360, height: 740 }]) {
  const c = await b.newContext({ viewport, acceptDownloads: true }), p = await c.newPage(), errors = [], calls = [];
  p.on('pageerror', (e) => errors.push(String(e))); p.on('console', (m) => m.type() === 'error' && errors.push(m.text())); p.on('request', (r) => /^http/.test(r.url()) && calls.push(r.url()));
  const fits = async (w) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${w} is wider than the screen`);
  await p.goto(page); await fits('start');
  // Own files
  await p.setInputFiles('#pick-a', S('website-sent.docx')); await p.setInputFiles('#pick-b', S('website-returned.docx'));
  await p.waitForSelector('.edits'); await fits('result');
  assert.equal(await p.textContent('.verdict'), '8 changes. 5 aren\u2019t marked.');
  assert.equal(await p.locator('.edit').count(), 8);
  await p.check('.only input'); assert.equal(await p.locator('.edit').count(), 5); await p.uncheck('.only input');
  assert.ok(await p.evaluate(() => [...document.querySelectorAll('.strips .white, .strips .pink')].every((e) => getComputedStyle(e).color === 'rgb(43, 47, 131)')), 'sheet text must be dark');
  await p.click('.acts .main'); await p.waitForSelector('.toast');
  await p.click('summary'); await p.waitForSelector('.whole'); await fits('whole contract');
  // A file that can't be read
  await p.click('text=Compare other files'); assert.ok(await p.isHidden('#result'));
  await p.setInputFiles('#pick-a', { name: 'old.doc', mimeType: 'application/msword', buffer: Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0]) });
  await p.waitForSelector('#error-a:not([hidden])'); assert.match(await p.textContent('#error-a'), /save it as \.docx/);
  // Samples
  await p.click('[data-sample=lease]'); await p.waitForFunction(() => /5 changes\./.test(document.querySelector('.verdict')?.textContent)); assert.ok(await p.isHidden('#error-a'));
  // Game
  await p.locator('.w', { hasText: /^Guest$/ }).first().click(); assert.match(await p.textContent('#score'), /same on both/);
  for (const w of await p.locator('.w[data-hit]').all()) await w.click();
  assert.match(await p.textContent('#score'), /You found 5 of 5 in \d+ seconds?, with 1 wrong tap\. sneakyedit found all 5 in/);
  await p.click('#give-up'); assert.equal(await p.textContent('#score'), '0 of 5 found.');
  // Offline copy works by itself
  const [d] = await Promise.all([p.waitForEvent('download'), p.click('#save-page')]), q = await c.newPage(), path = `${await d.path()}.html`;
  await d.saveAs(path); await q.goto(`file://${path}`); await q.click('[data-sample=website]'); await q.waitForSelector('.edits');
  assert.deepEqual(errors, []); assert.deepEqual(calls, []);
  await c.close(); console.log(`${viewport.width}px ok`);
}
await b.close();
