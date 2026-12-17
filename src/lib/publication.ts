export function isDraftContentPath(path: string) {
  return path.split(/[\\/]/).includes('_drafts');
}

export function contentPatterns(extension: 'json' | 'md', includeDrafts: boolean) {
  const pattern = `**/*.${extension}`;
  return includeDrafts ? [pattern] : [pattern, '!**/_drafts/**'];
}
