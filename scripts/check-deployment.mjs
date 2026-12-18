import assert from 'node:assert/strict';
import { globSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const origin = 'https://vakantievibes.be';
const cacheDirectives = (response) => (response.headers.get('cache-control') ?? '').toLowerCase().split(',').map((value) => value.trim());

function checkImmutableCache(response, path) {
  const cache = cacheDirectives(response);
  assert.ok(cache.includes('immutable') && cache.includes('max-age=31536000'), `${path}: missing immutable asset caching.`);
}

function checkSecurityHeaders(response, path) {
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff', `${path}: missing MIME-sniffing protection.`);
  assert.equal(response.headers.get('referrer-policy'), 'strict-origin-when-cross-origin', `${path}: incorrect referrer policy.`);
  assert.match(response.headers.get('strict-transport-security') ?? '', /^max-age=31536000;\s*includeSubDomains;\s*preload$/i, `${path}: missing or duplicate HSTS policy.`);
  const policy = response.headers.get('content-security-policy') ?? '';
  assert.ok(policy && !policy.includes(','), `${path}: missing or duplicate Content Security Policy.`);
  const directives = new Map();
  for (const directive of policy.split(';').filter((value) => value.trim())) {
    const [name, ...values] = directive.trim().split(/\s+/);
    const key = name.toLowerCase();
    assert.ok(!directives.has(key), `${path}: duplicate CSP directive "${key}".`);
    directives.set(key, values.join(' '));
  }
  for (const [name, value] of [
    ['default-src', "'none'"], ['base-uri', "'self'"], ['form-action', "'self'"],
    ['frame-ancestors', "'self'"], ['object-src', "'none'"],
  ]) {
    assert.equal(directives.get(name), value, `${path}: incorrect CSP directive "${name}".`);
  }
}

export async function checkDeployment(directory, fetcher = fetch) {
  const files = [
    'index.html', 'robots.txt', 'sitemap.xml', 'feed.xml', 'search-data/nl/manifest.json',
    ...globSync('_astro/**/*', { cwd: directory }).filter((file) => statSync(join(directory, file)).isFile()),
  ];
  const expected = new Map(files.map((file) => [file, readFileSync(join(directory, file))]));
  const home = expected.get('index.html').toString();
  assert.match(home, /<link rel="canonical" href="https:\/\/vakantievibes\.be\/"/, 'The artifact must use the production canonical URL.');
  assert.doesNotMatch(home, /<meta name="robots" content="[^"]*noindex/, 'Only an indexable release artifact can be checked.');
  const notFound = readFileSync(join(directory, '404.html'));
  const request = (path, headers) => fetcher(new URL(path, origin), {
    method: 'GET',
    headers,
    redirect: 'manual',
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  });

  for (const [file, contents] of expected) {
    const path = file === 'index.html' ? '/' : `/${file.replaceAll('\\', '/')}`;
    const response = await request(path);
    assert.equal(response.status, 200, `${path}: expected HTTP 200.`);
    const actual = Buffer.from(await response.arrayBuffer());
    assert.ok(actual.equals(contents), `${path}: deployed content differs from the release artifact.`);
    const immutable = /^\/_astro\/[^/]+\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9]+$/.test(path);
    if (immutable) {
      checkImmutableCache(response, path);
      const etag = response.headers.get('etag');
      if (etag) {
        const validated = await request(path, { 'If-None-Match': etag });
        assert.equal(validated.status, 304, `${path}: matching ETag must return HTTP 304.`);
        checkImmutableCache(validated, path);
        checkSecurityHeaders(validated, path);
        await validated.body?.cancel();
      }
    } else {
      const cache = cacheDirectives(response);
      assert.ok(cache.includes('no-cache') || cache.includes('no-store'), `${path}: mutable content must be revalidated.`);
    }
    checkSecurityHeaders(response, path);
  }

  for (const [path, target] of [
    ['http://vakantievibes.be/kaart/?deployment-check=1', '/kaart/?deployment-check=1'],
    ['http://www.vakantievibes.be/kaart/?deployment-check=1', '/kaart/?deployment-check=1'],
    ['https://www.vakantievibes.be/kaart/?deployment-check=1', '/kaart/?deployment-check=1'],
    ['/bestemming/belgi%C3%AB/', '/bestemming/belgie/'],
    ['/feed/', '/feed.xml'],
  ]) {
    const response = await request(path);
    assert.equal(response.status, 301, `${path}: expected a permanent redirect.`);
    assert.equal(new URL(response.headers.get('location') ?? '', origin).href, new URL(target, origin).href, `${path}: incorrect redirect target.`);
    checkSecurityHeaders(response, path);
    await response.body?.cancel();
  }

  const missing = await request('/__deployment-check-not-found__/');
  assert.equal(missing.status, 404, 'Missing pages must return HTTP 404.');
  assert.ok(Buffer.from(await missing.arrayBuffer()).equals(notFound), 'Apache must serve the generated 404 page.');
  checkSecurityHeaders(missing, '404');

  const captcha = await request('/system/captcha.php');
  assert.equal(captcha.status, 200, 'The contact CAPTCHA proxy must return HTTP 200.');
  assert.match(captcha.headers.get('content-type') ?? '', /^image\/png\b/i, 'The contact CAPTCHA must be a PNG.');
  assert.ok(Buffer.from(await captcha.arrayBuffer()).subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), 'The contact CAPTCHA response is not a PNG.');
  checkSecurityHeaders(captcha, '/system/captcha.php');
}

if (import.meta.main) {
  await checkDeployment(process.argv[2] ?? 'dist');
  console.log('Deployment smoke checks passed.');
}
