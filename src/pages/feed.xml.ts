import type { APIRoute } from 'astro';
import { getGuides } from '../lib/content';
import { travelStoriesFeed } from '../lib/feed';

export const GET: APIRoute = async ({ site, url }) => {
  if (!site) throw new Error('The canonical site URL is required to generate the feed.');
  const origin = import.meta.env.DEV ? new URL(url.origin) : site;
  return new Response(await travelStoriesFeed(await getGuides(), origin), {
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' },
  });
};
