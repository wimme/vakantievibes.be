import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { apacheRedirects } from '../src/lib/redirects.ts';
import yaml from 'js-yaml';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const readPage = (path) => readFileSync(join(dist, path, 'index.html'), 'utf8');

test('footer links to generated local pages instead of old-site pages', () => {
  for (const path of ['', 'ontdek/masca', 'privacy']) {
    const footer = readPage(path).match(/<footer class="site-footer">([\s\S]*?)<\/footer>/)?.[1];
    assert.ok(footer, `Missing footer on ${path || '/'}`);
    const social = footer.match(/<nav class="footer-links" aria-label="Volg ons">([\s\S]*?)<\/nav>/)?.[1];
    assert.ok(social?.includes('<a href="/feed.xml">Feed</a>'), `Feed missing from Volg ons on ${path || '/'}`);
    const socialLinks = [...social.matchAll(/<a [^>]*>([^<]+)<\/a>/g)].map((match) => match[1]);
    assert.equal(socialLinks[0], 'Instagram');
    assert.equal(socialLinks.at(-1), 'Feed');
    for (const href of ['/', '/kaart/', '/bestemmingen/', '/reisverhalen/', '/zoeken/', '/uitgetest/', '/feed.xml', '/about/', '/contact/', '/privacy/', '/disclaimer/']) {
      assert.ok(footer.includes(`href="${href}"`), `Missing ${href} on ${path || '/'}`);
    }
    assert.doesNotMatch(footer, /https:\/\/vakantievibes\.be\//);
    for (const [, href] of footer.matchAll(/href="(\/[^"]*)"/g)) {
      const target = href === '/feed.xml' ? join(dist, href) : join(dist, decodeURIComponent(href), 'index.html');
      assert.ok(existsSync(target), `Broken footer link ${href}`);
    }
  }
});

test('about preserves the legacy URL and links to contact', () => {
  const about = readPage('about');
  assert.match(about, /Over ons/);
  assert.match(about, /href="\/contact\/"/);
});

test('partner page keeps legacy affiliate links and its disclosure', () => {
  const { partnerLinks: expected } = JSON.parse(readFileSync(new URL('../test/fixtures/legacy-content.json', import.meta.url), 'utf8'));
  const html = readPage('uitgetest');
  const actual = [...html.matchAll(/<a href="([^"]+)" rel="nofollow sponsored">/g)]
    .map((match) => match[1].replace(/&(?:amp|#0*38|#x0*26);/gi, '&'));
  assert.ok(expected.length > 0);
  assert.deepEqual(actual, expected);
  assert.match(html, /kleine commissie/);
  assert.match(html, /href="\/contact\/"/);
  assert.doesNotMatch(html, /\{%|\{:rel=/);
});

test('the legacy Belgian destination redirects to its new spelling', () => {
  const htaccess = readFileSync(join(dist, '.htaccess'), 'utf8');
  const rule = apacheRedirects([{ from: '/bestemming/belgië/', to: '/bestemming/belgie/' }], ['/bestemming/belgie/']);
  assert.ok(htaccess.includes(rule));
  assert.ok(existsSync(join(dist, 'bestemming/belgie/index.html')));
});

test('destination menu appears across page types and links to generated pages', () => {
  for (const path of ['', 'ontdek/masca', 'about']) {
    const header = readPage(path).match(/<header class="site-header[^"]*">([\s\S]*?)<\/header>/)?.[1];
    assert.ok(header?.includes('<details class="header-dropdown">'), `Missing menu on ${path || '/'}`);
    for (const href of ['/bestemming/belgie/', '/bestemming/frankrijk/', '/bestemming/nederland/', '/bestemming/spanje/', '/bestemming/spanje/balearen/mallorca/', '/bestemming/spanje/canarische-eilanden/tenerife/', '/bestemmingen/']) {
      assert.ok(header.includes(`href="${href}"`), `Missing destination ${href} on ${path || '/'}`);
      assert.ok(existsSync(join(dist, href, 'index.html')), `Broken destination link ${href}`);
    }
  }
});

test('contact works without a form and legal page notices match their publication status', () => {
  assert.match(readPage('contact'), /href="mailto:info@vakantievibes\.be"/);
  for (const path of ['privacy', 'disclaimer']) {
    const raw = readFileSync(new URL(`../src/content/pages/nl/${path}.md`, import.meta.url), 'utf8');
    const frontmatter = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    assert.ok(frontmatter, `Missing frontmatter in ${path}`);
    const publication = yaml.load(frontmatter[1]).publication;
    if (publication === 'draft') {
      assert.match(readPage(path), /Concept voor de ontwikkelversie/);
      assert.match(readPage(path), /vóór publicatie/);
    } else {
      assert.equal(publication, 'approved');
      assert.doesNotMatch(readPage(path), /Concept voor de ontwikkelversie/);
    }
  }
});
