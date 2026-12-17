export interface SearchDocument {
  url: string;
  title: string;
  description: string;
  kind: string;
}

export interface SearchSource extends SearchDocument {
  keywords: string;
  body: string;
}

export type SearchTerms = Record<string, [number, number][]>;
export interface SearchManifest {
  version: string;
  prefixes: string[];
  documentCount: number;
}

export const SEARCH_DOCUMENTS_PER_CHUNK = 48;

export function searchTokens(value: string) {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

export function searchPrefix(token: string) {
  return Array.from(token).slice(0, 2).map((character) => character.codePointAt(0)!.toString(16)).join('-');
}

export function createSearchIndex(sources: SearchSource[]) {
  const sorted = [...sources].sort((a, b) => a.url.localeCompare(b.url, 'en'));
  const documents: SearchDocument[][] = [];
  const terms = new Map<string, Map<string, [number, number][]>>();
  const urls = new Set<string>();

  sorted.forEach(({ url, title, description, kind, keywords, body }, id) => {
    if (urls.has(url)) throw new Error(`Duplicate search URL "${url}".`);
    urls.add(url);
    const chunk = Math.floor(id / SEARCH_DOCUMENTS_PER_CHUNK);
    (documents[chunk] ??= []).push({ url, title, description, kind });
    const weights = new Map<string, number>();
    for (const [value, weight] of [[title, 8], [description, 3], [keywords, 3], [body, 1]] as const) {
      for (const token of new Set(searchTokens(value))) weights.set(token, (weights.get(token) ?? 0) + weight);
    }
    for (const [token, weight] of weights) {
      const prefix = searchPrefix(token);
      if (!terms.has(prefix)) terms.set(prefix, new Map());
      const bucket = terms.get(prefix)!;
      if (!bucket.has(token)) bucket.set(token, []);
      bucket.get(token)!.push([id, weight]);
    }
  });

  const chunks = new Map<string, SearchTerms>();
  for (const [prefix, entries] of terms) chunks.set(prefix, Object.fromEntries(entries));
  return { documents, terms: chunks };
}

export async function searchIndex(
  query: string,
  manifest: SearchManifest,
  getTerms: (prefix: string) => Promise<SearchTerms>,
) {
  const tokens = [...new Set(searchTokens(query))];
  if (!tokens.length) return [];
  const available = new Set(manifest.prefixes);
  const prefixes = new Set(tokens.flatMap((token) => {
    const prefix = searchPrefix(token);
    return Array.from(token).length === 1
      ? manifest.prefixes.filter((key) => key === prefix || key.startsWith(`${prefix}-`))
      : available.has(prefix) ? [prefix] : [];
  }));
  const chunks = new Map(await Promise.all([...prefixes].map(async (prefix) => [prefix, await getTerms(prefix)] as const)));
  let matches: Map<number, number> | undefined;
  for (const token of tokens) {
    const prefix = searchPrefix(token);
    const tokenMatches = new Map<number, number>();
    for (const [key, entries] of chunks) {
      if (key !== prefix && !(Array.from(token).length === 1 && key.startsWith(`${prefix}-`))) continue;
      for (const [word, postings] of Object.entries(entries)) {
        if (!word.startsWith(token)) continue;
        for (const [id, weight] of postings) {
          tokenMatches.set(id, Math.max(tokenMatches.get(id) ?? 0, weight + Number(word === token)));
        }
      }
    }
    if (!matches) matches = tokenMatches;
    else {
      for (const [id, weight] of matches) {
        const next = tokenMatches.get(id);
        if (next === undefined) matches.delete(id);
        else matches.set(id, weight + next);
      }
    }
  }
  return [...(matches ?? [])].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([id]) => id);
}
