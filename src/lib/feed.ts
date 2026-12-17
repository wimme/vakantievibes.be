import { getRssString } from '@astrojs/rss';
import { nl } from '../i18n/nl.ts';

type Guide = {
  data: {
    locale: 'nl' | 'en';
    title: string;
    description: string;
    path: string;
    date: string;
    image?: string;
    legacyPaths?: string[];
  };
};

function xmlText(text: string) {
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/u.test(text)) {
    throw new Error('Feed text contains an invalid XML character.');
  }
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function publicationDate(value: string) {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new Error(`Invalid guide publication date "${value}".`);
  }
  return date;
}

export async function travelStoriesFeed(guides: Guide[], origin: URL) {
  const stories = guides.filter(({ data }) => data.locale === 'nl')
    .sort((a, b) => b.data.date.localeCompare(a.data.date) || a.data.path.localeCompare(b.data.path));
  return getRssString({
    title: `VakantieVibes - ${nl.guides.title}`,
    description: nl.guides.description,
    site: origin,
    xmlns: { media: 'http://search.yahoo.com/mrss/' },
    customData: `<language>${nl.lang}</language>`,
    items: stories.map(({ data }) => {
      xmlText(data.title);
      xmlText(data.description);
      const id = xmlText(new URL(encodeURI(`/${data.legacyPaths?.[0] ?? data.path}`), origin).href);
      const image = data.image ? xmlText(data.image) : undefined;
      return {
        title: data.title,
        description: data.description,
        link: new URL(encodeURI(`/${data.path}/`), origin).href,
        pubDate: publicationDate(data.date),
        customData: `<guid isPermaLink="false">${id}</guid>` +
          (image ? `<media:thumbnail url="${image}"/><media:content medium="image" url="${image}"/>` : ''),
      };
    }),
  });
}
