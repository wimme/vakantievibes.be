import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { xml2js } from 'xml-js';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const origin = new URL(process.env.SITE_URL ?? 'https://vakantievibes.be').origin;

test('404 page is usable, excluded from indexing and configured for Apache', () => {
  const html = readFileSync(join(dist, '404.html'), 'utf8');
  assert.match(html, /Pagina niet gevonden/);
  assert.match(html, /href="\/"/);
  assert.match(html, /<meta name="robots" content="noindex,\s*nofollow"/);
  assert.match(readFileSync(join(dist, '.htaccess'), 'utf8'), /ErrorDocument 404 \/404\.html/);
});

test('sitemap lists exactly the generated HTML pages at the configured origin', () => {
  const xml = readFileSync(join(dist, 'sitemap.xml'), 'utf8');
  assert.equal(xml, readFileSync(join(dist, 'sitemap-index.xml'), 'utf8'));
  const index = xml2js(xml, { compact: true }).sitemapindex;
  assert.equal(index._attributes.xmlns, 'http://www.sitemaps.org/schemas/sitemap/0.9');
  const sitemapUrls = [index.sitemap].flat().map(({ loc }) => new URL(loc._text));
  assert.ok(sitemapUrls.length > 0);
  const actual = sitemapUrls.flatMap((url) => {
    assert.equal(url.origin, origin);
    assert.match(url.pathname, /^\/sitemap-\d+\.xml$/);
    const sitemap = xml2js(readFileSync(join(dist, url.pathname), 'utf8'), { compact: true }).urlset;
    assert.equal(sitemap._attributes.xmlns, 'http://www.sitemaps.org/schemas/sitemap/0.9');
    return [sitemap.url].flat().map(({ loc }) => loc._text);
  }).sort();
  const expected = globSync('**/index.html', { cwd: dist })
    .map((file) => new URL(encodeURI(`/${file.replace(/index\.html$/, '')}`), origin).href)
    .sort();
  assert.ok(expected.length > 0);
  assert.deepEqual(actual, expected);
  assert.ok(readFileSync(join(dist, 'robots.txt'), 'utf8').includes(`Sitemap: ${origin}/sitemap.xml\n`));
});

test('normal pages are indexable only in release builds', () => {
  const release = process.env.SITE_RELEASE === '1';
  for (const file of globSync('**/index.html', { cwd: dist })) {
    const html = readFileSync(join(dist, file), 'utf8');
    const noindex = /<meta name="robots" content="noindex,\s*nofollow"/.test(html);
    assert.equal(noindex, !release, `Unexpected indexing state in ${file}`);
  }
});

test('robots excludes the backend and selected crawlers without blocking general crawling or removing the sitemap', () => {
  const robots = readFileSync(join(dist, 'robots.txt'), 'utf8');
  const groups = robots.trim().split(/\n\s*\n/);
  assert.ok(groups.includes(`User-agent: *\nAllow: /\nDisallow: /system/\nSitemap: ${origin}/sitemap.xml`));
  for (const agent of ['MJ12bot', 'Exabot', 'proximic']) {
    assert.ok(groups.includes(`User-agent: ${agent}\nDisallow: /`), `Missing crawl restriction for ${agent}`);
  }
});
