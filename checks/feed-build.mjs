import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';
import { xml2js } from 'xml-js';
import { isDraftContentPath } from '../src/lib/publication.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const origin = new URL(process.env.SITE_URL ?? 'https://vakantievibes.be').origin;

function guidesIn(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = join(directory, entry.name);
    if (entry.isDirectory()) return process.env.SITE_INCLUDE_DRAFTS === '1' || !isDraftContentPath(file) ? guidesIn(file) : [];
    if (!file.endsWith('.md')) return [];
    const match = readFileSync(file, 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/);
    assert.ok(match, `Missing frontmatter in ${file}`);
    return [yaml.load(match[1])];
  });
}

test('generated RSS feed contains all Dutch travel stories in publication order', () => {
  const xml = readFileSync(join(root, 'dist/feed.xml'), 'utf8');
  const feed = xml2js(xml, { compact: true }).rss;
  assert.equal(feed._attributes.version, '2.0');
  assert.equal(feed.channel.language._text, 'nl-BE');
  const guides = guidesIn(join(root, 'src/content/guides')).filter((guide) => guide.locale === 'nl')
    .sort((a, b) => b.date.localeCompare(a.date) || a.path.localeCompare(b.path));
  const entries = feed.channel.item ? [feed.channel.item].flat() : [];
  assert.equal(entries.length, guides.length);
  for (const [index, guide] of guides.entries()) {
    const id = new URL(encodeURI(`/${guide.legacyPaths?.[0] ?? guide.path}`), origin).href;
    const entry = entries[index];
    assert.equal(entry.guid._text, id);
    assert.equal(entry.guid._attributes.isPermaLink, 'false');
    assert.equal(entry.link._text, new URL(encodeURI(`/${guide.path}/`), origin).href);
    assert.equal(new Date(entry.pubDate._text).toISOString(), `${guide.date}T00:00:00.000Z`);
    assert.ok(entry.title && entry.description);
    if (guide.image) {
      assert.equal(entry['media:thumbnail']._attributes.url, guide.image);
      assert.equal(entry['media:content']._attributes.url, guide.image);
    } else {
      assert.equal(entry['media:content'], undefined);
    }
  }
  assert.ok(guides.some((guide) => /[^\x00-\x7F ]| /.test(guide.path)), 'Expected a guide with an encoded path');
});

test('pages advertise the local RSS feed', () => {
  for (const page of ['index.html', 'reisverhalen/index.html']) {
    const html = readFileSync(join(root, 'dist', page), 'utf8');
    assert.match(html, /<link rel="alternate" type="application\/rss\+xml"[^>]*href="\/feed\.xml"/);
  }
});
