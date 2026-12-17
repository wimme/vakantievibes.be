import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMapTiles, MAP_ZOOMS, mapCell, tileIntersectsBounds, tilePosition } from '../src/lib/map-tiles.ts';
import { mapIcon } from '../src/lib/map-icons.ts';

const place = (longitude, latitude, type = 'beach', title = 'Place') => ({
  longitude, latitude, type, title, typeLabel: type, url: `/ontdek/${title}/`,
});

test('spatial tiles preserve all places and filter counts at every zoom', () => {
  const places = Array.from({ length: 10000 }, (_, index) =>
    place((index % 200) * 1.7 - 170, Math.floor(index / 200) * 3 - 73, index % 2 ? 'beach' : 'nature', String(index)));
  const tiles = createMapTiles(places);
  for (const zoom of MAP_ZOOMS) {
    const level = [...tiles].filter(([key]) => key.startsWith(`${zoom}/`)).map(([, tile]) => tile);
    assert.equal(level.flatMap((tile) => tile.groups.all ?? []).reduce((sum, group) => sum + group.count, 0), places.length);
    assert.equal(level.flatMap((tile) => tile.groups.beach ?? []).reduce((sum, group) => sum + group.count, 0), 5000);
    assert.ok(level.every((tile) => (tile.groups.all ?? []).length <= 256));
    for (const tile of level) {
      for (const child of tile.children) assert.ok(tiles.has(child));
    }
  }
  assert.ok(tiles.get('0/0/0').groups.all.length < places.length / 10);
});

test('coincident places remain accessible at the highest zoom and filtered independently', () => {
  const places = [place(1, 2, 'beach', 'one'), place(1, 2, 'nature', 'two')];
  const tiles = createMapTiles(places);
  const { x, y } = tilePosition(1, 2, 20);
  const tile = tiles.get(`20/${Math.floor(x)}/${Math.floor(y)}`);
  assert.deepEqual(tile.groups.all[0].members.map((entry) => entry.title), ['one', 'two']);
  assert.deepEqual(tile.groups.all[0].bounds, [1, 2, 1, 2]);
  assert.equal(tile.groups.beach[0].place.title, 'one');
});

test('settlement map groups include cities and villages at every zoom', () => {
  const places = [place(1, 2, 'city', 'city'), place(1, 2, 'village', 'village'), place(1, 2, 'beach', 'beach')];
  const tiles = createMapTiles(places);
  for (const zoom of MAP_ZOOMS) {
    const { x, y } = tilePosition(1, 2, zoom);
    const tile = tiles.get(`${zoom}/${Math.floor(x)}/${Math.floor(y)}`);
    assert.equal(tile.groups.city[0].count, 2);
    assert.equal(tile.groups.village, undefined);
  }
  const { x, y } = tilePosition(1, 2, 20);
  assert.deepEqual(tiles.get(`20/${Math.floor(x)}/${Math.floor(y)}`).groups.city[0].members.map((entry) => entry.title), ['city', 'village']);
});

test('a specific map icon survives tiling, with a default for new places', () => {
  const marker = { ...place(1, 2, 'nature', 'volcano'), icon: mapIcon('nature', 'volcano') };
  const tiles = createMapTiles([marker]);
  assert.equal(tiles.get('0/0/0').groups.all[0].place.icon, 'volcano');
  assert.equal(mapIcon('accommodation'), 'lodging');
});

test('a clustered place and its marker have the same cell for highlighting', () => {
  const places = [place(3.1, 50.2), place(3.15, 50.25)];
  const tiles = createMapTiles(places);
  for (const zoom of [0, 4, 8]) {
    const { x, y } = tilePosition(places[0].longitude, places[0].latitude, zoom);
    const groups = tiles.get(`${zoom}/${Math.floor(x)}/${Math.floor(y)}`).groups.all;
    const group = groups.find((candidate) => mapCell(candidate.longitude, candidate.latitude, zoom) === mapCell(places[0].longitude, places[0].latitude, zoom));
    assert.ok(group);
  }
});

test('viewport selection handles the antimeridian, world copies and latitude limits', () => {
  assert.equal(tileIntersectsBounds('4/15/8', 170, -10, 190, 10), true);
  assert.equal(tileIntersectsBounds('4/0/8', 170, -10, 190, 10), true);
  assert.equal(tileIntersectsBounds('4/8/8', 170, -10, 190, 10), false);
  assert.equal(tileIntersectsBounds('4/8/8', -540, -90, 540, 90), true);
  assert.equal(tileIntersectsBounds('4/8/0', -10, -10, 10, 10), false);
  for (const coordinate of [-180, 180]) {
    const { x, y } = tilePosition(coordinate, coordinate < 0 ? -90 : 90, 20);
    assert.ok(x >= 0 && x < 2 ** 20 && y >= 0 && y < 2 ** 20);
  }
});

test('following visible branches fetches only the relevant area', () => {
  const places = Array.from({ length: 2000 }, (_, index) =>
    place((index % 100) * 3.5 - 175, Math.floor(index / 100) * 8 - 76, 'nature', String(index)));
  const tiles = createMapTiles(places);
  const visited = [];
  function visit(key) {
    if (!tileIntersectsBounds(key, 0, 40, 10, 50)) return;
    visited.push(key);
    const tile = tiles.get(key);
    if (key.startsWith('8/')) return;
    tile.children.forEach(visit);
  }
  visit('0/0/0');
  const targetTiles = visited.filter((key) => key.startsWith('8/'));
  assert.ok(targetTiles.length > 0);
  assert.ok(targetTiles.length < [...tiles.keys()].filter((key) => key.startsWith('8/')).length / 10);
  assert.ok(targetTiles.flatMap((key) => tiles.get(key).groups.all).some((group) => group.place?.longitude === 0));
});
