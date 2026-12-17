import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentPatterns, isDraftContentPath } from '../src/lib/publication.ts';

test('only the _drafts path segment marks content as a draft', () => {
  assert.equal(isDraftContentPath('guides/nl/spanje/_drafts/andalusie/example.md'), true);
  assert.equal(isDraftContentPath('places\\_drafts\\example.json'), true);
  assert.equal(isDraftContentPath('guides/drafts/example.md'), false);
  assert.deepEqual(contentPatterns('md', false), ['**/*.md', '!**/_drafts/**']);
  assert.deepEqual(contentPatterns('json', true), ['**/*.json']);
});
