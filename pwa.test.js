import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { solveEquation } from './math-engine.js';

const root = dirname(fileURLToPath(import.meta.url));
const read = name => readFileSync(resolve(root, name), 'utf8');

test('PWA manifest is valid JSON and references existing app icons', () => {
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.name, 'izimat — математика 7–11');
  assert.equal(manifest.short_name, 'izimat');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.theme_color, '#101114');
  assert.equal(manifest.orientation, 'any');
  assert.ok(manifest.icons.some(icon => icon.purpose === 'maskable'));
  assert.ok(manifest.icons.some(icon => icon.sizes === '192x192'));
  assert.ok(manifest.icons.some(icon => icon.sizes === '512x512'));
  for (const icon of manifest.icons) {
    assert.ok(existsSync(resolve(root, icon.src.replace(/^\.\//, ''))), `${icon.src} exists`);
  }
});

test('PWA entry points use relative URLs and preserve the GitHub Pages base path', () => {
  const html = read('index.html');
  const config = read('vite.config.js');
  assert.match(html, /href="\.\/manifest\.webmanifest"/);
  assert.match(html, /src="\.\/app\.js"/);
  assert.ok(config.includes("base: '/izimat/'"));
  assert.ok(config.includes("filename: 'sw.js'"));
  assert.ok(read('app.js').startsWith("import './pwa-register.js';"));
});

test('Workbox precaches the production shell and all eligible lazy JS/CSS assets', () => {
  const sw = read('src/sw.js');
  const config = read('vite.config.js');
  assert.ok(sw.includes('precacheAndRoute(self.__WB_MANIFEST)'));
  assert.ok(sw.includes('cleanupOutdatedCaches()'));
  assert.ok(config.includes("globPatterns: ['**/*.{html,js,css,svg,png,webmanifest,woff2,ttf}']"));
  assert.ok(config.includes('maximumFileSizeToCacheInBytes: 8 * 1024 * 1024'));
  assert.ok(config.includes("strategies: 'injectManifest'"));
});

test('service worker cache namespace is versioned and update activation is explicit', () => {
  const sw = read('src/sw.js');
  const register = read('pwa-register.js');
  assert.match(sw, /setCacheNameDetails\(\{[\s\S]*prefix:\s*'izimat'[\s\S]*precache:\s*'precache'[\s\S]*suffix:\s*'3\.0\.0'/);
  assert.ok(sw.includes("event.data.type === 'SKIP_WAITING'"));
  assert.ok(register.includes("registerType") === false); // registration policy is configured in Vite.
  assert.ok(register.includes('onNeedRefresh'));
  assert.ok(register.includes('updateSW(true)'));
  assert.ok(read('vite.config.js').includes("registerType: 'prompt'"));
});

test('navigation tabs map to existing views, including calculus and geometry', () => {
  const html = read('index.html');
  const app = read('app.js');
  const tabs = [...html.matchAll(/data-view="([a-z-]+)"/g)].map(m => m[1]);
  const views = [...html.matchAll(/id="view-([a-z-]+)"/g)].map(m => m[1]);
  assert.deepEqual([...tabs].sort(), [...views].sort());
  assert.ok(tabs.includes('calculus'));
  assert.ok(tabs.includes('geometry'));
  assert.match(app, /knownViews\.includes\(initialView\)/);
});

test('application bootstrap binds systems examples and leaves later modules active', () => {
  const app = read('app.js');
  const html = read('index.html');
  const css = read('styles.css');
  assert.match(app, /\$\$\('\[data-system-a\]'\)\.forEach/);
  assert.doesNotMatch(app, /(^|[^$])\$\('\[data-system-a\]'\)\.forEach/);
  assert.match(app, /function calculateDerivativeCurrent\(\)/);
  assert.match(app, /function plotFunction\(\)/);
  assert.match(app, /\$\('#about-btn'\)\.addEventListener/);
  assert.match(html, /<textarea id="expression"[^>]*wrap="off"/);
  assert.ok((html.match(/class="solver-keypad"/g) || []).length >= 5);
  assert.match(app, /function renderSolverKeypads\(\)/);
  assert.match(app, /solver-fn-toggle/);
  assert.ok(css.includes('overflow-x:auto;'));
});

test('calculus example buttons set their stated integration limits', () => {
  const html = read('index.html');
  const x2 = html.match(/data-integral-example="x\^2"[^>]*>/)?.[0] ?? '';
  const sin = html.match(/data-integral-example="sin\(x\)"[^>]*>/)?.[0] ?? '';
  assert.match(x2, /data-integral-from="0"/);
  assert.match(x2, /data-integral-to="3"/);
  assert.match(sin, /data-integral-from="0"/);
  assert.match(sin, /data-integral-to="3\.141592653589793"/);
  assert.match(read('app.js'), /button\.dataset\.integralFrom/);
  assert.match(read('app.js'), /button\.dataset\.integralTo/);
});

test('version metadata is consistent at 3.0.0', () => {
  const pkg = JSON.parse(read('package.json'));
  const html = read('index.html');
  assert.equal(pkg.version, '3.0.0');
  assert.match(html, /IZIMAT\s*<b>v3\.0\.0<\/b>/);
  assert.match(html, /ВЕРСИЯ 3.0.0/);
});

test('mobile and tablet responsive breakpoints exist', () => {
  const css = read('styles.css');
  assert.match(css, /@media\s*\(max-width:\s*650px\)/);
  assert.match(css, /@media\s*\(max-width:\s*850px\)/);
  assert.match(css, /@media\s*\(min-width:\s*651px\)/);
});

test('all multi-example bindings use querySelectorAll and cannot abort app bootstrap', () => {
  const app = read('app.js');
  assert.ok(app.includes("$$('[data-derivative-example]').forEach"));
  assert.ok(app.includes("$$('[data-integral-example]').forEach"));
  assert.ok(app.includes("$('#about-btn').addEventListener"));
  assert.ok(app.includes("$$('[data-geo-mode]').forEach"));
});

test('geometry contains all four matching mode tabs and panels', () => {
  const html = read('index.html');
  for (const mode of ['shapes','functions','points','solver']) {
    assert.ok(html.includes('data-geo-mode="' + mode + '"'));
    assert.ok(html.includes('data-geo-panel="' + mode + '"'));
  }
});

test('release metadata and Workbox offline service worker are 3.0.0', () => {
  assert.equal(JSON.parse(read('package.json')).version, '3.0.0');
  assert.ok(read('index.html').includes('ВЕРСИЯ 3.0.0'));
  assert.ok(read('vite.config.js').includes("strategies: 'injectManifest'"));
  assert.ok(read('src/sw.js').includes('precacheAndRoute(self.__WB_MANIFEST)'));
  assert.ok(read('src/sw.js').includes('cleanupOutdatedCaches'));
});

test('all solver keyboards expose x and expression-power insertion', () => {
  const app = read('app.js');
  assert.match(app, /\['x','x','utility'\]/);
  assert.match(app, /\['xʸ','POWER','operator'\]/);
  assert.match(app, /key==='POWER'.*\^\(\)/);
  assert.match(app, /\['x','x'\],\['xʸ','POWER'\]/);
});

test('calculator power key inserts an editable exponent expression', () => {
  const app = read('app.js');
  assert.match(app, /insertAtCursor\('\^\(\)'\)/);
  assert.match(read('index.html'), /data-insert="x"/);
});

test('equation solver handles a variable raised to a logarithmic expression', () => {
  const result = solveEquation('x^(log_5(125)) = 8');
  assert.ok(result.roots.some(root => Math.abs(root - 2) < 1e-8));
});


test('offline navigation falls back only to the precached app shell inside GitHub Pages scope', () => {
  const sw = read('src/sw.js');
  assert.match(sw, /createHandlerBoundToURL\('index\.html'\)/);
  assert.match(sw, /new NavigationRoute\([\s\S]*allowlist:\s*\[/);
  assert.ok(sw.includes(String.raw`allowlist: [/^\/izimat(?:\/.*)?$/]`));
  assert.ok(sw.includes('precacheAndRoute(self.__WB_MANIFEST)'));
  assert.ok(sw.includes('clientsClaim()'));
});

test('all generated lazy modules and styles remain in the versioned precache', () => {
  const config = read('vite.config.js');
  const sw = read('src/sw.js');
  assert.match(config, /globPatterns:\s*\['\*\*\/\*\.\{html,js,css,svg,png,webmanifest,woff2,ttf\}'\]/);
  assert.match(sw, /suffix:\s*'3\.0\.0'/);
  assert.ok(sw.includes('cleanupOutdatedCaches()'));
});
