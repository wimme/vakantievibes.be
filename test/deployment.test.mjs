import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { checkDeployment } from '../scripts/check-deployment.mjs';

function setup(t, overrides = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'vakantievibes-deployment-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const files = {
    'index.html': '<link rel="canonical" href="https://vakantievibes.be/"><h1>Home</h1>',
    'robots.txt': 'Sitemap: https://vakantievibes.be/sitemap.xml\n',
    'sitemap.xml': '<sitemapindex/>',
    'feed.xml': '<rss/>',
    'search-data/nl/manifest.json': '{"version":"new"}',
    '404.html': '<h1>Pagina niet gevonden</h1>',
    '_astro/main.AbCd1234.js': 'console.log("release")',
    '_astro/main.AbCd1234.css': 'body { color: black; }',
  };
  for (const [file, body] of Object.entries(files)) {
    mkdirSync(dirname(join(directory, file)), { recursive: true });
    writeFileSync(join(directory, file), body);
  }
  const requests = [];
  const securityHeaders = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
    'Content-Security-Policy': "default-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'; object-src 'none'",
  };
  const fetcher = async (url, options) => {
    assert.ok(['https://vakantievibes.be', 'http://vakantievibes.be', 'http://www.vakantievibes.be', 'https://www.vakantievibes.be'].includes(url.origin));
    assert.equal(options.method, 'GET');
    assert.equal(options.redirect, 'manual');
    requests.push(url.pathname);
    if (overrides[url.pathname]) return overrides[url.pathname](options);
    if (url.origin !== 'https://vakantievibes.be') {
      return new Response(null, { status: 301, headers: {
        ...securityHeaders,
        location: new URL(`${url.pathname}${url.search}`, 'https://vakantievibes.be').href,
      } });
    }
    if (url.pathname === '/system/captcha.php') {
      return new Response(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), { headers: { ...securityHeaders, 'Content-Type': 'image/png' } });
    }
    if (url.pathname === '/bestemming/belgi%C3%AB/' || url.pathname === '/feed/') {
      const location = url.pathname === '/feed/' ? '/feed.xml' : 'https://vakantievibes.be/bestemming/belgie/';
      return new Response(null, { status: 301, headers: { ...securityHeaders, location } });
    }
    if (url.pathname === '/__deployment-check-not-found__/') {
      return new Response(files['404.html'], { status: 404, headers: securityHeaders });
    }
    const body = files[url.pathname === '/' ? 'index.html' : url.pathname.slice(1)];
    assert.notEqual(body, undefined, `Unexpected request: ${url.pathname}`);
    const immutable = url.pathname.startsWith('/_astro/');
    const headers = { ...securityHeaders, 'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache' };
    if (immutable) headers.ETag = '"release"';
    if (immutable && options.headers?.['If-None-Match'] === '"release"') {
      return new Response(null, { status: 304, headers });
    }
    return new Response(body, { headers });
  };
  return { directory, fetcher, requests, files };
}

test('deployment checks verify the artifact and contact proxy using GET only', async (t) => {
  const { directory, fetcher, requests } = setup(t);
  await checkDeployment(directory, fetcher);
  assert.ok(requests.includes('/_astro/main.AbCd1234.js'));
  assert.ok(requests.includes('/search-data/nl/manifest.json'));
  assert.ok(requests.includes('/system/captcha.php'));
});

test('deployment checks reject stale content, unsafe caching and missing assets', async (t) => {
  const cases = [
    ['/', () => new Response('Old release'), /deployed content differs/],
    ['/robots.txt', () => new Response('Sitemap: https://vakantievibes.be/sitemap.xml\n', { headers: { 'Cache-Control': 'max-age=1209600' } }), /must be revalidated/],
    ['/_astro/main.AbCd1234.js', () => new Response('Missing', { status: 404 }), /expected HTTP 200/],
    ['/_astro/main.AbCd1234.js', () => new Response('console.log("release")', { headers: { 'Cache-Control': 'no-cache' } }), /missing immutable asset caching/],
    ['/_astro/main.AbCd1234.js', (options) => options.headers?.['If-None-Match']
      ? new Response(null, { status: 304, headers: { 'Cache-Control': 'no-cache' } })
      : new Response('console.log("release")', { headers: { ETag: '"release"', 'Cache-Control': 'public, max-age=31536000, immutable' } }), /missing immutable asset caching/],
  ];
  for (const [path, response, error] of cases) {
    const { directory, fetcher } = setup(t, { [path]: response });
    await assert.rejects(checkDeployment(directory, fetcher), error);
  }
});

test('deployment checks reject broken redirects, soft 404s and invalid CAPTCHA responses', async (t) => {
  const cases = [
    ['/feed/', () => new Response(null, { status: 301, headers: { location: '/wrong/' } }), /incorrect redirect target/],
    ['/__deployment-check-not-found__/', () => new Response('Not found'), /must return HTTP 404/],
    ['/system/captcha.php', () => new Response('Proxy error', { status: 500 }), /CAPTCHA proxy must return HTTP 200/],
    ['/system/captcha.php', () => new Response('<html>Error</html>', { headers: { 'Content-Type': 'image/png' } }), /response is not a PNG/],
  ];
  for (const [path, response, error] of cases) {
    const { directory, fetcher } = setup(t, { [path]: response });
    await assert.rejects(checkDeployment(directory, fetcher), error);
  }
});

test('deployment checks refuse preview artifacts before making requests', async (t) => {
  const { directory, fetcher, requests, files } = setup(t);
  writeFileSync(join(directory, 'index.html'), `${files['index.html']}<meta name="robots" content="noindex, nofollow">`);
  await assert.rejects(checkDeployment(directory, fetcher), /Only an indexable release artifact/);
  assert.equal(requests.length, 0);
});

test('deployment checks reject missing protection on success, redirect, error and proxied responses', async (t) => {
  for (const path of ['/', '/feed/', '/__deployment-check-not-found__/', '/system/captcha.php']) {
    const { directory, fetcher } = setup(t);
    await assert.rejects(checkDeployment(directory, async (url, options) => {
      const response = await fetcher(url, options);
      if (url.pathname === path) response.headers.delete('X-Content-Type-Options');
      return response;
    }), /missing MIME-sniffing protection/);
  }
});

test('deployment checks reject weakened CSP and duplicate upstream security policies', async (t) => {
  for (const policy of [
    "default-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'; object-src 'self'",
    "default-src 'none', default-src 'none'",
    "default-src 'none'; object-src 'self'; object-src 'none'",
  ]) {
    const { directory, fetcher } = setup(t);
    await assert.rejects(checkDeployment(directory, async (url, options) => {
      const response = await fetcher(url, options);
      if (url.pathname === '/') response.headers.set('Content-Security-Policy', policy);
      return response;
    }), /incorrect CSP directive|duplicate Content Security Policy|duplicate CSP directive/);
  }
});

test('deployment checks reject a www redirect that reflects the original host', async (t) => {
  const { directory, fetcher } = setup(t);
  await assert.rejects(checkDeployment(directory, async (url, options) => {
    const response = await fetcher(url, options);
    if (url.origin === 'https://www.vakantievibes.be') response.headers.set('Location', url.href);
    return response;
  }), /incorrect redirect target/);
});
