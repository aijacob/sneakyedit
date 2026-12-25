// Renders the README images from the real page. Needs Playwright and ffmpeg, so it is not part of the build.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url)('playwright');
const root = fileURLToPath(new URL('..', import.meta.url)), page = new URL('../docs/index.html', import.meta.url).href, tmp = mkdtempSync(join(tmpdir(), 'sneaky-'));
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const font = (n, f, w) => `@font-face{font-family:${n};src:url(data:font/woff2;base64,${readFileSync(join(root, 'web/fonts', f)).toString('base64')});${w}}`;
const css = font('A', 'archivo.woff2', 'font-weight:100 900;font-stretch:62% 125%') + font('C', 'courier-prime.woff2', 'font-weight:400') + font('C', 'courier-prime-bold.woff2', 'font-weight:700');

// Social preview, 1280x640
const s = await b.newPage({ viewport: { width: 1280, height: 640 }, deviceScaleFactor: 2 });
await s.setContent(`<style>${css}*{box-sizing:border-box;margin:0}body{background:#2b2f83;color:#fff;overflow:hidden}svg{display:block}
.s{position:absolute;color:#2b2f83;height:270px;padding:30px 40px 0 64px}.s h2{font:700 26px/1 A}.s p{font:400 42px/1.3 C;margin-top:20px}b{padding:0 .12em}</style>
<div style="position:absolute;left:64px;top:44px;width:300px">${readFileSync(join(root, 'assets/logo-dark.svg'), 'utf8')}</div>
<h1 style="position:absolute;left:64px;top:132px;font:800 86px/1 A;font-stretch:112%;letter-spacing:-.03em">They said nothing<br>else changed.</h1>
<p style="position:absolute;left:64px;top:322px;font:500 29px/1.2 A">Compare two contracts. Find the edits nobody marked.</p>
<div class="s" style="left:624px;top:410px;width:656px;background:#f7b6c6"><h2>What came back</h2><span style="position:absolute;right:40px;top:22px;background:#b3002d;color:#fff;font:700 25px/1 A;padding:9px 14px">Not marked</span><p>The Client shall pay within <b style="background:#ffe45c">60</b> days.</p></div>
<div class="s" style="left:0;top:390px;width:640px;background:#fff"><h2>What you sent</h2><p>The Client shall pay within <b style="background:#dfe1fa">30</b> days.</p></div>`);
await s.evaluate(() => document.fonts.ready); await s.waitForTimeout(200);
await s.screenshot({ path: join(root, 'docs/social.png') }); await s.close();

// Demo: still frames with their real timing
const c = await b.newContext({ viewport: { width: 1200, height: 760 }, deviceScaleFactor: 0.8 }), p = await c.newPage(), frames = [];
let on = true;
const film = async () => { while (on) { const f = join(tmp, `${String(frames.length).padStart(4, '0')}.png`), at = performance.now(); try { writeFileSync(f, await p.screenshot()); frames.push({ f, at }); } catch (e) { if (on) throw e; } await new Promise((r) => setTimeout(r, 15)); } };
const glide = (by, ms) => p.evaluate(([by, ms]) => new Promise((ok) => { const from = scrollY, t0 = performance.now(); (function f(t) { const k = Math.min(1, Math.max(0, (t - t0) / ms)), e = k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2; scrollTo({ top: from + by * e, behavior: 'instant' }); if (k < 1) requestAnimationFrame(f); else ok(); })(t0); }), [by, ms]);
await p.goto(page); await p.evaluate(() => document.fonts.ready); await p.addStyleTag({ content: 'html{scroll-behavior:auto!important}' });
await p.click('[data-sample=website]'); await p.waitForSelector('.edits'); await p.waitForTimeout(300);
const filming = film();
await p.waitForTimeout(2200); await glide(330, 900); await p.waitForTimeout(2200); await glide(420, 900); await p.waitForTimeout(2200); await glide(-750, 700);
await p.click('.acts .main'); await p.waitForTimeout(1500);
on = false; await filming;
const list = frames.map((x, i) => `file '${x.f}'\nduration ${(((frames[i + 1]?.at ?? x.at + 80) - x.at) / 1000).toFixed(3)}`);
writeFileSync(join(tmp, 'list.txt'), `${list.join('\n')}\nfile '${frames.at(-1).f}'\n`);
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(tmp, 'list.txt'), '-vf', 'fps=12,split[a][b];[a]palettegen=max_colors=64:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle', join(root, 'assets/demo.gif')]);
// The game, half played
const g = await b.newPage({ viewport: { width: 1100, height: 900 }, deviceScaleFactor: 2 });
await g.goto(page); await g.evaluate(() => document.fonts.ready);
for (const i of [0, 1, 3]) await g.locator('.w[data-hit]').nth(i).click();
await g.mouse.move(0, 0); await g.addStyleTag({ content: '#game{padding:36px;border:0}' });
await g.locator('#game').screenshot({ path: join(root, 'assets/game.png') });
await b.close();
