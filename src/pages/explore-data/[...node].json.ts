import type { APIContext } from 'astro';
import { getPlaces } from '../../lib/content';
import { EXPLORE_PAGE_SIZE, sortExplorePlaces } from '../../lib/explore';
import { createExploreIndex } from '../../lib/explore-spatial';
import { placeUrl } from '../../lib/urls';

export async function getStaticPaths() {
  const places = sortExplorePlaces((await getPlaces()).filter(({ text }) => text.data.locale === 'nl'));
  const nodes = createExploreIndex(places.map(({ place, text }, rank) => ({
    latitude: place.data.latitude,
    longitude: place.data.longitude,
    type: place.data.type,
    url: placeUrl(text.data.slug),
    rank,
    page: Math.floor(rank / EXPLORE_PAGE_SIZE) + 1,
  })));
  return [...nodes].map(([key, node]) => ({
    params: { node: `nl/${key}` },
    props: { node },
  }));
}

export function GET({ props }: APIContext) {
  return new Response(JSON.stringify(props.node), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}
