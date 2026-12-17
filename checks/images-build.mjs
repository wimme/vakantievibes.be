import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { parse } from 'parse5';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));

test('pages preconnect to the image proxy', () => {
  for (const file of ['index.html', 'ontdek/masca/index.html', '404.html']) {
    const document = parse(readFileSync(`${dist}${file}`, 'utf8'));
    const html = document.childNodes.find((node) => node.tagName === 'html');
    const head = html?.childNodes.find((node) => node.tagName === 'head');
    const links = head?.childNodes.filter((node) => node.tagName === 'link') ?? [];
    assert.ok(links.some((link) =>
      link.attrs.some(({ name, value }) => name === 'rel' && value === 'preconnect') &&
      link.attrs.some(({ name, value }) => name === 'href' && value === 'https://img.vakantievibes.be')
    ), `Image proxy preconnect missing from ${file}`);
  }
});

test('generated proxy photos are responsive and gallery variants use distinct URLs', () => {
  let photos = 0;
  let galleryPhotos = 0;
  for (const file of globSync('**/*.html', { cwd: dist })) {
    const document = parse(readFileSync(`${dist}${file}`, 'utf8'));
    function visit(node) {
      const attrs = Object.fromEntries((node.attrs ?? []).map(({ name, value }) => [name, value]));
      if (node.tagName === 'img' && attrs.src?.startsWith('https://img.vakantievibes.be/')) {
        photos++;
        assert.ok(attrs.srcset && attrs.sizes, `Photo is not responsive: ${file}`);
      }
      if (node.tagName === 'a' && attrs['data-photo-srcset']) {
        galleryPhotos++;
        const image = node.childNodes.find((child) => child.tagName === 'img');
        const thumbnail = image?.attrs.find(({ name }) => name === 'srcset')?.value;
        assert.ok(thumbnail, `Gallery thumbnail is missing: ${file}`);
        const urls = (srcset) => srcset.split(',').map((candidate) => candidate.trim().split(/\s+/)[0]);
        const small = new Set(urls(thumbnail));
        for (const url of urls(attrs['data-photo-srcset'])) {
          assert.ok(!small.has(url), `Gallery image variants share ${url}: ${file}`);
        }
        assert.ok(!small.has(attrs.href), `Gallery fallback uses a thumbnail URL: ${file}`);
      }
      for (const child of node.childNodes ?? []) visit(child);
    }
    visit(document);
  }
  assert.ok(photos > 0, 'No proxy photos checked');
  assert.ok(galleryPhotos > 0, 'No gallery photos checked');
});

test('homepage card images use the widths of its responsive grid', () => {
  const document = parse(readFileSync(`${dist}index.html`, 'utf8'));
  let cards;
  function findCards(node) {
    if (node.attrs?.some(({ name, value }) => name === 'class' && value.split(/\s+/).includes('home-inspiration-cards'))) cards = node;
    for (const child of node.childNodes ?? []) findCards(child);
  }
  findCards(document);
  assert.ok(cards, 'Homepage inspiration grid not found');
  const images = [];
  function collectImages(node) {
    if (node.tagName === 'img') images.push(Object.fromEntries(node.attrs.map(({ name, value }) => [name, value])));
    for (const child of node.childNodes ?? []) collectImages(child);
  }
  collectImages(cards);
  assert.ok(images.length > 0, 'No homepage card images found');
  for (const image of images) {
    assert.equal(image.sizes, '(max-width: 360px) calc(100vw - 40px), (max-width: 700px) calc(50vw - 29px), (max-width: 1240px) calc(33.3333vw - 48px), 366px');
  }
});

test('collection and map cards use their own layout widths', () => {
  for (const [file, container, expected] of [
    ['collecties/noord-tenerife/index.html', 'collection-groups', '120px'],
    ['kaart/index.html', 'map-explore-results', '(max-width: 700px) calc(100vw - 40px), (max-width: 1240px) calc(42.553vw - 45.96px), 482px'],
  ]) {
    const document = parse(readFileSync(`${dist}${file}`, 'utf8'));
    const images = [];
    function visit(node, inContainer = false) {
      const classes = node.attrs?.find(({ name }) => name === 'class')?.value.split(/\s+/) ?? [];
      const inside = inContainer || classes.includes(container);
      if (inside && node.tagName === 'img' && node.attrs.some(({ name }) => name === 'srcset')) {
        images.push(Object.fromEntries(node.attrs.map(({ name, value }) => [name, value])));
      }
      for (const child of node.childNodes ?? []) visit(child, inside);
    }
    visit(document);
    assert.ok(images.length > 0, `No card images found in ${file}`);
    for (const image of images) assert.equal(image.sizes, expected, `Unexpected card size in ${file}`);
  }
});
