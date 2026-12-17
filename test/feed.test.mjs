import assert from 'node:assert/strict';
import { test } from 'node:test';
import { xml2js } from 'xml-js';
import { travelStoriesFeed } from '../src/lib/feed.ts';

const origin = new URL('https://example.com');
const guide = (data) => ({ data: { locale: 'nl', title: 'Title', description: 'Description', path: 'story', date: '2024-01-01', ...data } });
const parse = (xml) => xml2js(xml, { compact: true }).rss;

test('escapes text and URLs, preserves legacy IDs and excludes other locales', async () => {
  const feed = parse(await travelStoriesFeed([
    guide({ title: 'A & B < C ]]> D', description: 'A <place> & more', path: 'belgië/a & b' }),
    guide({ locale: 'en', path: 'english' }),
  ], origin));
  assert.equal(feed._attributes.version, '2.0');
  assert.equal(feed.channel.language._text, 'nl-BE');
  assert.equal(feed.channel.item.title._text, 'A & B < C ]]> D');
  assert.equal(feed.channel.item.description._text, 'A <place> & more');
  assert.equal(feed.channel.item.guid._text, 'https://example.com/belgi%C3%AB/a%20&%20b');
  assert.equal(feed.channel.item.guid._attributes.isPermaLink, 'false');
  assert.equal(feed.channel.item.link._text, 'https://example.com/belgi%C3%AB/a%20&%20b/');
  assert.equal(new Date(feed.channel.item.pubDate._text).toISOString(), '2024-01-01T00:00:00.000Z');
});

test('accepts empty feeds and rejects invalid publication dates and XML characters', async () => {
  const feed = parse(await travelStoriesFeed([], origin));
  assert.equal(feed.channel.item, undefined);
  for (const date of ['2024-02-30', '2024-13-01', 'not-a-date']) {
    await assert.rejects(travelStoriesFeed([guide({ date })], origin), /Invalid guide publication date/);
  }
  await assert.rejects(travelStoriesFeed([guide({ title: 'bad\u0001text' })], origin), /invalid XML character/);
});

test('includes Media RSS images only for stories with covers', async () => {
  const image = 'https://img.vakantievibes.be/cover.jpg?width=600&quality=80';
  const xml = await travelStoriesFeed([
    guide({ path: 'without-image', date: '2024-01-01' }),
    guide({ path: 'with-image', date: '2024-02-01', image }),
  ], origin);
  const feed = parse(xml);
  const entries = feed.channel.item;
  assert.equal(feed._attributes['xmlns:media'], 'http://search.yahoo.com/mrss/');
  assert.equal(entries[0]['media:thumbnail']._attributes.url, image);
  assert.equal(entries[0]['media:content']._attributes.url, image);
  assert.equal(entries[1]['media:content'], undefined);
});

test('a collection replacement keeps its feed ID but links to the new URL', async () => {
  const feed = parse(await travelStoriesFeed([guide({ path: 'collecties/overnachten', legacyPaths: ['spanje/verblijftips'] })], origin));
  assert.equal(feed.channel.item.guid._text, 'https://example.com/spanje/verblijftips');
  assert.equal(feed.channel.item.link._text, 'https://example.com/collecties/overnachten/');
});
