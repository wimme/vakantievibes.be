import assert from 'node:assert/strict';
import { test } from 'node:test';
import { destinationAncestors, placeAncestors, placeDescendants, placeParents, resolveDestinations, resolvePlaces, stablePlaceIds } from '../src/lib/places.ts';

const destinations = [{ id: 'tenerife' }];
const destinationText = (destinationId, locale, path) => ({
  id: `${locale}/${destinationId}`,
  data: { destinationId, locale, path },
});
const destinationTexts = resolveDestinations(destinations, [
  destinationText('tenerife', 'nl', 'spanje/tenerife'),
  destinationText('tenerife', 'en', 'spain/tenerife'),
]);
const place = (id, destinationId = 'tenerife', photos = [{ id: 'cover' }]) => ({
  id,
  data: { destinationId, type: 'village', photos },
});
const places = [place('masca'), place('erjos')];
const text = (placeId, locale, slug) => ({
  id: `${locale}/${placeId}`,
  data: { placeId, locale, slug, photoAlt: { cover: 'Photo' } },
});
const resolve = (items, texts) => resolvePlaces(items, texts, destinations, destinationTexts);

test('preserves place IDs when files are nested and rejects duplicate names', () => {
  const nested = stablePlaceIds([place('spain/canary-islands/tenerife/masca')]);
  assert.equal(resolve(nested, [text('masca', 'nl', 'masca')])[0].place.id, 'masca');
  assert.throws(() => stablePlaceIds([place('france/masca'), place('spain/masca')]), /Duplicate place ID/);
});

test('links translations to shared places and allows localized slugs', () => {
  const results = resolve(places, [
    text('masca', 'nl', 'masca'),
    text('masca', 'en', 'masca'),
    text('erjos', 'nl', 'erjos'),
  ]);
  assert.deepEqual(results.map(({ place }) => place.id), ['masca', 'masca', 'erjos']);
});

test('links localized parents and lists descendants in the same locale', () => {
  const town = place('town');
  const sight = place('sight');
  sight.data.parentPlaceIds = ['town'];
  const detail = place('detail');
  detail.data.parentPlaceIds = ['sight'];
  const entries = resolve([town, sight, detail], [
    text('town', 'nl', 'stad'), text('sight', 'nl', 'bezienswaardigheid'),
    text('detail', 'nl', 'detail'), text('town', 'en', 'town'), text('sight', 'en', 'sight'),
  ]);
  assert.deepEqual(placeDescendants(entries[0], entries).map(({ place }) => place.id), ['sight', 'detail']);
  assert.deepEqual(placeAncestors(entries[2], entries).map(({ place }) => place.id), ['town', 'sight']);
  assert.deepEqual(placeDescendants(entries[3], entries).map(({ text }) => text.data.slug), ['sight']);
});

test('supports multiple parents and deduplicates descendants in a diamond', () => {
  const root = place('root');
  const left = place('left');
  const right = place('right');
  const child = place('child');
  const detail = place('detail');
  left.data.parentPlaceIds = ['root'];
  right.data.parentPlaceIds = ['root'];
  child.data.parentPlaceIds = ['left', 'right'];
  detail.data.parentPlaceIds = ['child'];
  const entries = resolve([root, left, right, child, detail], [
    text('root', 'nl', 'root'), text('left', 'nl', 'left'), text('right', 'nl', 'right'),
    text('child', 'nl', 'child'), text('detail', 'nl', 'detail'),
  ]);
  assert.deepEqual(placeParents(entries[3], entries).map(({ place }) => place.id), ['left', 'right']);
  assert.deepEqual(placeAncestors(entries[3], entries), []);
  assert.deepEqual(placeAncestors(entries[4], entries), []);
  assert.deepEqual(placeParents(entries[4], entries).map(({ place }) => place.id), ['child']);
  assert.deepEqual(placeDescendants(entries[0], entries).map(({ place }) => place.id), ['left', 'right', 'child', 'detail']);
});

test('rejects unknown, duplicate, cyclic and untranslated place parents', () => {
  const child = place('child');
  child.data.parentPlaceIds = ['parent'];
  assert.throws(() => resolve([child], []), /Unknown parent place/);
  const parent = place('parent');
  assert.throws(() => resolve([parent, child], [text('child', 'nl', 'child')]), /Missing nl parent place/);
  child.data.parentPlaceIds = ['parent', 'parent'];
  assert.throws(() => resolve([parent, child], []), /Duplicate parent place/);
  child.data.parentPlaceIds = ['parent'];
  parent.data.parentPlaceIds = ['child'];
  assert.throws(() => resolve([parent, child], []), /Place cycle/);
  child.data.parentPlaceIds = ['child'];
  assert.throws(() => resolve([child], []), /Place cycle/);
  const other = place('other');
  child.data.parentPlaceIds = ['other', 'parent'];
  assert.throws(() => resolve([parent, child, other], [
    text('child', 'nl', 'child'), text('other', 'nl', 'other'),
  ]), /Place cycle/);
  parent.data.parentPlaceIds = [];
  assert.throws(() => resolve([parent, child, other], [
    text('child', 'nl', 'child'), text('other', 'nl', 'other'),
  ]), /Missing nl parent place "parent"/);
});

test('accommodation booking links belong to each translation', () => {
  const hotel = { id: 'hotel', data: { destinationId: 'tenerife', type: 'accommodation', photos: [] } };
  const nl = { id: 'nl/hotel', data: { placeId: 'hotel', locale: 'nl', slug: 'hotel', photoAlt: {}, bookingLinks: [{ title: 'TUI', href: 'https://example.com/nl', affiliate: true }] } };
  const en = { id: 'en/hotel', data: { placeId: 'hotel', locale: 'en', slug: 'hotel', photoAlt: {} } };
  assert.equal(resolve([hotel], [nl])[0].text.data.bookingLinks[0].href, 'https://example.com/nl');
  assert.throws(() => resolve([hotel], [nl, en]), /Missing en booking links/);
});

test('rejects translations referring to a missing place', () => {
  assert.throws(() => resolve(places, [text('missing', 'nl', 'missing')]), /Unknown place/);
});

test('rejects duplicate translations and duplicate slugs within a locale', () => {
  assert.throws(() => resolve(places, [
    text('masca', 'nl', 'masca'),
    text('masca', 'nl', 'another-slug'),
  ]), /Duplicate translation/);
  assert.throws(() => resolve(places, [
    text('masca', 'nl', 'same'),
    text('erjos', 'nl', 'same'),
  ]), /Duplicate place slug/);
});

test('rejects unknown destinations and missing localized destination pages', () => {
  assert.throws(() => resolve([place('masca', 'missing')], []), /Unknown destination/);
  assert.throws(() => resolvePlaces(places, [text('masca', 'en', 'masca')], destinations, destinationTexts.slice(0, 1)), /Missing en destination translation/);
  assert.throws(() => resolveDestinations(destinations, [destinationText('missing', 'nl', 'missing')]), /Unknown destination/);
});

test('rejects duplicate destination paths and translations', () => {
  assert.throws(() => resolveDestinations(destinations, [
    destinationText('tenerife', 'nl', 'one'),
    destinationText('tenerife', 'nl', 'two'),
  ]), /Duplicate destination translation/);
  assert.throws(() => resolveDestinations([...destinations, { id: 'mallorca' }], [
    destinationText('tenerife', 'nl', 'same'),
    destinationText('mallorca', 'nl', 'same'),
  ]), /Duplicate destination path/);
});

test('resolves localized destination ancestors from country to island', () => {
  const hierarchy = [
    { id: 'spain', data: {} },
    { id: 'canary-islands', data: { parentId: 'spain' } },
    { id: 'tenerife', data: { parentId: 'canary-islands' } },
  ];
  const entries = resolveDestinations(hierarchy, [
    destinationText('spain', 'nl', 'spanje'),
    destinationText('canary-islands', 'nl', 'spanje/canarische-eilanden'),
    destinationText('tenerife', 'nl', 'spanje/canarische-eilanden/tenerife'),
    destinationText('spain', 'en', 'spain'),
    destinationText('canary-islands', 'en', 'spain/canary-islands'),
    destinationText('tenerife', 'en', 'spain/canary-islands/tenerife'),
  ]);
  assert.deepEqual(destinationAncestors(entries[2], entries).map(({ text }) => text.data.path), [
    'spanje', 'spanje/canarische-eilanden',
  ]);
  assert.deepEqual(destinationAncestors(entries[5], entries).map(({ text }) => text.data.locale), ['en', 'en']);
  assert.deepEqual(destinationAncestors(entries[0], entries), []);
});

test('rejects missing parents, missing parent translations, cycles and unrelated paths', () => {
  const child = { id: 'tenerife', data: { parentId: 'spain' } };
  const parent = { id: 'spain', data: {} };
  assert.throws(() => resolveDestinations([child], []), /Unknown parent destination/);
  assert.throws(() => resolveDestinations([child, parent], [destinationText('tenerife', 'nl', 'spanje/tenerife')]), /Missing nl parent destination/);
  assert.throws(() => resolveDestinations([
    child, { id: 'spain', data: { parentId: 'tenerife' } },
  ], []), /Destination cycle/);
  assert.throws(() => resolveDestinations([child, parent], [
    destinationText('spain', 'nl', 'spanje'),
    destinationText('tenerife', 'nl', 'tenerife'),
  ]), /must be under its parent/);
});

test('requires unique photo IDs and matching translated descriptions', () => {
  assert.throws(() => resolve([place('masca', 'tenerife', [{ id: 'cover' }, { id: 'cover' }])], []), /Duplicate photo ID/);
  assert.throws(() => resolve([place('masca', 'tenerife', [{ id: 'cover' }, { id: 'other' }])], [text('masca', 'nl', 'masca')]), /Photo descriptions/);
  const extraAlt = text('masca', 'nl', 'masca');
  extraAlt.data.photoAlt.extra = 'Extra';
  assert.throws(() => resolve([place('masca')], [extraAlt]), /Photo descriptions/);
});

test('accepts a photo-free pin while rejecting descriptions for absent photos', () => {
  const entry = text('viewpoint', 'nl', 'viewpoint');
  entry.data.photoAlt = {};
  assert.equal(resolve([place('viewpoint', 'tenerife', [])], [entry]).length, 1);
  entry.data.photoAlt.cover = 'Absent photo';
  assert.throws(() => resolve([place('viewpoint', 'tenerife', [])], [entry]), /Photo descriptions/);
});
