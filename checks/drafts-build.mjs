import assert from 'node:assert/strict';
import { globSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import yaml from 'js-yaml';
import { isDraftContentPath } from '../src/lib/publication.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = join(root, 'dist');
const includeDrafts = process.env.SITE_INCLUDE_DRAFTS === '1';

function frontmatter(file) {
  const raw = readFileSync(join(root, file), 'utf8');
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  assert.ok(match, `Missing frontmatter in ${file}`);
  return yaml.load(match[1]);
}

function outputFiles(pattern) {
  return globSync(pattern, { cwd: dist }).map((file) => readFileSync(join(dist, file), 'utf8')).join('\n');
}

test('draft pages and their indexes are present only in draft-enabled builds', () => {
  const places = globSync('src/content/place-texts/**/*.md', { cwd: root }).filter(isDraftContentPath).map(frontmatter);
  const guides = globSync('src/content/guides/**/*.md', { cwd: root }).filter(isDraftContentPath).map(frontmatter);
  const mapData = outputFiles('{map-data,explore-data}/**/*.json');
  const searchData = outputFiles('search-data/**/*.json');
  const pages = outputFiles('**/*.html');
  const feed = readFileSync(join(dist, 'feed.xml'), 'utf8');
  const sitemap = outputFiles('sitemap-*.xml');
  const redirects = readFileSync(join(dist, '.htaccess'), 'utf8');

  for (const place of places) {
    const url = `/ontdek/${place.slug}/`;
    assert.equal(existsSync(join(dist, url, 'index.html')), includeDrafts, `Unexpected page ${url}`);
    for (const [name, content] of [['map', mapData], ['search', searchData], ['HTML', pages], ['sitemap', sitemap]]) {
      assert.equal(content.includes(url), includeDrafts, `Unexpected ${name} reference to ${url}`);
    }
  }
  for (const guide of guides) {
    const url = encodeURI(`/${guide.path}/`);
    assert.equal(existsSync(join(dist, guide.path, 'index.html')), includeDrafts, `Unexpected page ${url}`);
    for (const [name, content] of [['search', searchData], ['HTML', pages], ['feed', feed], ['sitemap', sitemap]]) {
      assert.equal(content.includes(url), includeDrafts, `Unexpected ${name} reference to ${url}`);
    }
    assert.equal(redirects.includes(url), includeDrafts && Boolean(guide.legacyPaths?.length), `Unexpected redirects reference to ${url}`);
  }
  assert.ok(existsSync(join(dist, 'ontdek/masca/index.html')), 'Published places must remain available');
});

test('draft Santa Cruz sights appear on the city page and link back to it', { skip: !includeDrafts }, () => {
  const slugs = [
    'auditorio-de-tenerife', 'castillo-de-san-juan-bautista', 'parque-maritimo-cesar-manrique',
    'palmetum', 'parque-garcia-sanabria', 'iglesia-de-la-concepcion-santa-cruz',
    'san-francisco-de-asis-santa-cruz', 'mercado-nuestra-senora-de-africa', 'plaza-de-espana-santa-cruz',
    'playa-de-las-teresitas',
  ];
  const city = readFileSync(join(dist, 'ontdek/santa-cruz-de-tenerife/index.html'), 'utf8');
  const cards = city.match(/<section class="shell places place-children">([\s\S]*?)<\/section>/)?.[1];
  assert.ok(cards);
  const tile = JSON.parse(readFileSync(join(dist, 'map-data/nl/place-santa-cruz-de-tenerife/0/0/0.json'), 'utf8'));
  assert.equal(tile.groups.all.reduce((count, group) => count + group.count, 0), slugs.length + 1);
  for (const slug of slugs) {
    assert.equal(cards.split(`data-place-url="/ontdek/${slug}/"`).length - 1, 1, `${slug} should appear once`);
    const child = readFileSync(join(dist, `ontdek/${slug}/index.html`), 'utf8');
    const location = child.match(/<section id="location" class="sidebar-card location">([\s\S]*?)<\/section>/)?.[1];
    assert.match(location, /In en rond\s*<a href="\/ontdek\/santa-cruz-de-tenerife\/">Santa Cruz de Tenerife<\/a>\s*·\s*Tenerife/);
  }
});
