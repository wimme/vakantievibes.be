import assert from 'node:assert/strict';
import { test } from 'node:test';
import { proxyImageSrcset, proxyImageUrl } from '../src/lib/images.ts';
import { responsiveImages } from '../src/lib/responsive-images.mjs';
import { createPhotoViewerImage } from '../src/lib/photo-viewer-image.ts';

test('creates responsive image URLs without losing existing parameters', () => {
  const src = 'https://img.vakantievibes.be/photo.jpg?foo=bar';
  assert.equal(proxyImageUrl(src, 800), `${src}&w=800`);
  assert.match(proxyImageSrcset(src), /photo\.jpg\?foo=bar&w=1200 1200w/);
});

test('rejects images outside the trusted image proxy', () => {
  assert.throws(() => proxyImageUrl('https://example.com/photo.jpg', 800), /image proxy/);
  assert.throws(() => proxyImageUrl('http://img.vakantievibes.be/photo.jpg', 800), /image proxy/);
});

test('makes content photos responsive while preserving captions and external images', () => {
  const tree = { type: 'root', children: [
    { type: 'html', value: '<div class="guide-gallery"><figure><img src="https://img.vakantievibes.be/photo.jpg?foo=bar&amp;w=1200" alt="View"><figcaption>Caption</figcaption></figure></div>' },
    { type: 'html', value: '<img src="https://example.com/tracker" alt="Ad">' },
    { type: 'image', url: 'https://img.vakantievibes.be/other.jpg', alt: 'Other' },
  ] };
  responsiveImages()(tree);
  const html = tree.children[0].value;
  assert.match(html, /src="https:\/\/img\.vakantievibes\.be\/photo\.jpg\?foo=bar&amp;w=800"/);
  assert.match(html, /srcset="[^"]*w=300 300w/);
  assert.match(html, /sizes="[^"]*354px"/);
  assert.match(html, /<figcaption>Caption<\/figcaption>/);
  assert.equal(tree.children[1].value, '<img src="https://example.com/tracker" alt="Ad">');
  assert.equal(tree.children[2].url, 'https://img.vakantievibes.be/other.jpg?w=800');
  assert.match(tree.children[2].data.hProperties.srcSet, /w=1200 1200w/);
});

test('hides the previous photo until the latest image finishes decoding', async () => {
  const pending = [];
  const image = {
    hidden: false,
    src: 'old.jpg',
    srcset: 'old.jpg 1000w',
    removeAttribute(name) { this[name] = ''; },
    decode() { return new Promise((resolve) => pending.push(resolve)); },
  };
  const status = { hidden: true, textContent: '' };
  const viewer = createPhotoViewerImage(image, status, { loading: 'Loading', error: 'Error' });
  viewer.load('first.jpg', 'first.jpg 1000w', 'First');
  assert.equal(image.hidden, true);
  assert.equal(status.textContent, 'Loading');
  viewer.load('second.jpg', 'second.jpg 1000w', 'Second');
  pending[0]();
  await Promise.resolve();
  assert.equal(image.hidden, true);
  assert.equal(status.hidden, false);
  pending[1]();
  await Promise.resolve();
  assert.equal(image.hidden, false);
  assert.equal(image.alt, 'Second');
  assert.equal(status.hidden, true);
});

test('reports image failures and ignores pending loads after closing', async () => {
  const pending = [];
  const image = {
    hidden: false,
    removeAttribute(name) { this[name] = ''; },
    decode() { return new Promise((resolve, reject) => pending.push({ resolve, reject })); },
  };
  const status = { hidden: true, textContent: '' };
  const viewer = createPhotoViewerImage(image, status, { loading: 'Loading', error: 'Error' });
  const originalError = console.error;
  console.error = () => {};
  try {
    viewer.load('broken.jpg', 'broken.jpg 1000w', 'Broken');
    pending[0].reject(new Error('Failed to decode'));
    await Promise.resolve();
    assert.equal(image.hidden, true);
    assert.equal(status.textContent, 'Error');
    viewer.load('pending.jpg', 'pending.jpg 1000w', 'Pending');
    viewer.clear();
    pending[1].resolve();
    await Promise.resolve();
    assert.equal(image.hidden, true);
    assert.equal(status.hidden, true);
  } finally {
    console.error = originalError;
  }
});
