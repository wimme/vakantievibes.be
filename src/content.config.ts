import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { MAP_ICONS } from './lib/map-icons';
import { contentPatterns } from './lib/publication';

const id = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const locale = z.enum(['nl', 'en']);
const includeDrafts = import.meta.env.SITE_INCLUDE_DRAFTS === '1';
const bookingLink = z.object({
  title: z.string().min(1),
  href: z.url().refine((url) => new URL(url).protocol === 'https:', 'Booking links must use HTTPS.'),
  affiliate: z.boolean(),
});

const home = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './src/content/home' }),
  schema: z.object({
    heroImage: z.url(),
    heroAlt: z.string().min(1),
    heroRegion: z.string().min(1),
    heroCaption: z.string().min(1),
    featuredDestinationId: id.nullable(),
    featuredDestinationIds: z.array(id),
    featuredPlaceIds: z.array(id),
    featuredGuideIds: z.array(z.string().min(1)),
    themeImages: z.record(id, z.url()),
  }),
});

const destinations = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './src/content/destinations' }),
  schema: z.object({
    type: z.enum(['country', 'region', 'island-group', 'island', 'locality']),
    image: z.url(),
    parentId: id.optional(),
  }),
});

const destinationTexts = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/destination-texts' }),
  schema: z.object({
    destinationId: id,
    locale,
    path: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/),
    title: z.string().min(1),
    description: z.string().min(1),
    eyebrow: z.string().min(1),
    imageAlt: z.string().min(1),
    travelInfo: id.optional(),
  }),
});

const places = defineCollection({
  loader: glob({
    pattern: contentPatterns('json', includeDrafts),
    base: './src/content/places',
    generateId: ({ entry }) => entry.replace(/\.json$/, ''),
  }),
  schema: z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    destinationId: id,
    parentPlaceIds: z.array(id).min(1).optional(),
    type: z.enum(['village', 'city', 'landmark', 'beach', 'walking', 'nature', 'zoo', 'accommodation']),
    mapIcon: z.enum(MAP_ICONS).optional(),
    photos: z.array(z.object({ id, url: z.url() })),
  }),
});

const placeTexts = defineCollection({
  loader: glob({
    pattern: contentPatterns('md', includeDrafts),
    base: './src/content/place-texts',
    generateId: ({ entry }) => entry.replace(/\.md$/, ''),
  }),
  schema: z.object({
    placeId: id,
    locale,
    slug: id,
    title: z.string().min(1),
    description: z.string().min(1),
    photoAlt: z.record(id, z.string().min(1)),
    bookingLinks: z.array(bookingLink).min(1).optional(),
  }),
});

const guides = defineCollection({
  loader: glob({ pattern: contentPatterns('md', includeDrafts), base: './src/content/guides' }),
  schema: z.object({
    locale,
    title: z.string().min(1),
    description: z.string().min(1),
    path: z.string().regex(/^[^/?#]+(?:\/[^/?#]+)*$/)
      .refine((path) => path.split('/').every((part) => part !== '.' && part !== '..')),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    image: z.url().optional(),
    imageAlt: z.string().min(1).optional(),
    source: z.string().regex(/^_(?:posts|drafts)\/.+\.md$/).optional(),
    destinationId: id.optional(),
    travelInfo: id.optional(),
    kind: z.enum(['story', 'collection']).default('story'),
    themes: z.array(z.enum(['family', 'travel-tips', 'road-trip', 'accommodation', 'flight-holiday', 'walking', 'weekend'])).default([]),
    legacyPaths: z.array(z.string().regex(/^[^/?#]+(?:\/[^/?#]+)*$/)).default([]),
    groups: z.array(z.object({
      id,
      anchor: z.string().regex(/^[^\s#]+$/).optional(),
      title: z.string().min(1),
      description: z.string().optional(),
      places: z.array(z.object({ placeId: id, anchor: z.string().regex(/^[^\s#]+$/).optional() })).min(1),
    })).optional(),
  }).refine((data) => Boolean(data.image) === Boolean(data.imageAlt), {
    message: 'A guide image and its alt text must be provided together.',
  }).refine((data) => data.kind !== 'collection' || Boolean(data.groups?.length), {
    message: 'A collection requires at least one group of places.',
  }),
});

const travelInfo = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './src/content/travel-info' }),
  schema: z.object({
    accommodationCollectionId: z.string().min(1).optional(),
    groups: z.array(z.object({
      title: z.string().min(1),
      links: z.array(bookingLink).min(1),
    })).min(1),
  }),
});

export const collections = { home, destinations, destinationTexts, places, placeTexts, guides, travelInfo };
