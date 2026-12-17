import assert from 'node:assert/strict';
import { test } from 'node:test';
import { externalEmbeds } from '../src/lib/external-embeds.mjs';

const labels = { description: 'Information', privacy: 'Privacy', link: 'Open route', load: 'Load' };

test('makes AllTrails widgets inert while retaining a direct route link', () => {
  const tree = { type: 'root', children: [{ type: 'html', value: '<iframe class="alltrails" src="https://www.alltrails.com/widget/trail/spain/test?u=m&sh=abc" title="Test"></iframe>' }] };
  externalEmbeds(labels)(tree);
  const html = tree.children[0].value;
  assert.match(html, /data-src="https:\/\/www\.alltrails\.com\/widget\/trail\/spain\/test\?u=m&amp;sh=abc" hidden/);
  assert.match(html, /href="https:\/\/www\.alltrails\.com\/trail\/spain\/test\?u=m&amp;sh=abc"/);
  assert.match(html, /data-trail-consent>.*Information.*Open route.*data-trail-load hidden.*<\/button><\/div><iframe/);
  assert.match(html, /data-trail-load hidden/);
  assert.doesNotMatch(html, /data-trail-close/);
});

test('rejects invalid and unrecognised AllTrails embeds', () => {
  for (const html of [
    '<iframe class="alltrails" src="https://example.com/widget/trail/test"></iframe>',
    '<iframe class="alltrails"></iframe>',
    '<iframe src="https://www.alltrails.com/widget/trail/test"></iframe>',
  ]) {
    assert.throws(() => externalEmbeds(labels)({ type: 'root', children: [{ type: 'html', value: html }] }));
  }
});
