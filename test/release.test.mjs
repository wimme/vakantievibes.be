import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateRelease } from '../src/lib/release.mjs';

const approved = () => [
  { path: 'privacy.md', contents: '---\npublication: approved\ndescription: Final privacy description.\n---\nReviewed privacy text.\n' },
  { path: 'disclaimer.md', contents: '---\npublication: approved\ndescription: Final disclaimer description.\n---\nReviewed disclaimer text.\n' },
];
const options = () => ({
  mode: '1',
  includeDrafts: '0',
  site: new URL('https://vakantievibes.be'),
  legalPages: approved(),
});

test('only an explicit release with reviewed legal pages can be indexable', () => {
  assert.equal(validateRelease({ ...options(), mode: undefined, legalPages: [] }), false);
  assert.equal(validateRelease(options()), true);
  assert.throws(() => validateRelease({ ...options(), mode: 'yes' }), /SITE_RELEASE/);
  assert.throws(() => validateRelease({ ...options(), legalPages: [] }), /Both legal pages/);
  assert.throws(() => validateRelease({
    ...options(),
    legalPages: [approved()[0], { path: 'disclaimer.md', contents: '---\npublication: draft\n---\nDraft.\n' }],
  }), /disclaimer\.md.*publication: approved/);
  assert.throws(() => validateRelease({
    ...options(),
    legalPages: [approved()[0], { path: 'disclaimer.md', contents: '---\npublication: approved\ndescription: Final description.\n---\n<p class="guide-notice">Draft</p>\n' }],
  }), /Remove the draft notice/);
  assert.throws(() => validateRelease({
    ...options(),
    legalPages: [approved()[0], { path: 'disclaimer.md', contents: '---\npublication: approved\ndescription: Final description.\n---\n## Nog na te kijken\n' }],
  }), /outstanding review text/);
  assert.throws(() => validateRelease({
    ...options(),
    legalPages: [approved()[0], { path: 'disclaimer.md', contents: '---\npublication: approved\ndescription: Conceptdisclaimer voor de ontwikkelversie.\n---\nFinal text.\n' }],
  }), /final description/);
});

test('release mode rejects draft content and nonproduction origins', () => {
  assert.throws(() => validateRelease({ ...options(), includeDrafts: '1' }), /cannot include draft/);
  assert.throws(() => validateRelease({ ...options(), site: new URL('https://staging.example.com') }), /production site origin/);
});
