import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { parse } from 'parse5';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const readPage = (path) => readFileSync(join(dist, path, 'index.html'), 'utf8');

test('homepage features La Orotava and links each inspiration theme with a responsive photo', () => {
  const document = parse(readPage(''));
  const nodes = [];
  function visit(node) {
    nodes.push(node);
    for (const child of node.childNodes ?? []) visit(child);
  }
  visit(document);
  const attrs = (node) => Object.fromEntries((node.attrs ?? []).map(({ name, value }) => [name, value]));
  const cards = nodes.filter((node) => attrs(node).class === 'home-theme-card');
  const slugs = ['kindvriendelijk', 'reistips', 'roadtrip', 'verblijftips', 'vliegvakantie', 'wandelen', 'weekendje-weg'];
  assert.equal(cards.length, slugs.length);
  for (const slug of slugs) {
    const card = cards.find((node) => attrs(node).href === `/inspiratie/${slug}/`);
    assert.ok(card, `Missing homepage theme ${slug}`);
    assert.ok(existsSync(join(dist, 'inspiratie', slug, 'index.html')));
    const image = card.childNodes.find((node) => node.tagName === 'img');
    assert.ok(image, `Missing image for ${slug}`);
    const photo = attrs(image);
    assert.ok(photo.srcset);
    assert.equal(photo.sizes, '(max-width: 360px) calc(100vw - 40px), (max-width: 700px) calc(50vw - 28px), (max-width: 1000px) calc(33.3333vw - 42.667px), (max-width: 1240px) calc(25vw - 38px), 272px');
    assert.equal(photo.loading, 'lazy');
    assert.equal(photo.alt, '');
  }
  const homepage = readPage('');
  const featured = homepage.match(/<div class="home-inspiration-cards">([\s\S]*?)<\/section>/)?.[1];
  assert.ok(featured);
  assert.match(featured, /data-place-url="\/ontdek\/la-orotava\/"/);
  assert.doesNotMatch(featured, /data-place-url="\/ontdek\/erjos\/"/);
});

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
