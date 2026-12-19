import type { APIContext } from 'astro';
import { getDestinations, getGuides, getPlaces } from '../../lib/content';
import { mapPlace } from '../../lib/map-content';
import { createMapTiles } from '../../lib/map-tiles';
import { destinationAncestors, placeDescendants, placeMapScope } from '../../lib/places';
import { guideMapScope, resolveGuideGroups } from '../../lib/guide-groups';

export async function getStaticPaths() {
  const [allPlaces, destinations, guides] = await Promise.all([getPlaces(), getDestinations(), getGuides()]);
  const places = allPlaces.filter(({ text }) => text.data.locale === 'nl');
  const scopes = new Map<string, typeof places>([['all', places]]);
  for (const entry of places) {
    const ancestors = destinationAncestors({ destination: entry.destination, text: entry.destinationText }, destinations);
    for (const destination of [...ancestors.map((ancestor) => ancestor.destination), entry.destination]) {
      const scope = `destination-${destination.id}`;
      const entries = scopes.get(scope) ?? [];
      entries.push(entry);
      scopes.set(scope, entries);
    }
  }
  for (const guide of guides.filter(({ data }) => data.locale === 'nl' && data.kind === 'collection')) {
    scopes.set(guideMapScope(guide), resolveGuideGroups(guide, places).flatMap((group) => group.entries));
  }
  for (const entry of places) {
    const children = placeDescendants(entry, places);
    if (children.length) scopes.set(placeMapScope(entry.place.id), [entry, ...children]);
  }
  return [...scopes].flatMap(([scope, entries]) =>
    [...createMapTiles(entries.map(mapPlace))].map(([key, tile]) => ({
      params: { tile: `nl/${scope}/${key}` },
      props: { tile },
    })),
  );
}

export function GET({ props }: APIContext) {
  return new Response(JSON.stringify(props.tile), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}
