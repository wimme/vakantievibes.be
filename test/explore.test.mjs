import assert from 'node:assert/strict';
import { test } from 'node:test';
import { explorePages, exploreUrl, EXPLORE_PAGE_SIZE } from '../src/lib/explore.ts';

const places = Array.from({ length: 31 }, (_, index) => ({
  id: index,
  place: { data: { type: index % 2 ? 'beach' : 'nature' } },
}));

test('paginates the full list and each filter without losing or duplicating places', () => {
  const listings = explorePages(places);
  for (const filter of ['all', 'beach', 'nature']) {
    const pages = listings.filter((listing) => listing.filter === filter);
    const expected = filter === 'all' ? places : places.filter(({ place }) => place.data.type === filter);
    assert.deepEqual(pages.flatMap((page) => page.results), expected);
    assert.ok(pages.every((page) => page.results.length <= EXPLORE_PAGE_SIZE && page.total === expected.length && page.pages === pages.length));
    assert.equal(new Set(pages.map((page) => exploreUrl(filter, page.page))).size, pages.length);
  }
  assert.equal(exploreUrl('all'), '/kaart/');
  assert.equal(exploreUrl('beach', 2), '/kaart/soort/stranden/pagina/2/');
});

test('an empty catalogue has a single empty first page', () => {
  const listings = explorePages([]);
  assert.equal(listings.length, 1);
  assert.equal(listings[0].page, 1);
  assert.equal(listings[0].pages, 1);
  assert.deepEqual(listings[0].results, []);
});

test('cities and villages share one filter and one paginated list', () => {
  const settlements = Array.from({ length: 25 }, (_, id) => ({
    id, place: { data: { type: id % 2 ? 'city' : 'village' } },
  }));
  const listings = explorePages([...settlements, { id: 25, place: { data: { type: 'beach' } } }]);
  const pages = listings.filter(({ filter }) => filter === 'city');
  assert.deepEqual(pages.flatMap(({ results }) => results), settlements);
  assert.ok(pages.every(({ total }) => total === settlements.length));
  assert.equal(listings.some(({ filter }) => filter === 'village'), false);
  assert.equal(exploreUrl('city'), '/kaart/soort/steden-en-dorpen/');
});
