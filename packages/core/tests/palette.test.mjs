// Colour psychology rules, checked for every app: the primary button colour is readable with white
// text (WCAG AA, 4.5:1), and no brand colour can be mistaken for success green, attention amber or
// error red. Status colours are readable on white and on their own tinted backgrounds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { appDirs } from './helpers/apps.mjs';

/** @param {string} h */
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
/** @param {number} c */
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
/** @param {string} h */
const lum = (h) => {
  const [r, g, b] = rgb(h).map(lin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** WCAG contrast ratio. @param {string} a @param {string} b */
export const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
/** CIE76 colour difference; under about 30 two colours read as "the same kind of colour". */
/** @param {string} a @param {string} b */
export const deltaE = (a, b) => {
  /** @param {string} h */
  const lab = (h) => {
    const [r, g, bl] = rgb(h).map(lin);
    /** @param {number} t */
    const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    const X = f((r * 0.4124 + g * 0.3576 + bl * 0.1805) / 0.95047);
    const Y = f(r * 0.2126 + g * 0.7152 + bl * 0.0722);
    const Z = f((r * 0.0193 + g * 0.1192 + bl * 0.9505) / 1.08883);
    return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
  };
  const [p, q] = [lab(a), lab(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
};

const css = readFileSync(new URL('../src/styles/palette.css', import.meta.url), 'utf8');
/** @param {string} name */
const token = (name) => {
  const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, 'i'));
  assert.ok(m, `--${name} is set in palette.css`);
  return m[1];
};
const status = { ok: token('ok'), warn: token('warn'), bad: token('bad') };

test('success, attention and error colours read clearly on white and on their tints', () => {
  for (const k of /** @type {const} */ (['ok', 'warn', 'bad'])) {
    assert.ok(contrast(status[k], '#ffffff') >= 4.5, `${k} on white`);
    assert.ok(contrast(status[k], token(`${k}-soft`)) >= 4.5, `${k} on its tint`);
  }
});

const apps = appDirs();
test('there is at least one app to check', () => assert.ok(apps.length > 0));

for (const dir of apps) {
  test(`${path.basename(dir)}: primary button colours pass AA and stand apart from status colours`, async () => {
    const { APP } = await import(pathToFileURL(path.join(dir, 'lib', 'app.js')).href);
    for (const c of [APP.brand, APP.brand2]) {
      assert.match(c, /^#[0-9a-f]{6}$/i);
      assert.ok(
        contrast(c, '#ffffff') >= 4.5,
        `${c} with white text: ${contrast(c, '#ffffff').toFixed(2)}`,
      );
      for (const [k, s] of Object.entries(status))
        assert.ok(
          deltaE(c, s) >= 30,
          `${c} is too close to the ${k} colour ${s} (ΔE ${deltaE(c, s).toFixed(1)})`,
        );
    }
    assert.ok(contrast(APP.brand2, APP.soft) >= 4.5, 'brand text on the brand tint');
  });
}
