import assert from 'node:assert/strict';
import { test } from 'node:test';
import { breadcrumbSchema, pageSchema, serializeSchema } from '../src/lib/seo.ts';

const page = {
  url: new URL('https://vakantievibes.be/reisverhalen/voorbeeld/'),
  title: 'Reisverhaal',
  description: 'Een persoonlijke reiservaring.',
  language: 'nl-BE',
  image: { src: 'https://img.vakantievibes.be/photo.jpg?w=1200', alt: 'Landschap' },
};

test('stories use their publication date without inventing a modification date', () => {
  const graph = pageSchema({ ...page, article: { datePublished: '2026-02-28' } });
  const article = graph['@graph'].find((node) => node['@type'] === 'BlogPosting');
  const webpage = graph['@graph'].find((node) => node['@type'] === 'WebPage');
  assert.equal(article.datePublished, '2026-02-28');
  assert.equal(article.dateModified, undefined);
  assert.equal(article.mainEntityOfPage['@id'], webpage['@id']);
  assert.equal(webpage.mainEntity['@id'], article['@id']);
});

test('collections and places are not presented as blog posts or rated businesses', () => {
  const collection = pageSchema({ ...page, collection: true })['@graph'];
  assert.ok(collection.some((node) => node['@type'] === 'CollectionPage'));
  assert.ok(!collection.some((node) => node['@type'] === 'BlogPosting'));
  const nodes = pageSchema({ ...page, place: { latitude: 28.3, longitude: -16.8 } })['@graph'];
  const place = nodes.find((node) => node['@type'] === 'WebPage').mainEntity;
  assert.equal(place['@type'], 'Place');
  assert.deepEqual(place.geo, { '@type': 'GeoCoordinates', latitude: 28.3, longitude: -16.8 });
  assert.equal(place.aggregateRating, undefined);
});

test('breadcrumbs resolve visible ancestors against the canonical origin', () => {
  const schema = breadcrumbSchema([{ label: 'Home', href: '/' }, { label: 'Spanje', href: '/bestemming/spanje/' }], page.title, page.url);
  assert.deepEqual(schema.itemListElement.map(({ position, item }) => [position, item]), [
    [1, 'https://vakantievibes.be/'],
    [2, 'https://vakantievibes.be/bestemming/spanje/'],
    [3, page.url.href],
  ]);
});

test('JSON-LD cannot close its script element through content text', () => {
  const title = '</script><script>alert("test")</script> & vakantie';
  const schema = pageSchema({ ...page, title });
  const serialized = serializeSchema(schema);
  assert.ok(!serialized.includes('<'));
  assert.deepEqual(JSON.parse(serialized), schema);
});
