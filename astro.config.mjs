import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { copyFileSync, globSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { load } from 'js-yaml';
import { apacheRedirects } from './src/lib/redirects.ts';
import { isDraftContentPath } from './src/lib/publication.ts';
import { externalEmbeds } from './src/lib/external-embeds.mjs';
import { responsiveImages } from './src/lib/responsive-images.mjs';
import { validateRelease } from './src/lib/release.mjs';
import { nl } from './src/i18n/nl.ts';

const settings = JSON.parse(readFileSync(new URL('./site.config.json', import.meta.url), 'utf8'));
const mapboxToken = process.env.PUBLIC_MAPBOX_ACCESS_TOKEN ?? settings.mapboxPublicToken;
const site = new URL(process.env.SITE_URL ?? 'https://vakantievibes.be');
const matomoUrl = new URL(settings.matomoUrl);
const matomoSiteId = settings.matomoSiteId;

if (typeof mapboxToken !== 'string' || !mapboxToken.startsWith('pk.')) {
  throw new Error('Set PUBLIC_MAPBOX_ACCESS_TOKEN or site.config.json mapboxPublicToken to a public Mapbox token.');
}
if (!['http:', 'https:'].includes(site.protocol) || site.username || site.password ||
    site.pathname !== '/' || site.search || site.hash) {
  throw new Error('SITE_URL must be an HTTP(S) origin without a path, credentials, query or fragment.');
}
if (matomoUrl.protocol !== 'https:' || matomoUrl.username || matomoUrl.password ||
    matomoUrl.search || matomoUrl.hash || !matomoUrl.pathname.endsWith('/') ||
    !Number.isSafeInteger(matomoSiteId) || matomoSiteId < 1) {
  throw new Error('Configure a valid HTTPS matomoUrl ending in / and a positive matomoSiteId in site.config.json.');
}

const legalPaths = ['src/content/pages/nl/privacy.md', 'src/content/pages/nl/disclaimer.md'];
const release = validateRelease({
  mode: process.env.SITE_RELEASE,
  includeDrafts: process.env.SITE_INCLUDE_DRAFTS,
  site,
  legalPages: process.env.SITE_RELEASE === '1'
    ? legalPaths.map((path) => ({ path, contents: readFileSync(new URL(path, import.meta.url), 'utf8') }))
    : [],
});

export default defineConfig({
  site: site.origin,
  output: 'static',
  trailingSlash: 'always',
  markdown: { remarkPlugins: [responsiveImages, [externalEmbeds, nl.trails]] },
  integrations: [sitemap(), {
    name: 'site-output-files',
    hooks: {
      'astro:build:done': ({ dir, pages }) => {
        const root = fileURLToPath(new URL('./', import.meta.url));
        const guideRedirects = globSync('src/content/guides/**/*.md', { cwd: root })
          .filter((file) => process.env.SITE_INCLUDE_DRAFTS === '1' || !isDraftContentPath(file)).flatMap((file) => {
          const raw = readFileSync(`${root}${file}`, 'utf8');
          const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
          if (!match) throw new Error(`Missing frontmatter in ${file}.`);
          const data = load(match[1]);
          return (data.legacyPaths ?? []).map((path) => ({ from: `/${path}/`, to: `/${data.path}/` }));
        });
        const redirects = [{ from: '/bestemming/belgië/', to: '/bestemming/belgie/' }, ...guideRedirects];
        const rules = apacheRedirects(redirects, pages.map(({ pathname }) => pathname.startsWith('/') ? pathname : `/${pathname}`));
        const existing = readFileSync(new URL('./.htaccess', import.meta.url), 'utf8');
        const marker = '  # Redirect old urls:';
        if (!existing.includes(marker)) throw new Error('Missing legacy redirect insertion point in .htaccess.');
        writeFileSync(new URL('.htaccess', dir), existing.replace(marker, `  # Generated new-site redirects (requires mod_rewrite).\n${rules}\n\n${marker}`));
        copyFileSync(new URL('sitemap-index.xml', dir), new URL('sitemap.xml', dir));
        writeFileSync(new URL('robots.txt', dir), `User-agent: *
Allow: /
Disallow: /system/
Sitemap: ${new URL('/sitemap.xml', site).href}

User-agent: MJ12bot
Disallow: /

User-agent: Exabot
Disallow: /

User-agent: proximic
Disallow: /
`);
      },
    },
  }],
  vite: {
    define: {
      'import.meta.env.PUBLIC_MAPBOX_ACCESS_TOKEN': JSON.stringify(mapboxToken),
      'import.meta.env.SITE_INCLUDE_DRAFTS': JSON.stringify(process.env.SITE_INCLUDE_DRAFTS === '1' ? '1' : '0'),
      'import.meta.env.SITE_RELEASE': JSON.stringify(release ? '1' : '0'),
      'import.meta.env.PUBLIC_MATOMO_URL': JSON.stringify(matomoUrl.href),
      'import.meta.env.PUBLIC_MATOMO_SITE_ID': JSON.stringify(matomoSiteId),
    },
  },
});
