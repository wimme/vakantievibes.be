export function resolveFeatured<
  P extends { place: { id: string }; text: { data: { locale: string } } },
  D extends { destination: { id: string }; text: { data: { locale: string } } },
  G extends { id: string; data: { locale: string } },
>(
  settings: { featuredDestinationId: string | null; featuredDestinationIds: string[]; featuredPlaceIds: string[]; featuredGuideIds: string[] },
  locale: string,
  places: P[],
  destinations: D[],
  guides: G[],
) {
  const localizedPlaces = places.filter(({ text }) => text.data.locale === locale);
  const localizedDestinations = destinations.filter(({ text }) => text.data.locale === locale);
  if (new Set(settings.featuredPlaceIds).size !== settings.featuredPlaceIds.length) {
    throw new Error(`Duplicate featured place in ${locale} homepage.`);
  }
  const featuredPlaces = settings.featuredPlaceIds.map((id) => {
    const entry = localizedPlaces.find(({ place }) => place.id === id);
    if (!entry) throw new Error(`Missing ${locale} featured place "${id}".`);
    return entry;
  });
  const featuredDestination = settings.featuredDestinationId === null
    ? null
    : localizedDestinations.find(({ destination }) => destination.id === settings.featuredDestinationId);
  if (settings.featuredDestinationId !== null && !featuredDestination) {
    throw new Error(`Missing ${locale} featured destination "${settings.featuredDestinationId}".`);
  }
  if (new Set(settings.featuredDestinationIds).size !== settings.featuredDestinationIds.length) {
    throw new Error(`Duplicate featured destination in ${locale} homepage.`);
  }
  const featuredDestinations = settings.featuredDestinationIds.map((id) => {
    const entry = localizedDestinations.find(({ destination }) => destination.id === id);
    if (!entry) throw new Error(`Missing ${locale} featured destination "${id}".`);
    return entry;
  });
  if (new Set(settings.featuredGuideIds).size !== settings.featuredGuideIds.length) {
    throw new Error(`Duplicate featured guide in ${locale} homepage.`);
  }
  const featuredGuides = settings.featuredGuideIds.map((id) => {
    const guide = guides.find((entry) => entry.id === `${locale}/${id}` && entry.data.locale === locale);
    if (!guide) throw new Error(`Missing ${locale} featured guide "${id}".`);
    return guide;
  });
  return { featuredPlaces, featuredDestination, featuredDestinations, featuredGuides };
}
