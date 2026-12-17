import assert from 'node:assert/strict';
import { test } from 'node:test';
import { guideMapScope, resolveGuideGroups } from '../src/lib/guide-groups.ts';

const pin = (id, locale = 'nl') => ({ place: { id }, text: { data: { locale } } });
const guide = (groups) => ({ data: { locale: 'nl', groups } });
const group = (id, ...ids) => ({ id, title: id, places: ids.map((placeId) => ({ placeId })) });

test('localized guide folders preserve existing map scope names', () => {
  assert.equal(guideMapScope({ id: 'nl/spanje/tenerife/noord', data: { locale: 'nl' } }), 'collection-spanje-tenerife-noord');
  assert.throws(() => guideMapScope({ id: 'nl/spanje/tenerife/noord', data: { locale: 'en' } }), /locale folder/);
});

test('collection groups preserve editorial order and select localized pins', () => {
  const resolved = resolveGuideGroups(guide([
    group('north', 'second', 'first'), group('south', 'third'),
  ]), [pin('first', 'en'), pin('first'), pin('second'), pin('third')]);
  assert.deepEqual(resolved.map(({ entries }) => entries.map(({ place }) => place.id)), [['second', 'first'], ['third']]);
  assert.equal(resolved[0].entries[1].text.data.locale, 'nl');
});

test('rejects missing pins and duplicate groups, pins and fragment targets', () => {
  assert.throws(() => resolveGuideGroups(guide([group('north', 'missing')]), []), /Missing nl collection place/);
  assert.throws(() => resolveGuideGroups(guide([group('north', 'first'), group('north', 'second')]), [pin('first'), pin('second')]), /Duplicate collection group/);
  assert.throws(() => resolveGuideGroups(guide([group('north', 'first'), group('south', 'first')]), [pin('first')]), /Duplicate collection place/);
  const north = group('north', 'first');
  north.places[0].anchor = 'south';
  assert.throws(() => resolveGuideGroups(guide([north, group('south', 'second')]), [pin('first'), pin('second')]), /Duplicate collection anchor/);
});
