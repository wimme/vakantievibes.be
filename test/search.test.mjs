import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSearchIndex, searchIndex, SEARCH_DOCUMENTS_PER_CHUNK } from '../src/lib/search.ts';

const source = (url, title, description, body = '', keywords = '') => ({
  url, title, description, body, keywords, kind: 'Plek',
});
const sources = [
  source('/soller/', 'Sóller', 'Een stad op Mallorca.', 'Tram naar de haven.', 'Steden en dorpen'),
  source('/fornalutx/', 'Fornalutx', 'Dorp bij Sóller.', 'Bergwandeling op Mallorca.', 'Steden en dorpen'),
  source('/taborno/', 'Roque de Taborno', 'Wandelen op Tenerife.', 'Bergpad vanuit het dorp.'),
  source('/constructor/', 'Constructor', 'Een voorbeeld.', '', ''),
];
const index = createSearchIndex(sources);
const manifest = { version: 'test', documentCount: sources.length, prefixes: [...index.terms.keys()] };
const find = async (query, getTerms = async (key) => index.terms.get(key)) => {
  const ids = await searchIndex(query, manifest, getTerms);
  return ids.map((id) => index.documents[Math.floor(id / 48)][id % 48].url);
};

test('matches accents and word prefixes, ranking title matches first', async () => {
  assert.deepEqual(await find('soll'), ['/soller/', '/fornalutx/']);
  assert.deepEqual(await find('Sóller'), ['/soller/', '/fornalutx/']);
  assert.deepEqual(await find('constructor'), ['/constructor/']);
});

test('requires all query words and searches descriptions, body and categories', async () => {
  assert.deepEqual(await find('berg mallorca'), ['/fornalutx/']);
  assert.deepEqual(await find('wandelen tenerife'), ['/taborno/']);
  assert.deepEqual(await find('r taborno'), ['/taborno/']);
  assert.deepEqual(await find('s taborno'), []);
  assert.deepEqual(await find('ietsdatnietbestaat'), []);
});

test('splits document chunks and rejects duplicate URLs', () => {
  const many = Array.from({ length: SEARCH_DOCUMENTS_PER_CHUNK + 1 }, (_, id) =>
    source(`/place-${id}/`, `Place ${id}`, 'Description'));
  const chunks = createSearchIndex(many).documents;
  assert.deepEqual(chunks.map((chunk) => chunk.length), [SEARCH_DOCUMENTS_PER_CHUNK, 1]);
  assert.throws(() => createSearchIndex([sources[0], sources[0]]), /Duplicate search URL/);
});

test('propagates chunk failures instead of returning incomplete results', async () => {
  await assert.rejects(() => find('soller', async () => { throw new Error('Network failed'); }), /Network failed/);
});
