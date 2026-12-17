import { nl } from '../i18n/nl';

export function placeUrl(slug: string) {
  return `/${nl.paths.place}/${slug}/`;
}

export function destinationUrl(path: string) {
  return `/${nl.paths.destination}/${path}/`;
}

export function destinationsUrl() {
  return `/${nl.paths.destinations}/`;
}

export function guidesUrl() {
  return `/${nl.paths.guides}/`;
}

export function mapUrl() {
  return `/${nl.paths.map}/`;
}

export function searchUrl() {
  return `/${nl.paths.search}/`;
}
