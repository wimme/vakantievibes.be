import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boundsContain, boundsIntersect, createExploreIndex, queryExploreIndex } from '../src/lib/explore-spatial.ts';

const places = Array.from({ length: 10000 }, (_, rank) => ({
  rank, page: Math.floor(rank / 12) + 1, url: `/ontdek/${rank}/`,
  type: rank % 2 ? 'beach' : 'nature',
  longitude: (rank % 200) * 1.8 - 180,
  latitude: Math.floor(rank / 200) * 3.5 - 86,
}));
const nodes = createExploreIndex(places);
const within = (place, bounds) => boundsIntersect([place.longitude, place.latitude, place.longitude, place.latitude], bounds);

test('viewport count and paginated results are exact and remain alphabetically ordered', async () => {
  for (const bounds of [[-20, 20, 25, 55], [170, -90, 190, 90], [-540, -90, 540, 90], [-1, -1, 1, 1]]) {
    for (const filter of ['all', 'beach', 'nature']) {
      const expected = places.filter((place) => (filter === 'all' || place.type === filter) && within(place, bounds));
      const result = await queryExploreIndex(async (key) => nodes.get(key), bounds, filter, 12, 12);
      assert.equal(result.total, expected.length);
      assert.deepEqual(result.places, expected.slice(12, 24));
    }
  }
});

test('overview counting and first-page loading avoid downloading the entire index', async () => {
  const fetched = new Set();
  const result = await queryExploreIndex(async (key) => {
    fetched.add(key);
    return nodes.get(key);
  }, [-180, -90, 180, 90], 'all', 0, 12);
  assert.equal(result.total, 10000);
  assert.deepEqual(result.places, places.slice(0, 12));
  assert.ok(fetched.size < nodes.size / 4, `${fetched.size} of ${nodes.size} nodes fetched`);
});

test('bounds handle wrapped longitudes, poles, and coincident locations', async () => {
  assert.ok(boundsContain([175, -90, 180, 90], [-190, -90, -170, 90]));
  assert.ok(boundsIntersect([-180, 0, -180, 0], [170, -1, 190, 1]));
  const same = Array.from({ length: 100 }, (_, rank) => ({
    rank, page: Math.floor(rank / 12) + 1, url: `/${rank}/`, latitude: 90, longitude: 180, type: 'beach',
  }));
  const index = createExploreIndex(same);
  const result = await queryExploreIndex(async (key) => index.get(key), [-180, 90, -180, 90], 'beach', 84, 12);
  assert.equal(result.total, 100);
  assert.deepEqual(result.places, same.slice(84, 96));
  assert.ok([...index.values()].every((node) => !node.places || node.places.length <= 12));
});

test('settlement viewport counts and pagination include cities and villages', async () => {
  const settlements = Array.from({ length: 30 }, (_, rank) => ({
    rank, page: Math.floor(rank / 12) + 1, url: `/${rank}/`,
    latitude: 0, longitude: rank, type: rank % 3 === 0 ? 'beach' : rank % 2 ? 'city' : 'village',
  }));
  const index = createExploreIndex(settlements);
  for (const bounds of [[-1, -1, 40, 1], [5, -1, 22, 1]]) {
    const expected = settlements.filter((place) => place.type !== 'beach' && within(place, bounds));
    const result = await queryExploreIndex(async (key) => index.get(key), bounds, 'city', 3, 5);
    assert.equal(result.total, expected.length);
    assert.deepEqual(result.places, expected.slice(3, 8));
  }
});
