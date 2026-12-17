import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import yaml from 'js-yaml';
import { SEARCH_DOCUMENTS_PER_CHUNK } from '../src/lib/search.ts';
import { isDraftContentPath } from '../src/lib/publication.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = join(root, 'dist');
const read = (file) => readFileSync(join(dist, file), 'utf8');

test('the static index contains every place, destination, collection and story exactly once', () => {
  const manifest = JSON.parse(read('search-data/nl/manifest.json'));
  const documents = Array.from({ length: Math.ceil(manifest.documentCount / SEARCH_DOCUMENTS_PER_CHUNK) }, (_, chunk) =>
    JSON.parse(read(`search-data/nl/${manifest.version}/documents/${chunk}.json`))).flat();
  const expectedPages = globSync('{ontdek,bestemming}/**/index.html', { cwd: dist })
    .map((file) => `/${file.replace(/index\.html$/, '')}`);
  const guidePaths = globSync('src/content/guides/**/*.md', { cwd: root })
    .filter((file) => process.env.SITE_INCLUDE_DRAFTS === '1' || !isDraftContentPath(file)).map((file) => {
    const frontmatter = readFileSync(join(root, file), 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/);
    assert.ok(frontmatter);
    return yaml.load(frontmatter[1]);
  }).filter((guide) => guide.locale === 'nl').map((guide) => encodeURI(`/${guide.path}/`));
  const expected = [...expectedPages, ...guidePaths].sort();
  assert.equal(manifest.documentCount, expected.length);
  assert.deepEqual(documents.map((document) => document.url).sort(), expected);
  assert.ok(manifest.prefixes.length > 0);
  for (const prefix of manifest.prefixes) JSON.parse(read(`search-data/nl/${manifest.version}/terms/${prefix}.json`));
});

test('search offers a JavaScript-free explanation and navigation link', () => {
  assert.match(read('zoeken/index.html'), /<noscript>/);
  assert.match(read('index.html'), /href="\/zoeken\/" aria-label="Zoeken"/);
});
