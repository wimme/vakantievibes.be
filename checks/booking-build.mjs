import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const readPage = (path) => readFileSync(new URL(`../dist/${path}/index.html`, import.meta.url), 'utf8');
const readInfo = (id) => JSON.parse(readFileSync(new URL(`../src/content/travel-info/nl/${id}.json`, import.meta.url), 'utf8'));

function bookingSection(html) {
  return html.match(/<section class="sidebar-card booking">([\s\S]*?)<\/section>/)?.[1];
}

test('destination, guide and pin render the configured booking links with disclosure', () => {
  const pages = [
    ['bestemming/spanje/canarische-eilanden/tenerife', 'tenerife'],
    ['collecties/noordwest-tenerife', 'tenerife'],
    ['ontdek/masca', 'tenerife'],
    ['bestemming/spanje/balearen/mallorca', 'mallorca'],
    ['collecties/overnachten-op-mallorca', 'mallorca'],
  ];
  for (const [path, id] of pages) {
    const html = readPage(path);
    const booking = bookingSection(html);
    assert.ok(booking, `Missing booking sidebar on ${path}`);
    assert.match(booking, /Sommige links zijn affiliatelinks/);
    assert.doesNotMatch(booking, /\(affiliatelink\)/);
    assert.doesNotMatch(booking, /<h3>Hotels<\/h3>/);
    for (const group of readInfo(id).groups) {
      assert.ok(booking.includes(`<h3>${group.title}</h3>`));
      for (const link of group.links) {
        const href = link.href.replaceAll('&', '&amp;');
        const rel = link.affiliate ? ' rel="nofollow sponsored"' : '';
        assert.ok(booking.includes(`href="${href}"${rel}>${link.title} <span aria-hidden="true">↗</span></a>`), `Incorrect booking link on ${path}: ${link.title}`);
      }
    }
    assert.doesNotMatch(html, /class="guide-travel-info"/);
    if (path !== `collecties/overnachten-op-${id}`) {
      const accommodation = html.match(/<section class="sidebar-card accommodation-collection">([\s\S]*?)<\/section>/)?.[1];
      assert.ok(accommodation, `Missing accommodation collection on ${path}`);
      assert.ok(accommodation.includes(`href="/collecties/overnachten-op-${id}/"`));
      assert.doesNotMatch(accommodation, /sponsored|affiliatelinks/);
    }
  }
  assert.match(readPage('ontdek/masca'), /id="location" class="sidebar-card location"/);
});

test('Mallorca offers direct package-holiday links without affiliate attributes', () => {
  const booking = bookingSection(readPage('collecties/overnachten-op-mallorca'));
  const group = booking.match(/<h3>Pakketreizen<\/h3>([\s\S]*?)<\/ul>/)?.[1];
  assert.ok(group);
  for (const provider of ['TUI', 'Sunweb', 'Corendon']) assert.match(group, new RegExp(`>${provider} <span`));
  assert.doesNotMatch(group, /sponsored|affiliatelink/);
});

test('both destinations use the same package-holiday heading', () => {
  for (const id of ['tenerife', 'mallorca']) {
    const booking = bookingSection(readPage(`collecties/overnachten-op-${id}`));
    assert.match(booking, /<h3>Pakketreizen<\/h3>/);
    assert.doesNotMatch(booking, /<h3>Vakantie<\/h3>/);
  }
});

test('accommodation collections do not link to themselves in the sidebar', () => {
  for (const id of ['tenerife', 'mallorca']) {
    assert.doesNotMatch(readPage(`collecties/overnachten-op-${id}`), /class="sidebar-card accommodation-collection"/);
  }
});

test('unconfigured destinations and guides have no booking sidebar', () => {
  for (const path of ['bestemming/nederland', 'collecties/weekend-dordrecht']) {
    assert.equal(bookingSection(readPage(path)), undefined, `Unexpected booking sidebar on ${path}`);
  }
});
