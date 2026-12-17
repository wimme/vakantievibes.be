import { getCollection, getEntry } from 'astro:content';
import { resolveDestinations, resolvePlaces, stablePlaceIds } from './places';
import { resolveFeatured } from './home';
import { guideContentPath, resolveGuideGroups } from './guide-groups';

export async function getDestinations() {
  const [destinations, texts] = await Promise.all([
    getCollection('destinations'),
    getCollection('destinationTexts'),
  ]);
  return resolveDestinations(destinations, texts);
}

export async function getPlaces() {
  const [places, texts, destinations, destinationTexts] = await Promise.all([
    getCollection('places'),
    getCollection('placeTexts'),
    getCollection('destinations'),
    getDestinations(),
  ]);
  return resolvePlaces(stablePlaceIds(places), texts, destinations, destinationTexts);
}

export async function getGuides() {
  const [guides, destinations, places] = await Promise.all([getCollection('guides'), getDestinations(), getPlaces()]);
  const paths = new Set<string>();
  const sources = new Set<string>();
  for (const guide of guides) {
    guideContentPath(guide);
    const key = `${guide.data.locale}:${guide.data.path}`;
    const sourceKey = guide.data.source ? `${guide.data.locale}:${guide.data.source}` : undefined;
    if (paths.has(key)) throw new Error(`Duplicate guide path "${key}".`);
    if (sourceKey && sources.has(sourceKey)) throw new Error(`Duplicate guide source "${sourceKey}".`);
    if (guide.data.destinationId && !destinations.some(({ destination, text }) =>
      destination.id === guide.data.destinationId && text.data.locale === guide.data.locale,
    )) throw new Error(`Missing destination for guide "${guide.id}".`);
    paths.add(key);
    if (sourceKey) sources.add(sourceKey);
    resolveGuideGroups(guide, places);
  }
  const oldPaths = new Set<string>();
  for (const guide of guides) for (const path of guide.data.legacyPaths) {
    const key = `${guide.data.locale}:${path}`;
    if (paths.has(key) || oldPaths.has(key)) throw new Error(`Duplicate or still-published legacy path "${key}".`);
    oldPaths.add(key);
  }
  return guides;
}

export async function getTravelInfo(id: string | undefined, locale: 'nl' | 'en' = 'nl') {
  if (!id) return undefined;
  const entry = await getEntry('travelInfo', `${locale}/${id}`);
  if (!entry) throw new Error(`Missing ${locale} travel information "${id}".`);
  const collection = entry.data.accommodationCollectionId
    ? await getEntry('guides', `${locale}/${entry.data.accommodationCollectionId}`) : undefined;
  if (entry.data.accommodationCollectionId && (!collection || collection.data.kind !== 'collection' || collection.data.locale !== locale)) {
    throw new Error(`Missing ${locale} accommodation collection "${entry.data.accommodationCollectionId}" for travel information "${id}".`);
  }
  return {
    ...entry.data,
    accommodationCollection: collection
      ? { title: collection.data.title, href: encodeURI(`/${collection.data.path}/`) } : undefined,
  };
}

export async function getHome(locale: 'nl' | 'en') {
  const [settings, places, destinations, guides] = await Promise.all([
    getEntry('home', locale),
    getPlaces(),
    getDestinations(),
    getGuides(),
  ]);
  if (!settings) throw new Error(`Missing ${locale} homepage configuration.`);
  return {
    settings: settings.data,
    places: places.filter(({ text }) => text.data.locale === locale),
    ...resolveFeatured(settings.data, locale, places, destinations, guides),
  };
}
