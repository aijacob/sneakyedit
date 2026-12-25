// Bundles everything into one HTML file that works offline: docs/index.html
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('..', import.meta.url), rd = (p, enc) => readFileSync(new URL(p, root), enc), b64 = (p) => rd(p).toString('base64');
const { outputFiles } = await build({ entryPoints: [fileURLToPath(new URL('src/browser.js', root))], bundle: true, minify: true, format: 'iife', globalName: 'Sneakyedit', target: 'es2022', write: false, charset: 'ascii' });
const safe = (s) => s.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const engine = safe(outputFiles[0].text.trim());
const pair = (a, b) => ({ a: { name: a, data: b64(`samples/${a}`) }, b: { name: b, data: b64(`samples/${b}`) } });
const samples = { website: pair('website-sent.docx', 'website-returned.docx'), lease: pair('lease-sent.docx', 'lease-returned.pdf') };
const app = safe(`const SAMPLES=${JSON.stringify(samples)};\n${rd('web/app.js', 'utf8')}`);
const font = (family, file, more) => `@font-face{font-family:"${family}";src:url(data:font/woff2;base64,${b64(`web/fonts/${file}`)}) format("woff2");${more};font-display:swap}`;
const css = rd('web/style.css', 'utf8').replace('/*FONTS*/', () => font('Archivo', 'archivo.woff2', 'font-weight:100 900;font-stretch:62% 125%') + font('Courier Prime', 'courier-prime.woff2', 'font-weight:400') + font('Courier Prime', 'courier-prime-bold.woff2', 'font-weight:700'));
const hash = (s) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;
// The browser itself blocks every connection: connect-src is 'none', and only these exact scripts may run.
const csp = `default-src 'none'; script-src ${hash(engine)} ${hash(app)}; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'`;
let html = rd('web/index.html', 'utf8');
const fill = (tag, value) => { html = html.replace(`<!--${tag}-->`, () => value); };
// Structured data for search engines, taken from the questions on the page so the two always match
const faq = [...html.matchAll(/<dt>([^<]+\?)<\/dt><dd>([^<]+)<\/dd>/g)].map(([, name, text]) => ({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text } }));
fill('FAQ', `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq })}</script>`);
fill('LOGO', rd('assets/logo-dark.svg', 'utf8').trim().replace(' role="img" aria-label="sneakyedit"', ' aria-hidden="true"'));
fill('ICON', `data:image/svg+xml,${encodeURIComponent(rd('assets/mark.svg', 'utf8').trim())}`);
fill('CSP', `<meta http-equiv="Content-Security-Policy" content="${csp}">`);
fill('STYLE', `<style>${css}</style>`);
fill('SCRIPTS', `<script>${engine}</script>\n<script>${app}</script>`);
writeFileSync(new URL('docs/index.html', root), html);
console.log(`docs/index.html ${(html.length / 1024).toFixed(0)} KB (engine ${(engine.length / 1024).toFixed(0)} KB)`);
