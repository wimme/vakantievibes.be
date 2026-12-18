import assert from 'node:assert/strict';
import { globSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import yaml from 'js-yaml';

const content = fileURLToPath(new URL('../src/content/', import.meta.url));
const legacy = JSON.parse(readFileSync(new URL('./fixtures/legacy-content.json', import.meta.url), 'utf8')).posts;

function filesIn(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = join(directory, entry.name);
    return entry.isDirectory() ? filesIn(file) : file.endsWith('.md') ? [file] : [];
  });
}

function readMarkdown(file) {
  const raw = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const match = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  assert.ok(match, `Missing frontmatter in ${file}`);
  return { data: yaml.load(match[1]), body: match[2] };
}

test('preserves legacy articles or collection replacements and their gallery photos', () => {
  const guides = filesIn(join(content, 'guides')).map(readMarkdown);
  const legacyGuides = guides.filter((guide) => guide.data.locale === 'nl' && guide.data.source);
  const bySource = new Map(legacyGuides.map((guide) => [guide.data.source, guide]));
  assert.equal(bySource.size, legacyGuides.length, 'Duplicate guide source');

  for (const [source, original] of Object.entries(legacy)) {
    const guide = bySource.get(source);
    assert.ok(guide, `Missing guide for ${source}`);
    assert.ok(guide.data.path === original.path || guide.data.legacyPaths?.includes(original.path), `Missing route or redirect for ${source}`);
    const migrations = JSON.parse(readFileSync(join(content, 'legacy-marker-migrations.json'), 'utf8'));
    const migratedIds = new Set(migrations.filter((item) => item.source.post === source).map((item) => item.placeId));
    for (const group of guide.data.groups ?? []) for (const item of group.places) migratedIds.add(item.placeId);
    const placePhotos = [];
    function photosIn(directory) {
      for (const entry of readdirSync(directory, { withFileTypes: true })) {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) photosIn(path);
        else if (entry.name.endsWith('.json') && migratedIds.has(basename(path, '.json'))) {
          placePhotos.push(...JSON.parse(readFileSync(path, 'utf8')).photos.map((photo) => new URL(photo.url).pathname));
        }
      }
    }
    if (guide.data.kind === 'collection') photosIn(join(content, 'places'));
    for (const imagePath of original.galleryImages) {
      assert.ok(guide.body.includes(imagePath) || placePhotos.includes(imagePath), `Missing gallery image ${imagePath} in ${source}`);
    }
    assert.doesNotMatch(guide.body, /\{%|\{:[^}]*\}/, `Unconverted Jekyll markup in ${source}`);
  }
  assert.equal(legacyGuides.length, Object.keys(legacy).length, 'Unexpected guide source');
});

test('place links to legacy articles target the new local guides', () => {
  const guidePaths = new Set(filesIn(join(content, 'guides')).map((file) => readMarkdown(file).data.path));
  for (const file of filesIn(join(content, 'place-texts'))) {
    const { body } = readMarkdown(file);
    assert.doesNotMatch(body, /https:\/\/vakantievibes\.be\//, `Old-site link in ${file}`);
    assert.doesNotMatch(body, /(?:oorspronkelijke|bestaande) artikel/i, `Outdated guide description in ${file}`);
    for (const match of body.matchAll(/\]\(\/([^#)\s]+)(?:#[^)]*)?\)/g)) {
      const path = decodeURIComponent(match[1]).replace(/\/$/, '');
      if (!path.startsWith('ontdek/')) assert.ok(guidePaths.has(path), `Missing guide for ${match[0]} in ${file}`);
    }
  }
});

test('regional collections keep every source pin, walking embed and heading fragment', async () => {
  const guides = filesIn(join(content, 'guides')).map(readMarkdown)
    .filter(({ data }) => data.locale === 'nl' && /\/\d{4}-\d{2}-\d{2}-(?:tenerife-(?:noord|noordoost|zuid|teide)|mallorca-(?:oost|west)|dordrecht|luberon|vaucluse|spanje-zuid)\.md$/.test(data.source ?? ''));
  assert.equal(guides.length, 10);
  const migrations = JSON.parse(readFileSync(join(content, 'legacy-marker-migrations.json'), 'utf8'));
  const texts = new Map(filesIn(join(content, 'place-texts')).map(readMarkdown)
    .filter(({ data }) => data.locale === 'nl').map((text) => [text.data.placeId, text]));
  const astroRequire = createRequire(import.meta.resolve('astro'));
  const markdown = await import(pathToFileURL(astroRequire.resolve('@astrojs/markdown-remark')).href);
  const renderer = await markdown.createMarkdownProcessor();
  for (const guide of guides) {
    assert.equal(guide.data.kind, 'collection', `Regional guide not converted: ${guide.data.source}`);
    const source = legacy[guide.data.source];
    assert.ok(source, `Missing legacy snapshot: ${guide.data.source}`);
    const items = guide.data.groups.flatMap((group) => group.places);
    const expectedIds = migrations.filter((item) => item.source.post === guide.data.source).map((item) => item.placeId);
    for (const id of expectedIds) {
      assert.ok(items.some(({ placeId }) => placeId === id), `Source pin ${id} lost: ${guide.data.source}`);
    }
    const pinBodies = items.map(({ placeId }) => texts.get(placeId).body);
    for (const src of source.embeds) {
      assert.ok(pinBodies.some((body) => body.includes(src)), `Walking embed lost: ${src}`);
      assert.ok(!guide.body.includes(src), `Walking details duplicated in collection: ${src}`);
    }
    for (const paragraph of (source.sections ?? []).flatMap((section) => section.split(/\n\s*\n/))) {
      assert.ok([guide.body, ...pinBodies].some((body) => body.includes(paragraph)), `Source text lost: ${guide.data.source}`);
    }
    const rendered = await renderer.render(guide.body);
    const targets = new Set([
      ...[...rendered.code.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]),
      ...guide.data.groups.flatMap((group) => [group.id, group.anchor, ...group.places.map(({ anchor }) => anchor)]).filter(Boolean),
    ]);
    for (const heading of source.headings) {
      assert.ok(targets.has(heading), `Legacy heading lost: ${guide.data.source}#${heading}`);
    }
  }
});

test('northeast Tenerife retains all draft marker coordinates without duplicating the existing Taborno hike', () => {
  const source = '_drafts/tenerife/2024-01-31-tenerife-noordoost.md';
  const guide = readMarkdown(join(content, 'guides/nl/spanje/canarische-eilanden/tenerife/_drafts/tenerife-noordoost.md'));
  const ids = guide.data.groups.flatMap((group) => group.places.map(({ placeId }) => placeId));
  const places = new Map(globSync('places/**/*.json', { cwd: content }).map((path) => {
    const file = join(content, path);
    return [basename(file, '.json'), { file, ...JSON.parse(readFileSync(file, 'utf8')) }];
  }));
  const migrations = JSON.parse(readFileSync(join(content, 'legacy-marker-migrations.json'), 'utf8')).filter((item) => item.source.post === source);
  assert.equal(ids.length, legacy[source].markers.length);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.includes('mirador-roque-de-taborno'));
  assert.ok(!ids.includes('roque-de-taborno'));
  for (const migration of migrations) {
    const place = places.get(migration.placeId);
    assert.ok(place.file.includes(`${join('tenerife', '_drafts')}/`), `Pin is not a draft: ${migration.placeId}`);
    assert.deepEqual([place.latitude, place.longitude], legacy[source].markers[migration.source.markerIndex - 1].position);
  }
});

test('north Tenerife includes the Roque de Taborno hike in its Anaga group', () => {
  const { data } = readMarkdown(join(content, 'guides/nl/spanje/canarische-eilanden/tenerife/tenerife-noord.md'));
  assert.ok(data.groups.find((group) => group.id === 'anaga')?.places.some(({ placeId }) => placeId === 'roque-de-taborno'));
});

test('Andalusia remains visibly marked for editorial review', () => {
  const guide = readMarkdown(join(content, 'guides/nl/spanje/_drafts/andalusie/spanje-zuid.md'));
  assert.equal(guide.data.kind, 'collection');
  assert.match(guide.body, /Ontwerp in voorbereiding/);
  assert.match(guide.body, /locaties, bezoekinformatie en foto's.*gecontroleerd/);
});

test('south Tenerife separates the gorge from the water parks', () => {
  const { data } = readMarkdown(join(content, 'guides/nl/spanje/canarische-eilanden/tenerife/tenerife-zuid.md'));
  const gorge = data.groups.find((group) => group.places.some(({ placeId }) => placeId === 'barranco-del-infierno'));
  assert.ok(gorge);
  assert.deepEqual(gorge.places, [{ placeId: 'barranco-del-infierno', anchor: 'barranco-del-infierno' }]);
  const parks = data.groups.find((group) => group.places.some(({ placeId }) => placeId === 'siam-park'));
  assert.deepEqual(parks.places.map(({ placeId }) => placeId), ['siam-park', 'aqualand']);
  assert.notEqual(parks.id, gorge.id);
});

test('guide links point to published pins without changing existing heading anchors', async () => {
  const slugs = new Set(filesIn(join(content, 'place-texts'))
    .map((file) => readMarkdown(file))
    .filter(({ data }) => data.locale === 'nl')
    .map(({ data }) => data.slug));
  const astroRequire = createRequire(import.meta.resolve('astro'));
  const markdown = await import(pathToFileURL(astroRequire.resolve('@astrojs/markdown-remark')).href);
  const renderer = await markdown.createMarkdownProcessor();
  for (const file of filesIn(join(content, 'guides'))) {
    const { body } = readMarkdown(file);
    for (const match of body.matchAll(/\]\(\/ontdek\/([^/)]+)\/\)/g)) {
      assert.ok(slugs.has(decodeURIComponent(match[1])), `Missing published pin ${match[0]} in ${file}`);
    }
    const originalHeadings = body.replace(/^(#{1,6}\s+)\[([^\]]+)\]\(\/ontdek\/[^)]+\)/gm, '$1$2');
    const actual = await renderer.render(body);
    const withoutLinks = await renderer.render(originalHeadings);
    assert.deepEqual(actual.metadata.headings, withoutLinks.metadata.headings, `Heading anchors changed in ${file}`);
  }
});

test('Dordrecht collection preserves the former closing fragment', async () => {
  const astroRequire = createRequire(import.meta.resolve('astro'));
  const markdown = await import(pathToFileURL(astroRequire.resolve('@astrojs/markdown-remark')).href);
  const renderer = await markdown.createMarkdownProcessor();
  const { body } = readMarkdown(join(content, 'guides/nl/nederland/dordrecht.md'));
  const result = await renderer.render(body);
  assert.ok(result.code.includes('id="tot-slot"'));
});

test('guide openings do not repeat the hero and sections follow the page heading', async () => {
  const astroRequire = createRequire(import.meta.resolve('astro'));
  const markdown = await import(pathToFileURL(astroRequire.resolve('@astrojs/markdown-remark')).href);
  const renderer = await markdown.createMarkdownProcessor();
  for (const file of filesIn(join(content, 'guides'))) {
    const { data, body } = readMarkdown(file);
    const opening = body.trim().split(/\n\s*\n/)[0].replace(/<[^>]+>/g, '').trim();
    assert.ok(!opening.startsWith('#'), `The introduction repeats a heading in ${file}`);
    assert.notEqual(opening, data.description, `The introduction repeats the summary in ${file}`);
    const { metadata } = await renderer.render(body);
    let previousDepth = 1;
    for (const heading of metadata.headings) {
      assert.ok(heading.depth >= 2 && heading.depth <= previousDepth + 1, `Invalid heading level in ${file}: ${heading.text}`);
      previousDepth = heading.depth;
    }
  }
});

test('removed opening headings retain their fragment targets', async () => {
  const astroRequire = createRequire(import.meta.resolve('astro'));
  const markdown = await import(pathToFileURL(astroRequire.resolve('@astrojs/markdown-remark')).href);
  const renderer = await markdown.createMarkdownProcessor();
  const anchors = {
    'belgie/overnachten-bij-de-ijsberen.md': 'slapen-bij-de-ijsberen-in-pairi-daiza--onze-ervaring-en-tips',
    'nederland/beekse-bergen.md': 'verblijven-in-beekse-bergen-lake-resort',
    'nederland/dordrecht.md': 'verborgen-schatten-van-nederland-ontdek-dordrecht',
    'spanje/_drafts/andalusie/spanje-zuid.md': 'andalusië-het-hart-van-zuid-spanje',
    'spanje/balearen/mallorca/verblijftips.md': 'onze-verblijftips-voor-een-vakantie-op-mallorca',
    'spanje/canarische-eilanden/tenerife/verblijftips.md': 'waar-verblijven-op-tenerife-onze-beste-tips',
    'spanje/canarische-eilanden/tenerife/tenerife-noord.md': 'betoverend-tenerife-ontdek-de-magie-van-het-noorden',
    'spanje/canarische-eilanden/tenerife/tenerife-noordwest.md': 'ontdek-het-noordwesten-van-tenerife-adembenemende-uitzichten',
    'spanje/canarische-eilanden/tenerife/tenerife-zuid.md': 'ontdek-het-zuiden-van-tenerife-zonovergoten-avontuur',
    'spanje/canarische-eilanden/tenerife/tenerife-teide.md': 'bezoek-parque-nacional-del-teide',
  };
  for (const [file, anchor] of Object.entries(anchors)) {
    const result = await renderer.render(readMarkdown(join(content, 'guides/nl', file)).body);
    assert.ok(result.code.includes(`id="${anchor}"`), `Missing fragment target in ${file}`);
  }
});
