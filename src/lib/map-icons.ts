import type { PlaceType } from './explore.ts';

export const MAP_ICONS = [
  'amusement_park', 'beach', 'bridge', 'building', 'castle', 'city', 'climbing',
  'landmark', 'lighthouse', 'lodging', 'monument', 'mountain', 'museum',
  'pedestrian', 'swimming', 'town', 'town-hall', 'tree', 'viewpoint', 'village',
  'volcano', 'windmill', 'zoo',
] as const;
export type MapIcon = typeof MAP_ICONS[number];

export const MAP_ICON_COLORS: Record<MapIcon, string> = {
  amusement_park: '#ef4444',
  beach: '#06b6d4',
  bridge: '#8b5cf6',
  building: '#f97316',
  castle: '#a855f7',
  city: '#6366f1',
  climbing: '#22c55e',
  landmark: '#8b5cf6',
  lighthouse: '#f97316',
  lodging: '#3b82f6',
  monument: '#a855f7',
  mountain: '#22c55e',
  museum: '#f43f5e',
  pedestrian: '#10b981',
  swimming: '#0ea5e9',
  town: '#6366f1',
  'town-hall': '#8b5cf6',
  tree: '#16a34a',
  viewpoint: '#f59e0b',
  village: '#6366f1',
  volcano: '#ef4444',
  windmill: '#f97316',
  zoo: '#22c55e',
};

const DEFAULT_ICONS: Record<PlaceType, MapIcon> = {
  village: 'village',
  city: 'city',
  landmark: 'landmark',
  beach: 'beach',
  walking: 'pedestrian',
  nature: 'mountain',
  zoo: 'zoo',
  accommodation: 'lodging',
};

export function mapIcon(type: PlaceType, icon?: MapIcon): MapIcon {
  return icon ?? DEFAULT_ICONS[type];
}
