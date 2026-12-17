import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const readPage = (path) => readFileSync(join(dist, path, 'index.html'), 'utf8');

test('legacy inspiration URLs have themed pages and are linked from the overview', () => {
  const index = readPage('inspiratie');
  for (const slug of ['kindvriendelijk', 'reistips', 'roadtrip', 'verblijftips', 'vliegvakantie', 'wandelen', 'weekendje-weg']) {
    assert.ok(index.includes(`href="/inspiratie/${slug}/"`), `Missing theme ${slug}`);
    const page = readPage(`inspiratie/${slug}`);
    assert.match(page, /<h1>/);
    assert.match(page, /href="\/inspiratie\/"/);
    for (const [, href] of page.matchAll(/href="(\/[^"#?]+\/)"/g)) {
      assert.ok(existsSync(join(dist, decodeURIComponent(href), 'index.html')), `Broken ${slug} link: ${href}`);
    }
  }
  assert.match(readPage(''), /href="\/inspiratie\/"/);
});

test('themes retain relevant stories and offer matching place filters', () => {
  for (const [slug, href] of [
    ['kindvriendelijk', '/nederland/beekse-bergen/'],
    ['roadtrip', '/collecties/luberon/'],
    ['verblijftips', '/collecties/overnachten-op-mallorca/'],
    ['vliegvakantie', '/collecties/nationaal-park-teide/'],
    ['wandelen', '/collecties/nationaal-park-teide/'],
    ['weekendje-weg', '/collecties/weekend-dordrecht/'],
    ['reistips', '/uitgetest/'],
  ]) assert.ok(readPage(`inspiratie/${slug}`).includes(`href="${href}"`), `Missing ${href} on ${slug}`);
  assert.match(readPage('inspiratie/wandelen'), /href="\/kaart\/soort\/wandelen\/"/);
  assert.match(readPage('inspiratie/verblijftips'), /href="\/kaart\/soort\/overnachten\/"/);
  if (process.env.SITE_INCLUDE_DRAFTS !== '1') {
    for (const slug of ['roadtrip', 'vliegvakantie', 'wandelen']) {
      assert.doesNotMatch(readPage(`inspiratie/${slug}`), /\/collecties\/andalusie\//);
    }
  }
});
