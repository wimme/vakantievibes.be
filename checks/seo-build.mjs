import assert from 'node:assert/strict';
import { globSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { parse } from 'parse5';
import yaml from 'js-yaml';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = join(root, 'dist');
const origin = new URL(process.env.SITE_URL ?? 'https://vakantievibes.be').origin;

function elements(node, tag) {
  return [
    ...(node.tagName === tag ? [node] : []),
    ...(node.childNodes ?? []).flatMap((child) => elements(child, tag)),
  ];
}
const attributes = (node) => Object.fromEntries(node.attrs.map(({ name, value }) => [name, value]));
const text = (node) => node.value ?? (node.childNodes ?? []).map(text).join('');
const documentAt = (file) => parse(readFileSync(join(dist, file), 'utf8'));
const schemas = (document) => elements(document, 'script')
  .filter((node) => attributes(node).type === 'application/ld+json')
  .map((node) => JSON.parse(text(node)));

test('every page has one canonical URL and consistent social metadata and JSON-LD', () => {
  const files = globSync('**/index.html', { cwd: dist });
  assert.ok(files.length > 0);
  for (const file of files) {
    const document = documentAt(file);
    const head = elements(document, 'head')[0];
    const expected = new URL(encodeURI(`/${file.replace(/index\.html$/, '')}`), origin).href;
    const canonical = elements(head, 'link').map(attributes).filter((link) => link.rel === 'canonical');
    assert.deepEqual(canonical.map(({ href }) => href), [expected], file);
    const metadata = elements(head, 'meta').map(attributes);
    const value = (key) => {
      const entries = metadata.filter((meta) => (meta.property ?? meta.name) === key);
      assert.equal(entries.length, 1, `${key} in ${file}`);
      assert.ok(entries[0].content, `Empty ${key} in ${file}`);
      return entries[0].content;
    };
    const titles = elements(head, 'title');
    assert.equal(titles.length, 1, file);
    assert.equal(text(titles[0]), `${value('og:title')} | VakantieVibes`);
    assert.equal(value('og:url'), expected);
    assert.equal(value('og:description'), value('description'));
    assert.equal(value('og:locale'), 'nl_BE');
    assert.equal(value('twitter:title'), value('og:title'));
    assert.equal(value('twitter:description'), value('description'));
    assert.equal(value('twitter:card'), 'summary_large_image');
    assert.equal(value('twitter:image'), value('og:image'));
    assert.equal(value('twitter:image:alt'), value('og:image:alt'));
    assert.equal(new URL(value('og:image')).protocol, 'https:');
    const graph = schemas(document).find((schema) => schema['@graph'])?.['@graph'];
    assert.ok(graph, `Missing JSON-LD graph in ${file}`);
    const page = graph.find((node) => ['WebPage', 'CollectionPage'].includes(node['@type']));
    assert.equal(page.url, expected);
    assert.equal(page.name, value('og:title'));
    assert.equal(page.description, value('description'));
    assert.equal(page.isPartOf['@id'], `${origin}/#website`);
    const breadcrumb = schemas(document).find((schema) => schema['@type'] === 'BreadcrumbList');
    const navigation = elements(document, 'nav').find((node) => attributes(node).class?.split(' ').includes('breadcrumbs'));
    if (navigation) {
      const visible = elements(navigation, 'a').map((node) => ({ name: text(node), item: new URL(attributes(node).href, origin).href }));
      const current = elements(navigation, 'li').find((node) => attributes(node)['aria-current'] === 'page');
      visible.push({ name: text(current), item: expected });
      assert.deepEqual(breadcrumb?.itemListElement.map(({ name, item }) => ({ name, item })), visible, file);
    }
  }
});

test('guides expose real dates and images, and collections do not claim article markup', () => {
  for (const file of globSync('src/content/guides/**/*.md', { cwd: root })) {
    const raw = readFileSync(join(root, file), 'utf8');
    const data = yaml.load(raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)[1]);
    const output = join(data.path, 'index.html');
    if (!existsSync(join(dist, output))) continue;
    const document = documentAt(output);
    const graph = schemas(document).find((schema) => schema['@graph'])['@graph'];
    const article = graph.find((node) => node['@type'] === 'BlogPosting');
    if (data.kind === 'collection') {
      assert.equal(article, undefined, file);
      assert.ok(graph.some((node) => node['@type'] === 'CollectionPage'), file);
    } else {
      assert.equal(article?.datePublished, data.date, file);
      assert.equal(article?.dateModified, undefined, file);
      assert.equal(article?.headline, data.title, file);
    }
    if (data.image) {
      const metadata = elements(document, 'meta').map(attributes);
      const image = new URL(data.image);
      image.searchParams.set('w', '1200');
      assert.equal(metadata.find((meta) => meta.property === 'og:image').content, image.href, file);
    }
  }
});

test('places use their actual photo and coordinates; errors have no canonical or structured data', () => {
  const document = documentAt('ontdek/masca/index.html');
  const graph = schemas(document).find((schema) => schema['@graph'])['@graph'];
  const place = graph.find((node) => node['@type'] === 'WebPage').mainEntity;
  const source = JSON.parse(readFileSync(join(root, 'src/content/places/spain/canary-islands/tenerife/masca.json'), 'utf8'));
  assert.equal(place['@type'], 'Place');
  assert.equal(place.geo.latitude, source.latitude);
  assert.equal(place.geo.longitude, source.longitude);
  const photo = new URL(source.photos[0].url);
  photo.searchParams.set('w', '1200');
  assert.equal(elements(document, 'meta').map(attributes).find((meta) => meta.property === 'og:image').content, photo.href);
  const error = documentAt('404.html');
  assert.equal(elements(error, 'link').map(attributes).filter((link) => link.rel === 'canonical').length, 0);
  assert.equal(schemas(error).length, 0);
});
