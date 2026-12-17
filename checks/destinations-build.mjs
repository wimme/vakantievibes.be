import assert from 'node:assert/strict';
import { globSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { test } from 'node:test';
import yaml from 'js-yaml';
import { isDraftContentPath } from '../src/lib/publication.ts';

const page = (path) => readFileSync(new URL(`../dist/${path}/index.html`, import.meta.url), 'utf8');
const included = (file) => process.env.SITE_INCLUDE_DRAFTS === '1' || !isDraftContentPath(file);
const breadcrumbs = (html) => {
  const nav = html.match(/<nav class="shell breadcrumbs"[\s\S]*?<\/nav>/);
  assert.ok(nav, 'Missing breadcrumbs');
  return nav[0];
};

test('Tenerife and its pins link to the localized ancestor pages in order', () => {
  for (const path of ['bestemming/spanje/canarische-eilanden/tenerife', 'ontdek/masca']) {
    const nav = breadcrumbs(page(path));
    const spain = nav.indexOf('href="/bestemming/spanje/"');
    const canaries = nav.indexOf('href="/bestemming/spanje/canarische-eilanden/"');
    assert.ok(spain >= 0 && canaries > spain, `Incorrect ancestors on ${path}`);
  }
  assert.match(breadcrumbs(page('ontdek/masca')), /href="\/bestemming\/spanje\/canarische-eilanden\/tenerife\/"/);
  assert.doesNotMatch(page('bestemming/spanje/canarische-eilanden/tenerife'), /class="eyebrow">Spanje \/ Canarische Eilanden/);
});

test('parent destinations link to children and include descendant content', () => {
  const spain = page('bestemming/spanje');
  const canaries = page('bestemming/spanje/canarische-eilanden');
  const balearics = page('bestemming/spanje/balearen');
  assert.match(spain, /href="\/bestemming\/spanje\/canarische-eilanden\/"/);
  assert.match(spain, /href="\/bestemming\/spanje\/balearen\/"/);
  assert.match(balearics, /href="\/bestemming\/spanje\/balearen\/mallorca\/"/);
  assert.match(canaries, /href="\/bestemming\/spanje\/canarische-eilanden\/tenerife\/"/);
  for (const html of [spain, canaries]) {
    assert.match(html, /href="\/ontdek\/masca\/"/);
    for (const collection of ['noordwest-tenerife', 'noord-tenerife', 'zuid-tenerife', 'nationaal-park-teide']) {
      assert.ok(html.includes(`href="/collecties/${collection}/"`), `Missing Tenerife collection: ${collection}`);
    }
  }
  assert.match(spain, /href="\/ontdek\/alcudia\/"/);
  assert.match(balearics, /href="\/ontdek\/alcudia\/"/);
  assert.doesNotMatch(canaries, /href="\/ontdek\/alcudia\/"/);
  assert.doesNotMatch(balearics, /href="\/ontdek\/masca\/"/);
  assert.match(canaries, /Plekken op de Canarische Eilanden/);
});

test('parent map tiles contain all and only their descendant places', () => {
  const count = (id) => {
    const tile = JSON.parse(readFileSync(new URL(`../dist/map-data/nl/destination-${id}/0/0/0.json`, import.meta.url), 'utf8'));
    return tile.groups.all.reduce((total, group) => total + group.count, 0);
  };
  assert.ok(count('tenerife') > 0);
  assert.ok(count('mallorca') > 0);
  assert.equal(count('canary-islands'), count('tenerife'));
  assert.equal(count('balearic-islands'), count('mallorca'));
  const content = new URL('../src/content/', import.meta.url);
  const directlyInSpain = globSync('places/**/*.json', { cwd: content })
    .filter(included)
    .map((file) => JSON.parse(readFileSync(new URL(file, content), 'utf8')))
    .filter((place) => place.destinationId === 'spain').length;
  assert.equal(count('spain'), count('tenerife') + count('mallorca') + directlyInSpain);
});

test('all destinations, pins and guides have navigable country ancestry', () => {
  const content = new URL('../src/content/', import.meta.url).pathname;
  const files = (directory, extension) => readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? files(path, extension) : path.endsWith(extension) ? [path] : [];
  });
  const frontmatter = (path) => {
    const match = readFileSync(path, 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/);
    assert.ok(match, `Missing frontmatter in ${path}`);
    return yaml.load(match[1]);
  };
  const destinations = new Map(files(join(content, 'destinations'), '.json').map((file) => [
    basename(file, '.json'), JSON.parse(readFileSync(file, 'utf8')),
  ]));
  const texts = new Map(files(join(content, 'destination-texts/nl'), '.md').map((file) => {
    const data = frontmatter(file);
    return [data.destinationId, data];
  }));
  const places = new Map(files(join(content, 'places'), '.json').map((file) => [
    basename(file, '.json'), JSON.parse(readFileSync(file, 'utf8')),
  ]));

  const chain = (id) => {
    const result = [];
    while (id) {
      assert.ok(destinations.has(id) && texts.has(id), `Missing destination ${id}`);
      result.unshift(texts.get(id).path);
      id = destinations.get(id).parentId;
    }
    return result;
  };
  const checkAncestors = (path, expected) => {
    const nav = breadcrumbs(page(path));
    let position = nav.indexOf('href="/bestemmingen/"');
    assert.ok(position >= 0, `Missing destination index on ${path}`);
    for (const ancestor of expected) {
      const next = nav.indexOf(`href="/bestemming/${ancestor}/"`, position + 1);
      assert.ok(next > position, `Missing or misordered ${ancestor} on ${path}`);
      position = next;
    }
  };

  const index = page('bestemmingen');
  for (const [id, data] of destinations) {
    if (data.type === 'country' && texts.has(id)) {
      assert.ok(index.includes(`href="/bestemming/${texts.get(id).path}/"`), `Missing country ${id} in index`);
    }
  }
  for (const [id, text] of texts) {
    checkAncestors(`bestemming/${text.path}`, chain(id).slice(0, -1));
  }
  for (const file of files(join(content, 'place-texts/nl'), '.md').filter(included)) {
    const data = frontmatter(file);
    assert.ok(places.has(data.placeId), `Missing place ${data.placeId}`);
    checkAncestors(`ontdek/${data.slug}`, chain(places.get(data.placeId).destinationId));
  }
  for (const file of files(join(content, 'guides'), '.md').filter(included)) {
    const data = frontmatter(file);
    if (data.locale === 'nl' && data.destinationId) checkAncestors(data.path, chain(data.destinationId));
  }
});
