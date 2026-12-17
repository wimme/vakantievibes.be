import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveFeatured } from '../src/lib/home.ts';

const places = [
  { place: { id: 'masca' }, text: { data: { locale: 'nl' } } },
  { place: { id: 'erjos' }, text: { data: { locale: 'nl' } } },
  { place: { id: 'masca' }, text: { data: { locale: 'en' } } },
];
const destinations = [
  { destination: { id: 'tenerife' }, text: { data: { locale: 'nl' } } },
  { destination: { id: 'mallorca' }, text: { data: { locale: 'nl' } } },
];
const guides = [
  { id: 'nl/luberon', data: { locale: 'nl' } },
  { id: 'nl/tenerife', data: { locale: 'nl' } },
  { id: 'en/luberon', data: { locale: 'en' } },
];

test('preserves the configured order and allows no featured destination', () => {
  const result = resolveFeatured({
    featuredPlaceIds: ['erjos', 'masca'],
    featuredDestinationId: null,
    featuredDestinationIds: ['mallorca', 'tenerife'],
    featuredGuideIds: ['tenerife', 'luberon'],
  }, 'nl', places, destinations, guides);
  assert.deepEqual(result.featuredPlaces.map(({ place }) => place.id), ['erjos', 'masca']);
  assert.deepEqual(result.featuredDestinations.map(({ destination }) => destination.id), ['mallorca', 'tenerife']);
  assert.deepEqual(result.featuredGuides.map(({ id }) => id), ['nl/tenerife', 'nl/luberon']);
  assert.equal(result.featuredDestination, null);
});

test('homepage guide IDs resolve within the requested locale', () => {
  const settings = { featuredPlaceIds: [], featuredDestinationId: null, featuredDestinationIds: [], featuredGuideIds: ['luberon'] };
  assert.equal(resolveFeatured(settings, 'nl', places, destinations, guides).featuredGuides[0].id, 'nl/luberon');
  assert.equal(resolveFeatured(settings, 'en', places, destinations, guides).featuredGuides[0].id, 'en/luberon');
});

test('rejects duplicate or unavailable featured content in the selected locale', () => {
  assert.throws(() => resolveFeatured({
    featuredPlaceIds: ['masca', 'masca'], featuredDestinationId: null, featuredDestinationIds: [], featuredGuideIds: [],
  }, 'nl', places, destinations, guides), /Duplicate featured place/);
  assert.throws(() => resolveFeatured({
    featuredPlaceIds: ['erjos'], featuredDestinationId: null, featuredDestinationIds: [], featuredGuideIds: [],
  }, 'en', places, destinations, guides), /Missing en featured place/);
  assert.throws(() => resolveFeatured({
    featuredPlaceIds: [], featuredDestinationId: 'tenerife', featuredDestinationIds: [], featuredGuideIds: [],
  }, 'en', places, destinations, guides), /Missing en featured destination/);
  assert.throws(() => resolveFeatured({
    featuredPlaceIds: [], featuredDestinationId: null, featuredDestinationIds: ['mallorca', 'mallorca'], featuredGuideIds: [],
  }, 'nl', places, destinations, guides), /Duplicate featured destination/);
  assert.throws(() => resolveFeatured({
    featuredPlaceIds: [], featuredDestinationId: null, featuredDestinationIds: ['mallorca'], featuredGuideIds: [],
  }, 'en', places, destinations, guides), /Missing en featured destination/);
  assert.throws(() => resolveFeatured({
    featuredPlaceIds: [], featuredDestinationId: null, featuredDestinationIds: [], featuredGuideIds: ['luberon', 'luberon'],
  }, 'nl', places, destinations, guides), /Duplicate featured guide/);
  assert.throws(() => resolveFeatured({
    featuredPlaceIds: [], featuredDestinationId: null, featuredDestinationIds: [], featuredGuideIds: ['tenerife'],
  }, 'en', places, destinations, guides), /Missing en featured guide/);
});
