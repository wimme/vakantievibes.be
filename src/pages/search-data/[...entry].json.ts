import type { APIContext } from 'astro';
import { getDestinations, getGuides, getPlaces } from '../../lib/content';
import { destinationAncestors } from '../../lib/places';
import { createSearchIndex, type SearchSource } from '../../lib/search';
import { destinationUrl, placeUrl } from '../../lib/urls';
import { nl } from '../../i18n/nl';

function searchableBody(body: string | undefined) {
  return (body ?? '').replace(/!?\[([^\]]*)\]\([^)]+\)/g, '$1').replace(/<[^>]*>/g, ' ');
}

export async function getStaticPaths() {
  const [places, destinations, guides] = await Promise.all([getPlaces(), getDestinations(), getGuides()]);
  const sources: SearchSource[] = [
    ...places.filter(({ text }) => text.data.locale === 'nl').map(({ place, text, destination, destinationText }) => ({
      url: placeUrl(text.data.slug),
      title: text.data.title,
      description: text.data.description,
      kind: nl.search.place,
      keywords: [
        nl.placeTypes[place.data.type],
        destinationText.data.title,
        ...destinationAncestors({ destination, text: destinationText }, destinations).map(({ text }) => text.data.title),
      ].join(' '),
      body: searchableBody(text.body),
    })),
    ...destinations.filter(({ text }) => text.data.locale === 'nl').map(({ destination, text }) => ({
      url: destinationUrl(text.data.path),
      title: text.data.title,
      description: text.data.description,
      kind: nl.search.destination,
      keywords: destinationAncestors({ destination, text }, destinations).map(({ text }) => text.data.title).join(' '),
      body: searchableBody(text.body),
    })),
    ...guides.filter(({ data }) => data.locale === 'nl').map((guide) => ({
      url: encodeURI(`/${guide.data.path}/`),
      title: guide.data.title,
      description: guide.data.description,
      kind: guide.data.kind === 'collection' ? nl.search.collection : nl.search.story,
      keywords: destinations.find(({ destination, text }) =>
        destination.id === guide.data.destinationId && text.data.locale === guide.data.locale,
      )?.text.data.title ?? '',
      body: searchableBody(guide.body),
    })),
  ];
  const index = createSearchIndex(sources);
  const contents = new TextEncoder().encode(JSON.stringify([index.documents, [...index.terms]]));
  const hash = await crypto.subtle.digest('SHA-256', contents);
  const version = Array.from(new Uint8Array(hash).slice(0, 8), (byte) => byte.toString(16).padStart(2, '0')).join('');
  const entries = [
    { path: 'nl/manifest', data: { version, prefixes: [...index.terms.keys()], documentCount: sources.length } },
    ...[...index.terms].map(([prefix, data]) => ({ path: `nl/${version}/terms/${prefix}`, data })),
    ...index.documents.map((data, chunk) => ({ path: `nl/${version}/documents/${chunk}`, data })),
  ];
  return entries.map(({ path, data }) => ({ params: { entry: path }, props: { data } }));
}

export function GET({ props }: APIContext) {
  return new Response(JSON.stringify(props.data), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}
