import { filterForType } from './explore.ts';
import type { MapIcon } from './map-icons.ts';

export const MAP_ZOOMS = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20] as const;
const MAX_LATITUDE = 85.0511287798066;

export interface MapPlace {
  latitude: number;
  longitude: number;
  title: string;
  url: string;
  type: keyof typeof import('../i18n/nl').nl.placeTypes;
  icon: MapIcon;
  typeLabel: string;
  image?: string;
}

export interface MapGroup {
  latitude: number;
  longitude: number;
  count: number;
  bounds?: [number, number, number, number];
  place?: MapPlace;
  members?: MapPlace[];
}

export interface MapTile {
  children: string[];
  groups: Record<string, MapGroup[]>;
}

export function tilePosition(longitude: number, latitude: number, zoom: number) {
  const size = 2 ** zoom;
  const lat = Math.max(-MAX_LATITUDE, Math.min(MAX_LATITUDE, latitude)) * Math.PI / 180;
  return {
    x: Math.max(0, Math.min(size - Number.EPSILON * size, (longitude + 180) / 360 * size)),
    y: Math.max(0, Math.min(size - Number.EPSILON * size, (1 - Math.asinh(Math.tan(lat)) / Math.PI) / 2 * size)),
  };
}

export function mapCell(longitude: number, latitude: number, zoom: number) {
  const { x, y } = tilePosition(longitude, latitude, zoom);
  return `${Math.floor(x * 16)}/${Math.floor(y * 16)}`;
}

export function createMapTiles(places: MapPlace[]): Map<string, MapTile> {
  const tiles = new Map<string, MapTile>();
  const grouped = new Map<string, Map<string, MapPlace[]>>();
  for (const place of places) {
    let parent: string | undefined;
    for (const zoom of MAP_ZOOMS) {
      const position = tilePosition(place.longitude, place.latitude, zoom);
      const x = Math.floor(position.x);
      const y = Math.floor(position.y);
      const key = `${zoom}/${x}/${y}`;
      if (!tiles.has(key)) {
        tiles.set(key, { children: [], groups: {} });
        grouped.set(key, new Map());
        if (parent) tiles.get(parent)!.children.push(key);
      }
      const cell = `${Math.floor((position.x - x) * 16)}/${Math.floor((position.y - y) * 16)}`;
      const buckets = grouped.get(key)!;
      for (const filter of ['all', filterForType(place.type)]) {
        const bucket = `${filter}:${cell}`;
        if (!buckets.has(bucket)) buckets.set(bucket, []);
        buckets.get(bucket)!.push(place);
      }
      parent = key;
    }
  }
  for (const [key, buckets] of grouped) {
    const tile = tiles.get(key)!;
    for (const [bucket, members] of buckets) {
      const filter = bucket.split(':')[0];
      const group: MapGroup = {
        latitude: members.reduce((sum, place) => sum + place.latitude, 0) / members.length,
        longitude: members.reduce((sum, place) => sum + place.longitude, 0) / members.length,
        count: members.length,
      };
      if (members.length === 1) group.place = members[0];
      else {
        group.bounds = members.reduce<[number, number, number, number]>((bounds, place) => [
          Math.min(bounds[0], place.longitude), Math.min(bounds[1], place.latitude),
          Math.max(bounds[2], place.longitude), Math.max(bounds[3], place.latitude),
        ], [180, 90, -180, -90]);
        if (key.startsWith(`${MAP_ZOOMS[MAP_ZOOMS.length - 1]}/`)) group.members = members;
      }
      (tile.groups[filter] ??= []).push(group);
    }
  }
  return tiles;
}

export function tileIntersectsBounds(key: string, west: number, south: number, east: number, north: number) {
  const [zoom, x, y] = key.split('/').map(Number);
  const size = 2 ** zoom;
  const top = tilePosition(0, north, zoom).y;
  const bottom = tilePosition(0, south, zoom).y;
  if (y + 1 <= top || y > bottom) return false;
  if (east - west >= 360) return true;
  const start = ((west + 180) % 360 + 360) % 360 / 360 * size;
  const end = start + Math.max(0, east - west) / 360 * size;
  return (x + 1 > start && x <= end) || (x + 1 + size > start && x + size <= end);
}

