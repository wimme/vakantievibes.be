export type Redirect = { from: string; to: string };

function path(value: string) {
  const decoded = decodeURI(value);
  if (!decoded.startsWith('/') || decoded.startsWith('//') || /[?#\s"\\\u0000-\u001f]/.test(decoded.replaceAll(' ', '')) ||
      /%[0-9a-f]{2}/i.test(decoded) || decoded.split('/').some((part) => part === '.' || part === '..')) {
    throw new Error(`Invalid redirect path "${value}".`);
  }
  return decoded.replace(/\/$/, '');
}

export function apacheRedirects(redirects: Redirect[], pagePaths: string[]) {
  const published = new Set(pagePaths.map(path));
  const sources = new Set<string>();
  const normalized = redirects.map(({ from, to }) => {
    const source = path(from);
    const target = path(to);
    if (!source || source === target || sources.has(source)) throw new Error(`Duplicate or self redirect "${from}".`);
    if (published.has(source)) throw new Error(`Redirect source is still published: "${from}".`);
    if (!published.has(target)) throw new Error(`Redirect target is not published: "${to}".`);
    sources.add(source);
    return { source, target };
  });
  return normalized.map(({ source, target }) => {
    if (sources.has(target)) throw new Error(`Redirect chain at "${target}".`);
    const pattern = source.slice(1).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return `  RewriteRule "^${pattern}(?:/|/index\\.html)?$" ${encodeURI(`${target}/`)} [R=301,L,NE]`;
  }).join('\n');
}
