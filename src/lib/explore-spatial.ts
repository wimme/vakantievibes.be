import { filterForType, matchesExploreFilter, type ExploreFilter, type PlaceType } from './explore.ts';

export type Bounds = [number, number, number, number];

export interface SpatialPlace {
  latitude: number;
  longitude: number;
  type: PlaceType;
  url: string;
  rank: number;
  page: number;
}

export interface SpatialSummary {
  key: string;
  bounds: Bounds;
  counts: Partial<Record<ExploreFilter, number>>;
  first: Partial<Record<ExploreFilter, number>>;
}

export interface SpatialNode extends SpatialSummary {
  children?: SpatialSummary[];
  places?: SpatialPlace[];
}

export function createExploreIndex(places: SpatialPlace[]): Map<string, SpatialNode> {
  const nodes = new Map<string, SpatialNode>();
  const build = (items: SpatialPlace[], key: string): SpatialNode => {
    const bounds: Bounds = [180, 90, -180, -90];
    const counts: SpatialSummary['counts'] = {};
    const first: SpatialSummary['first'] = {};
    for (const place of items) {
      bounds[0] = Math.min(bounds[0], place.longitude);
      bounds[1] = Math.min(bounds[1], place.latitude);
      bounds[2] = Math.max(bounds[2], place.longitude);
      bounds[3] = Math.max(bounds[3], place.latitude);
      for (const filter of ['all', filterForType(place.type)] as const) {
        counts[filter] = (counts[filter] ?? 0) + 1;
        first[filter] = Math.min(first[filter] ?? Infinity, place.rank);
      }
    }
    const node: SpatialNode = { key, bounds, counts, first };
    nodes.set(key, node);
    if (items.length <= 12) {
      node.places = items;
    } else {
      const axis = bounds[2] - bounds[0] >= bounds[3] - bounds[1] ? 'longitude' : 'latitude';
      const sorted = [...items].sort((a, b) => a[axis] - b[axis] || a.rank - b.rank);
      const midpoint = Math.floor(sorted.length / 2);
      node.children = [build(sorted.slice(0, midpoint), `${key}0`), build(sorted.slice(midpoint), `${key}1`)]
        .map(({ key, bounds, counts, first }) => ({ key, bounds, counts, first }));
    }
    return node;
  };
  if (places.length) build(places, 'root');
  return nodes;
}

export function boundsIntersect(a: Bounds, viewport: Bounds) {
  const [west, south, east, north] = viewport;
  if (a[3] < south || a[1] > north) return false;
  if (east - west >= 360) return true;
  return Math.ceil((west - a[2]) / 360) <= Math.floor((east - a[0]) / 360);
}

export function boundsContain(a: Bounds, viewport: Bounds) {
  const [west, south, east, north] = viewport;
  if (a[1] < south || a[3] > north) return false;
  if (east - west >= 360) return true;
  return Math.ceil((west - a[0]) / 360) <= Math.floor((east - a[2]) / 360);
}

export async function queryExploreIndex(
  getNode: (key: string) => Promise<SpatialNode>,
  viewport: Bounds,
  filter: ExploreFilter,
  offset: number,
  limit: number,
) {
  const root = await getNode('root');
  const counts = new Map<string, number>();
  const matches = (place: SpatialPlace) =>
    matchesExploreFilter(place.type, filter)
    && boundsIntersect([place.longitude, place.latitude, place.longitude, place.latitude], viewport);
  const count = async (summary: SpatialSummary): Promise<number> => {
    if (!boundsIntersect(summary.bounds, viewport)) return 0;
    if (boundsContain(summary.bounds, viewport)) return summary.counts[filter] ?? 0;
    const cached = counts.get(summary.key);
    if (cached !== undefined) return cached;
    const node = await getNode(summary.key);
    const result = node.places
      ? node.places.filter(matches).length
      : (await Promise.all((node.children ?? []).map(count))).reduce((sum, value) => sum + value, 0);
    counts.set(summary.key, result);
    return result;
  };
  const total = await count(root);
  type Item = { rank: number; summary: SpatialSummary } | { rank: number; place: SpatialPlace };
  const heap: Item[] = [];
  const push = (item: Item) => {
    let index = heap.push(item) - 1;
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      if (heap[parent].rank <= item.rank) break;
      heap[index] = heap[parent];
      index = parent;
    }
    heap[index] = item;
  };
  const pop = () => {
    const first = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      let index = 0;
      while (index * 2 + 1 < heap.length) {
        let child = index * 2 + 1;
        if (child + 1 < heap.length && heap[child + 1].rank < heap[child].rank) child++;
        if (heap[child].rank >= last.rank) break;
        heap[index] = heap[child];
        index = child;
      }
      heap[index] = last;
    }
    return first;
  };
  const addSummary = (summary: SpatialSummary) => {
    const rank = summary.first[filter];
    if (rank !== undefined && boundsIntersect(summary.bounds, viewport)) push({ rank, summary });
  };
  addSummary(root);
  const results: SpatialPlace[] = [];
  let seen = 0;
  while (heap.length && results.length < limit) {
    const item = pop();
    if ('place' in item) {
      if (seen++ >= offset) results.push(item.place);
      continue;
    }
    const node = await getNode(item.summary.key);
    if (node.places) {
      for (const place of node.places) if (matches(place)) push({ rank: place.rank, place });
    } else {
      for (const child of node.children ?? []) addSummary(child);
    }
  }
  return { total, places: results };
}
