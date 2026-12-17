import { nl } from '../i18n/nl.ts';

export type PlaceType = keyof typeof nl.placeTypes;
export type ExploreFilter = 'all' | Exclude<PlaceType, 'village'>;
export const EXPLORE_PAGE_SIZE = 12;

export function filterForType(type: PlaceType): Exclude<ExploreFilter, 'all'> {
  return type === 'village' ? 'city' : type;
}

export function matchesExploreFilter(type: PlaceType, filter: ExploreFilter) {
  return filter === 'all' || filterForType(type) === filter;
}

export function isExploreFilter(value: string): value is ExploreFilter {
  return value === 'all' || (value !== 'village' && Object.hasOwn(nl.placeTypes, value));
}

export function sortExplorePlaces<T extends { place: { id: string }; text: { data: { title: string } } }>(places: T[]) {
  return [...places].sort((a, b) => a.text.data.title.localeCompare(b.text.data.title, nl.lang) || a.place.id.localeCompare(b.place.id));
}

export function exploreUrl(filter: ExploreFilter, page = 1) {
  const type = filter === 'all' ? '' : `/${nl.paths.mapType}/${nl.explore.typeSlugs[filter]}`;
  const pagination = page === 1 ? '' : `/${nl.paths.mapPage}/${page}`;
  return `/${nl.paths.map}${type}${pagination}/`;
}

export function explorePages<T extends { place: { data: { type: keyof typeof nl.placeTypes } } }>(places: T[]) {
  const types = [...new Set(places.map(({ place }) => filterForType(place.data.type)))]
    .sort((a, b) => nl.placeTypes[a].localeCompare(nl.placeTypes[b], nl.lang));
  const filters: ExploreFilter[] = ['all', ...types];
  return filters.flatMap((filter) => {
    const matching = places.filter(({ place }) => matchesExploreFilter(place.data.type, filter));
    const pages = Math.max(1, Math.ceil(matching.length / EXPLORE_PAGE_SIZE));
    return Array.from({ length: pages }, (_, index) => ({
      filter,
      page: index + 1,
      pages,
      total: matching.length,
      results: matching.slice(index * EXPLORE_PAGE_SIZE, (index + 1) * EXPLORE_PAGE_SIZE),
      types,
    }));
  });
}
