import type { getPlaces } from './content';
import type { MapPlace } from './map-tiles';
import { nl } from '../i18n/nl';
import { proxyImageUrl } from './images';
import { mapIcon } from './map-icons';
import { placeUrl } from './urls';

export function mapBounds(places: Awaited<ReturnType<typeof getPlaces>>): [number, number, number, number] {
  return places.reduce<[number, number, number, number]>((result, { place }) => [
    Math.min(result[0], place.data.longitude),
    Math.min(result[1], place.data.latitude),
    Math.max(result[2], place.data.longitude),
    Math.max(result[3], place.data.latitude),
  ], [180, 90, -180, -90]);
}

export function mapPlace({ place, text }: Awaited<ReturnType<typeof getPlaces>>[number]): MapPlace {
  const cover = place.data.photos[0];
  return {
    latitude: place.data.latitude,
    longitude: place.data.longitude,
    title: text.data.title,
    url: placeUrl(text.data.slug),
    type: place.data.type,
    icon: mapIcon(place.data.type, place.data.mapIcon),
    typeLabel: nl.placeTypes[place.data.type],
    ...(cover ? { image: proxyImageUrl(cover.url, 300) } : {}),
  };
}
