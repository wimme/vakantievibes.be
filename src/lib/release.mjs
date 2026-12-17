import { load } from 'js-yaml';

export function validateRelease({ mode, includeDrafts, site, legalPages }) {
  if (mode !== undefined && mode !== '0' && mode !== '1') {
    throw new Error('SITE_RELEASE must be 0 or 1.');
  }
  if (mode !== '1') return false;
  if (includeDrafts === '1') throw new Error('A release cannot include draft content.');
  if (site.origin !== 'https://vakantievibes.be') {
    throw new Error('A release must use the production site origin.');
  }
  if (legalPages.length !== 2) throw new Error('Both legal pages must be reviewed before release.');
  for (const { path, contents } of legalPages) {
    const match = contents.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
    if (!match) throw new Error(`Missing frontmatter in ${path}.`);
    const metadata = load(match[1]);
    if (!metadata || typeof metadata !== 'object' || metadata.publication !== 'approved') {
      throw new Error(`Review ${path} and set publication: approved before release.`);
    }
    if (typeof metadata.description !== 'string' || !metadata.description.trim() ||
        /concept|ontwikkelversie/i.test(metadata.description)) {
      throw new Error(`Provide a final description for ${path} before release.`);
    }
    if (/class=["']guide-notice["']/.test(contents) ||
        /Concept voor de ontwikkelversie|vóór publicatie|^## Nog (?:aan te vullen|na te kijken)/im.test(contents)) {
      throw new Error(`Remove the draft notice and outstanding review text from ${path} before release.`);
    }
  }
  return true;
}
