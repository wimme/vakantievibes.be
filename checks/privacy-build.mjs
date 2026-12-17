import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));

test('every generated AllTrails embed is inactive until requested', () => {
  let count = 0;
  for (const file of globSync('**/*.html', { cwd: dist })) {
    const html = readFileSync(`${dist}${file}`, 'utf8');
    for (const [iframe] of html.matchAll(/<iframe\b[^>]*>/gi)) {
      if (!/alltrails\.com/i.test(iframe)) continue;
      count++;
      assert.doesNotMatch(iframe, /\s+src\s*=/i, `Active AllTrails iframe in ${file}`);
      assert.match(iframe, /\sdata-src="https:\/\/www\.alltrails\.com\/widget\/trail\//);
      assert.match(iframe, /\shidden(?:\s|>)/);
    }
  }
  assert.ok(count > 0, 'No AllTrails embeds were checked');
});

test('map and trail pages provide inactive controls and no-script fallbacks', () => {
  const html = readFileSync(`${dist}ontdek/roques-de-garcia/index.html`, 'utf8');
  assert.match(html, /data-map-load hidden/);
  assert.match(html, /place-map-canvas[^>]*hidden/);
  assert.doesNotMatch(html, /data-map-close/);
  assert.match(html, /data-trail-load(?:="")? hidden/);
  assert.match(html, /href="https:\/\/www\.alltrails\.com\/trail\//);
  assert.match(html, /<noscript>/);
});
