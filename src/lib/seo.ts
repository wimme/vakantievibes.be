import type { BlogPosting, BreadcrumbList, CollectionPage, Graph, WebPage, WithContext, Thing } from 'schema-dts';

export interface SeoDetails {
  image?: { src: string; alt: string };
  collection?: boolean;
  article?: { datePublished: string };
  place?: { latitude: number; longitude: number };
}

export function pageSchema({
  url, title, description, language, image, collection, article, place,
}: SeoDetails & { url: URL; title: string; description: string; language: string; image: { src: string; alt: string } }): Graph {
  const home = new URL('/', url).href;
  const publisher = { '@id': `${home}#publisher` };
  const website = { '@id': `${home}#website` };
  const page: WebPage | CollectionPage = {
    '@type': collection ? 'CollectionPage' : 'WebPage',
    '@id': `${url.href}#webpage`,
    url: url.href,
    name: title,
    description,
    inLanguage: language,
    isPartOf: website,
    primaryImageOfPage: { '@type': 'ImageObject', url: image.src, caption: image.alt },
  };
  const nodes: Thing[] = [
    { '@type': 'Organization', ...publisher, name: 'VakantieVibes', url: home },
    { '@type': 'WebSite', ...website, name: 'VakantieVibes', url: home, inLanguage: language, publisher },
    page,
  ];
  if (article) {
    const reference = { '@id': `${url.href}#article` };
    const posting: BlogPosting = {
      '@type': 'BlogPosting',
      ...reference,
      url: url.href,
      headline: title,
      description,
      inLanguage: language,
      datePublished: article.datePublished,
      image: image.src,
      author: publisher,
      publisher,
      mainEntityOfPage: { '@id': `${url.href}#webpage` },
    };
    page.mainEntity = reference;
    nodes.push(posting);
  }
  if (place) {
    page.mainEntity = {
      '@type': 'Place',
      name: title,
      url: url.href,
      geo: { '@type': 'GeoCoordinates', latitude: place.latitude, longitude: place.longitude },
    };
  }
  return { '@context': 'https://schema.org', '@graph': nodes };
}

export function breadcrumbSchema(ancestors: { label: string; href: string }[], current: string, url: URL): WithContext<BreadcrumbList> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [...ancestors, { label: current, href: url.href }].map(({ label, href }, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: label,
      item: new URL(href, url).href,
    })),
  };
}

export function serializeSchema(value: Graph | WithContext<Thing>) {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}
