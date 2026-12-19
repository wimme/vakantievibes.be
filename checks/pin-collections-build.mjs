import assert from 'node:assert/strict';
import { globSync, readFileSync, existsSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';
import { apacheRedirects } from '../src/lib/redirects.ts';
import { isDraftContentPath } from '../src/lib/publication.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const content = `${root}src/content/`;
const read = (path) => readFileSync(path, 'utf8');
const json = (path) => JSON.parse(read(path));
const markdown = (file) => {
  const raw = read(file);
  const match = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  assert.ok(match, `Missing frontmatter: ${file}`);
  return { data: yaml.load(match[1]), body: match[2] };
};
const included = (file) => process.env.SITE_INCLUDE_DRAFTS === '1' || !isDraftContentPath(file);
const texts = globSync('place-texts/**/*.md', { cwd: content }).filter(included).map((file) => markdown(content + file));
const places = new Map(globSync('places/**/*.json', { cwd: content }).filter(included).map((file) => [file.split('/').at(-1).replace('.json', ''), json(content + file)]));
const guides = globSync('guides/**/*.md', { cwd: content }).filter(included).map((file) => ({ file, ...markdown(content + file) }));
const escapeHtml = (value) => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;');

test('photo-free pins render without broken images, and hotel links retain their affiliate status', () => {
  assert.ok(texts.some(({ data }) => !places.get(data.placeId).photos.length));
  for (const { data } of texts) {
    const place = places.get(data.placeId);
    const html = read(`${root}dist/ontdek/${data.slug}/index.html`);
    assert.doesNotMatch(html, /(?:src|alt)="(?:undefined|null)"/);
    if (!place.photos.length) {
      assert.match(html, /class="place-hero place-hero-without-photo"/);
      assert.doesNotMatch(html, /class="photo-gallery"/);
      const match = html.match(/data-place="([^"]+)"/);
      if (match) {
        assert.ok(!JSON.parse(match[1].replaceAll('&quot;', '"').replaceAll('&amp;', '&')).image);
      } else {
        const tileRoot = `${root}dist/map-data/nl/place-${data.placeId}/`;
        const markers = globSync('20/**/*.json', { cwd: tileRoot }).flatMap((file) =>
          json(tileRoot + file).groups.all.flatMap((group) => group.members ?? (group.place ? [group.place] : [])),
        );
        const marker = markers.find(({ url }) => url === `/ontdek/${data.slug}/`);
        assert.ok(marker, `Missing map marker: ${data.placeId}`);
        assert.ok(!marker.image);
      }
    }
    if (place.type === 'accommodation') {
      assert.doesNotMatch(html, /class="sidebar-card accommodation-collection"/, `Unexpected accommodation collection link: ${data.slug}`);
      const hero = html.match(/<div class="shell place-hero-content"[^>]*>([\s\S]*?)<\/div>/)?.[1];
      assert.ok(hero);
      assert.doesNotMatch(hero, /<p>/, `Hotel description repeated in hero: ${data.slug}`);
      assert.ok(html.includes(`name="description" content="${escapeHtml(data.description)}"`), `Missing SEO description: ${data.slug}`);
      const body = html.match(/<article class="prose"[^>]*>([\s\S]*?)<\/article>/)?.[1];
      assert.ok(body?.includes('<p>'), `Missing accommodation details: ${data.slug}`);
      if (['viva-golf', 'bahia-principe-fantasia'].includes(data.placeId)) {
        assert.equal((hero + body).split(escapeHtml(data.description)).length - 1, 1, `Accommodation summary should appear once: ${data.slug}`);
      }
      const booking = html.match(/<section class="sidebar-card accommodation-booking">([\s\S]*?)<\/section>/)?.[1];
      assert.ok(booking, `Missing hotel booking section: ${data.slug}`);
      assert.ok(data.bookingLinks?.length, `Missing localized booking links: ${data.placeId}`);
      for (const link of data.bookingLinks) {
        assert.ok(booking.includes(`href="${escapeHtml(link.href)}"${link.affiliate ? ' rel="nofollow sponsored"' : ''}`));
      }
      if (data.placeId === 'masca') assert.ok(html.includes(`<p>${escapeHtml(data.description)}</p>`), 'Regular pin hero summary should remain visible');
      if (data.bookingLinks.every(({ affiliate }) => !affiliate)) assert.doesNotMatch(booking, /affiliatelinks|sponsored/);
    }
  }
});

test('collections render each grouped pin once, preserve fragments and use their own map tiles', () => {
  for (const guide of guides.filter(({ data }) => data.kind === 'collection')) {
    const html = read(`${root}dist/${guide.data.path}/index.html`);
    const scope = `collection-${guide.file.replace(/^guides\/nl\/|\.md$/g, '').replaceAll('/', '-')}`;
    assert.ok(existsSync(`${root}dist/map-data/nl/${scope}/0/0/0.json`));
    const tile = json(`${root}dist/map-data/nl/${scope}/0/0/0.json`);
    assert.equal(tile.groups.all.reduce((total, group) => total + group.count, 0), guide.data.groups.reduce((total, group) => total + group.places.length, 0), `Collection map count mismatch: ${guide.data.path}`);
    assert.match(html, /<details>\s*<summary>/);
    if (guide.data.travelInfo) {
      assert.match(html, /class="content-layout">\s*<div class="prose guide-prose"[^>]*>[\s\S]*class="collection-groups"[\s\S]*<\/div>\s*<aside class="page-sidebar">/);
    } else {
      assert.doesNotMatch(html, /class="page-sidebar"/);
    }
    if (guide.data.groups.every(({ places: entries }) => entries.every(({ placeId }) => places.get(placeId).type === 'accommodation'))) {
      assert.doesNotMatch(html, /class="sidebar-card accommodation-collection"/, `Unexpected accommodation collection link: ${guide.data.path}`);
    }
    for (const group of guide.data.groups) {
      assert.ok(html.includes(`id="${group.id}"`));
      if (group.anchor) assert.ok(html.includes(`id="${group.anchor}"`));
      for (const item of group.places) {
        const text = texts.find(({ data }) => data.placeId === item.placeId && data.locale === guide.data.locale);
        assert.ok(text);
        assert.equal(html.split(`data-place-url="/ontdek/${text.data.slug}/"`).length - 1, 1);
        if (item.anchor) assert.ok(html.includes(`id="${item.anchor}"`));
        assert.ok(!guide.body.includes(text.body.trim()), `Hotel details duplicated in collection: ${item.placeId}`);
      }
    }
  }
});

test('parent places display their localized children and a map scoped to those places', () => {
  const children = [...places.entries()].filter(([, place]) => place.parentPlaceIds?.includes('la-orotava'));
  assert.equal(children.length, 9);
  const html = read(`${root}dist/ontdek/la-orotava/index.html`);
  assert.match(html, /Ontdek plekken in en rond La Orotava/);
  assert.match(html, /data-scope="place-la-orotava"/);
  const cards = html.match(/<section class="shell places place-children">([\s\S]*?)<\/section>/)?.[1];
  assert.ok(cards);
  const tile = json(`${root}dist/map-data/nl/place-la-orotava/0/0/0.json`);
  assert.equal(tile.groups.all.reduce((total, group) => total + group.count, 0), children.length + 1);
  for (const [id] of children) {
    const text = texts.find(({ data }) => data.placeId === id && data.locale === 'nl');
    assert.ok(text);
    assert.equal(cards.split(`data-place-url="/ontdek/${text.data.slug}/"`).length - 1, 1);
    const childHtml = read(`${root}dist/ontdek/${text.data.slug}/index.html`);
    assert.match(childHtml, /<a href="\/ontdek\/la-orotava\/">La Orotava<\/a>/);
  }
  const unrelated = read(`${root}dist/ontdek/ayuntamiento-de-la-orotava/index.html`);
  assert.doesNotMatch(unrelated, /class="shell places place-children"/);
  assert.doesNotMatch(unrelated, /data-scope="place-la-orotava"/);
});

test('location sidebars show associated areas without implying municipal boundaries', () => {
  const sidebar = (slug) => {
    const html = read(`${root}dist/ontdek/${slug}/index.html`);
    const location = html.match(/<section id="location" class="sidebar-card location">([\s\S]*?)<\/section>/)?.[1];
    assert.ok(location, `Missing location for ${slug}`);
    return location;
  };
  const townHall = sidebar('ayuntamiento-de-la-orotava');
  assert.match(townHall, /In en rond\s*<a href="\/ontdek\/la-orotava\/">La Orotava<\/a>\s*·\s*Tenerife/);
  const beach = sidebar('playa-el-bollullo');
  assert.match(beach, /In en rond\s*<a href="\/ontdek\/puerto-de-la-cruz\/">Puerto de la Cruz<\/a>\s+en\s+<a href="\/ontdek\/la-orotava\/">La Orotava<\/a>\s*·\s*Tenerife/);
  const hotel = sidebar('viva-golf');
  assert.match(hotel, /In en rond\s*<a href="\/ontdek\/port-de-alcudia\/">Port de Alcúdia<\/a>\s*·\s*Mallorca/);
  const town = sidebar('la-orotava');
  assert.match(town, /<p>\s*Tenerife\s*<\/p>/);
  assert.doesNotMatch(town, /In en rond/);
});

test('La Orotava gallery does not repeat photos used on its place cards', () => {
  const html = read(`${root}dist/ontdek/la-orotava/index.html`);
  const gallery = html.match(/<section class="photo-gallery"[\s\S]*?<\/section>/)?.[0];
  const cards = html.match(/<section class="shell places place-children">[\s\S]*?<\/section>/)?.[0];
  assert.ok(gallery && cards);
  const sources = (section) => [...section.matchAll(/<img[^>]* src="(https:\/\/img\.vakantievibes\.be\/[^"]+)"/g)]
    .map(([, src]) => new URL(src.replaceAll('&amp;', '&')).pathname);
  const galleryPhotos = sources(gallery);
  const cardPhotos = sources(cards);
  assert.ok(galleryPhotos.length && cardPhotos.length);
  assert.deepEqual(galleryPhotos.filter((photo) => cardPhotos.includes(photo)), []);
});

test('shared places and nested descendants appear once on each relevant town page and map', () => {
  const findText = (id) => {
    const entry = texts.find(({ data }) => data.placeId === id && data.locale === 'nl');
    assert.ok(entry, `Missing text for ${id}`);
    return entry.data;
  };
  for (const [parentId, childId] of [
    ['la-orotava', 'playa-el-bollullo'], ['puerto-de-la-cruz', 'playa-el-bollullo'],
    ['arta', 'cuevas-d-arta'], ['capdepera', 'cuevas-d-arta'],
    ['alcudia', 'viva-golf'], ['port-de-alcudia', 'viva-golf'],
    ['el-duque', 'playa-del-duque'], ['costa-adeje', 'playa-del-duque'],
    ['la-caleta', 'playa-de-la-enramada'],
    ['playa-de-las-americas', 'playa-de-las-vistas'], ['los-cristianos', 'playa-de-las-vistas'],
  ]) {
    const parent = findText(parentId);
    const child = findText(childId);
    const html = read(`${root}dist/ontdek/${parent.slug}/index.html`);
    const cards = html.match(/<section class="shell places place-children">([\s\S]*?)<\/section>/)?.[1];
    assert.ok(cards, `Missing cards for ${parentId}`);
    assert.equal(cards.split(`data-place-url="/ontdek/${child.slug}/"`).length - 1, 1, `${childId} on ${parentId}`);
    assert.ok(html.includes(`data-scope="place-${parentId}"`));
    const tileRoot = `${root}dist/map-data/nl/place-${parentId}/`;
    const markers = globSync('20/**/*.json', { cwd: tileRoot }).flatMap((file) =>
      json(tileRoot + file).groups.all.flatMap((group) => group.members ?? (group.place ? [group.place] : [])),
    );
    assert.equal(markers.filter(({ url }) => url === `/ontdek/${child.slug}/`).length, 1, `${childId} on ${parentId} map`);
  }
  for (const [childId, parentIds] of [
    ['playa-el-bollullo', ['la-orotava', 'puerto-de-la-cruz']],
    ['cuevas-d-arta', ['arta', 'capdepera']],
    ['playa-de-las-vistas', ['playa-de-las-americas', 'los-cristianos']],
  ]) {
    const html = read(`${root}dist/ontdek/${findText(childId).slug}/index.html`);
    for (const parentId of parentIds) {
      const parent = findText(parentId);
      assert.ok(html.includes(`<a href="/ontdek/${parent.slug}/">${escapeHtml(parent.title)}</a>`));
    }
  }
});

test('Teide collection preserves the licensed caldera photo attribution', () => {
  const html = read(`${root}dist/collecties/nationaal-park-teide/index.html`);
  assert.match(html, /CC BY-SA 3\.0/);
  assert.match(html, /href="https:\/\/creativecommons.org\/licenses\/by-sa\/3.0\/"/);
  assert.match(html, /href="https:\/\/delso.photo\/"/);
  assert.match(html, /href="https:\/\/commons.wikimedia.org\/wiki\/File:Caldera_de_las_Ca/);
});

test('destination pages feature guides before pins and photo-free cards keep their image placeholders', () => {
  for (const path of ['bestemming/spanje/canarische-eilanden/tenerife', 'bestemming/spanje/balearen/mallorca']) {
    const html = read(`${root}dist/${path}/index.html`);
    const guidesAt = html.indexOf('class="shell places destination-guides"');
    const cardsAt = html.indexOf('data-place-url=');
    assert.ok(guidesAt >= 0 && guidesAt < cardsAt, `Guides should precede pins on ${path}`);
    assert.match(html, /class="card-image-placeholder" aria-hidden="true"/);
    assert.doesNotMatch(html, /src="(?:undefined|null|)"/);
  }
  const html = read(`${root}dist/collecties/noordwest-tenerife/index.html`);
  assert.equal((html.match(/class="card-image-placeholder"/g) ?? []).length, 6);
});

test('build includes validated Apache redirects without publishing the replaced article URLs', () => {
  const redirects = guides.flatMap(({ data }) => (data.legacyPaths ?? []).map((from) => ({ from: `/${from}/`, to: `/${data.path}/` })));
  assert.ok(redirects.length);
  const pagePaths = globSync('**/index.html', { cwd: `${root}dist` }).map((file) => `/${file.replace(/index\.html$/, '')}`);
  const htaccess = read(`${root}dist/.htaccess`);
  for (const rule of apacheRedirects(redirects, pagePaths).split('\n')) assert.ok(htaccess.includes(rule));
  for (const { from, to } of redirects) {
    assert.ok(!existsSync(`${root}dist${decodeURI(from)}index.html`), `Old article still published: ${from}`);
    assert.ok(existsSync(`${root}dist${decodeURI(to)}index.html`));
  }
  const existing = read(`${root}.htaccess`);
  assert.equal(htaccess.replace(/  # Generated new-site redirects[\s\S]*?(?=  # Redirect old urls:)/, ''), existing);
});

test('verification files are included unchanged in the build', () => {
  for (const file of ['BingSiteAuth.xml', 'googlef094e9a083a9b1fe.html', 'tradetracker92e82187157d0086.html']) {
    assert.equal(read(`${root}dist/${file}`), read(`${root}public/${file}`), `Missing or changed verification file: ${file}`);
  }
});
