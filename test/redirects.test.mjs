import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apacheRedirects } from '../src/lib/redirects.ts';

test('Apache redirects match decoded old paths and preserve encoded destinations', () => {
  const rules = apacheRedirects([
    { from: '/spanje/canarische%20eilanden/tenerife/verblijftips/', to: '/collecties/overnachten/' },
    { from: '/belgië/a.b/', to: '/nieuw/één/' },
  ], ['/collecties/overnachten/', '/nieuw/één/']);
  assert.match(rules, /canarische eilanden/);
  assert.ok(rules.includes('/nieuw/%C3%A9%C3%A9n/ [R=301,L,NE]'));
  const patterns = [...rules.matchAll(/RewriteRule "([^"]+)"/g)].map((match) => new RegExp(match[1]));
  for (const suffix of ['', '/', '/index.html']) assert.ok(patterns[0].test(`spanje/canarische eilanden/tenerife/verblijftips${suffix}`));
  assert.ok(patterns[1].test('belgië/a.b/'));
  assert.ok(!patterns[1].test('belgië/axb/'));
  assert.ok(!patterns[0].test('spanje/canarische eilanden/tenerife/verblijftips/extra'));
});

test('rejects missing targets, retained sources, duplicates and unsafe paths', () => {
  assert.throws(() => apacheRedirects([{ from: '/old/', to: '/missing/' }], ['/new/']), /not published/);
  assert.throws(() => apacheRedirects([{ from: '/old/', to: '/new/' }], ['/old/', '/new/']), /still published/);
  assert.throws(() => apacheRedirects([{ from: '/old/', to: '/new/' }, { from: '/old', to: '/new/' }], ['/new/']), /Duplicate/);
  for (const from of ['//example.com/old', '/old#part', '/old?query', '/old/../other', '/old%2fother', '/old"\nRewriteRule']) {
    assert.throws(() => apacheRedirects([{ from, to: '/new/' }], ['/new/']), /Invalid redirect path/);
  }
});
