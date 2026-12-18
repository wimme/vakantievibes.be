import assert from 'node:assert/strict';
import { globSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';
const content = fileURLToPath(new URL('../src/content/', import.meta.url));
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

function filesIn(directory, extension) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = join(directory, entry.name);
    return entry.isDirectory() ? filesIn(file, extension) : file.endsWith(extension) ? [file] : [];
  });
}

test('accounts for every legacy marker as a draft or an explicitly migrated place', () => {
  const migrations = readJson(join(content, 'legacy-marker-migrations.json'));
  const draftFiles = globSync('place-drafts/**/*.json', { cwd: content })
    .map((file) => join(content, file));
  const legacy = readJson(new URL('./fixtures/legacy-content.json', import.meta.url)).posts;
  const sourceMarkers = new Map();
  for (const [post, original] of Object.entries(legacy)) {
    assert.ok(Array.isArray(original.markers), `Invalid markers in ${post}`);
    for (const [index, marker] of original.markers.entries()) {
      sourceMarkers.set(`${post}:${index + 1}`, { marker, category: original.category });
    }
  }
  assert.ok(sourceMarkers.size, 'No legacy markers found');

  const places = new Map(filesIn(join(content, 'places'), '.json').map((file) => [basename(file, '.json'), readJson(file)]));
  const placeTexts = new Map(filesIn(join(content, 'place-texts/nl'), '.md').map((file) => {
    const frontmatter = readFileSync(file, 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/);
    assert.ok(frontmatter, `Missing frontmatter in ${file}`);
    const data = yaml.load(frontmatter[1]);
    return [data.placeId, data];
  }));
  const published = new Set();
  const covered = new Set();
  function sourceFor(source) {
    assert.ok(Number.isInteger(source.markerIndex) && source.markerIndex > 0, 'Invalid source marker index');
    const key = `${source.post}:${source.markerIndex}`;
    assert.ok(!covered.has(key), `Duplicate marker reference: ${key}`);
    const original = sourceMarkers.get(key);
    assert.ok(original, `Unknown marker reference: ${key}`);
    covered.add(key);
    return original;
  }

  for (const file of draftFiles) {
    const draft = readJson(file);
    assert.equal(draft.status, 'draft', `Invalid status in ${file}`);
    const original = sourceFor(draft.source);
    assert.equal(draft.source.category, original.category, `Source category changed in ${file}`);
    assert.deepEqual(draft.marker, original.marker, `Source marker changed in ${file}`);
  }

  for (const migration of migrations) {
    const original = sourceFor(migration.source);
    assert.equal(migration.source.title, original.marker.title, `Source marker changed for ${migration.placeId}`);
    assert.ok(places.has(migration.placeId), `Missing migrated place: ${migration.placeId}`);
    published.add(`${migration.source.post}:${migration.source.markerIndex}`);
    if (original.marker.icon === 'lodging') {
      const place = places.get(migration.placeId);
      assert.equal(place.type, 'accommodation');
      const links = placeTexts.get(migration.placeId)?.bookingLinks;
      assert.ok(links?.length, `Missing Dutch hotel links: ${migration.placeId}`);
      for (const link of links) {
        assert.equal(new URL(link.href).protocol, 'https:');
        assert.equal(typeof link.affiliate, 'boolean');
      }
    }
  }

  for (const key of sourceMarkers.keys()) {
    assert.ok(covered.has(key), `Unaccounted legacy marker: ${key}`);
    const position = sourceMarkers.get(key).marker.position;
    if (Array.isArray(position) && position.length === 2 && position.every(Number.isFinite)) {
      assert.ok(published.has(key), `Coordinate-backed marker remains unpublished: ${key}`);
    }
  }
});
