type DestinationNode = { id: string; data?: { parentId?: string } };
type DestinationText = { data: { locale: string; path: string } };

export function destinationAncestors<D extends DestinationNode, T extends DestinationText>(
  entry: { destination: D; text: T },
  destinations: { destination: D; text: T }[],
) {
  const ancestors: { destination: D; text: T }[] = [];
  let parentId = entry.destination.data?.parentId;
  while (parentId) {
    const parent = destinations.find(({ destination, text }) =>
      destination.id === parentId && text.data.locale === entry.text.data.locale,
    );
    if (!parent) throw new Error(`Missing ${entry.text.data.locale} parent destination "${parentId}" for "${entry.destination.id}".`);
    if (parent.destination.id === entry.destination.id || ancestors.some(({ destination }) => destination.id === parent.destination.id)) {
      throw new Error(`Destination cycle involving "${entry.destination.id}".`);
    }
    ancestors.unshift(parent);
    parentId = parent.destination.data?.parentId;
  }
  return ancestors;
}

export function resolveDestinations<
  D extends DestinationNode,
  T extends { id: string; data: { destinationId: string; locale: string; path: string } },
>(destinations: D[], texts: T[]) {
  const destinationsById = new Map(destinations.map((destination) => [destination.id, destination]));
  const translations = new Set<string>();
  const paths = new Set<string>();

  const resolved = texts.map((text) => {
    const destination = destinationsById.get(text.data.destinationId);
    if (!destination) {
      throw new Error(`Unknown destination "${text.data.destinationId}" in "${text.id}".`);
    }

    const translationKey = `${text.data.locale}:${text.data.destinationId}`;
    const pathKey = `${text.data.locale}:${text.data.path}`;
    if (translations.has(translationKey)) {
      throw new Error(`Duplicate destination translation for "${translationKey}".`);
    }
    if (paths.has(pathKey)) {
      throw new Error(`Duplicate destination path "${pathKey}".`);
    }
    translations.add(translationKey);
    paths.add(pathKey);
    return { destination, text };
  });
  for (const entry of resolved) {
    const ancestors = destinationAncestors(entry, resolved);
    const parent = ancestors.at(-1);
    if (parent && !entry.text.data.path.startsWith(`${parent.text.data.path}/`)) {
      throw new Error(`Destination path "${entry.text.data.path}" must be under its parent "${parent.text.data.path}".`);
    }
  }
  for (const destination of destinations) {
    const visited = new Set([destination.id]);
    let parentId = destination.data?.parentId;
    while (parentId) {
      if (visited.has(parentId)) throw new Error(`Destination cycle involving "${destination.id}".`);
      visited.add(parentId);
      const parent = destinationsById.get(parentId);
      if (!parent) throw new Error(`Unknown parent destination "${parentId}" for "${destination.id}".`);
      parentId = parent.data?.parentId;
    }
  }
  return resolved;
}

export function stablePlaceIds<P extends { id: string }>(places: P[]) {
  const pathsById = new Map<string, string>();
  return places.map((place) => {
    const id = place.id.split('/').at(-1);
    if (!id || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
      throw new Error(`Invalid place ID in "${place.id}".`);
    }
    const previousPath = pathsById.get(id);
    if (previousPath) {
      throw new Error(`Duplicate place ID "${id}" in "${previousPath}" and "${place.id}".`);
    }
    pathsById.set(id, place.id);
    return { ...place, id };
  });
}

type PlaceHierarchyEntry = {
  place: { id: string; data: { parentPlaceIds?: string[] } };
  text: { data: { locale: string } };
};

export function placeParents<P extends PlaceHierarchyEntry>(entry: P, places: P[]) {
  return (entry.place.data.parentPlaceIds ?? []).map((parentId) => {
    const parent = places.find(({ place, text }) =>
      place.id === parentId && text.data.locale === entry.text.data.locale,
    );
    if (!parent) throw new Error(`Missing ${entry.text.data.locale} parent place "${parentId}" for "${entry.place.id}".`);
    return parent;
  });
}

export function placeAncestors<P extends PlaceHierarchyEntry>(entry: P, places: P[]) {
  const ancestors: P[] = [];
  let current = entry;
  while (true) {
    const parents = placeParents(current, places);
    if (parents.length > 1) return [];
    const parent = parents[0];
    if (!parent) break;
    if (parent.place.id === entry.place.id || ancestors.some(({ place }) => place.id === parent.place.id)) {
      throw new Error(`Place cycle involving "${entry.place.id}".`);
    }
    ancestors.unshift(parent);
    current = parent;
  }
  return ancestors;
}

export function placeDescendants<P extends PlaceHierarchyEntry>(entry: P, places: P[]) {
  const childrenByParent = new Map<string, P[]>();
  for (const candidate of places) {
    if (candidate.text.data.locale !== entry.text.data.locale) continue;
    for (const parentId of candidate.place.data.parentPlaceIds ?? []) {
      const children = childrenByParent.get(parentId) ?? [];
      children.push(candidate);
      childrenByParent.set(parentId, children);
    }
  }
  const found = new Set([entry.place.id]);
  const descendants: P[] = [];
  const queue = [entry.place.id];
  for (const id of queue) {
    for (const child of childrenByParent.get(id) ?? []) {
      if (found.has(child.place.id)) continue;
      found.add(child.place.id);
      descendants.push(child);
      queue.push(child.place.id);
    }
  }
  return descendants;
}

export function placeMapScope(id: string) {
  return `place-${id}`;
}

export function resolvePlaces<
  D extends { id: string },
  DT extends { data: { destinationId: string; locale: string } },
  P extends { id: string; data: { destinationId: string; parentPlaceIds?: string[]; type: string; photos: { id: string }[] } },
  T extends { id: string; data: { placeId: string; locale: string; slug: string; photoAlt: Record<string, string>; bookingLinks?: { title: string; href: string; affiliate: boolean }[] } },
>(places: P[], texts: T[], destinations: D[], destinationTexts: { destination: D; text: DT }[]) {
  const destinationsById = new Map(destinations.map((destination) => [destination.id, destination]));
  const placesById = new Map(places.map((place) => [place.id, place]));
  const translations = new Set<string>();
  const slugs = new Set<string>();

  for (const place of places) {
    if (!destinationsById.has(place.data.destinationId)) {
      throw new Error(`Unknown destination "${place.data.destinationId}" in place "${place.id}".`);
    }
    const photoIds = place.data.photos.map((photo) => photo.id);
    if (new Set(photoIds).size !== photoIds.length) {
      throw new Error(`Duplicate photo ID in place "${place.id}".`);
    }
    const parentIds = place.data.parentPlaceIds ?? [];
    if (new Set(parentIds).size !== parentIds.length) throw new Error(`Duplicate parent place for "${place.id}".`);
  }
  const checked = new Set<string>();
  const checkParents = (place: P, visiting: Set<string>) => {
    if (visiting.has(place.id)) throw new Error(`Place cycle involving "${place.id}".`);
    if (checked.has(place.id)) return;
    visiting.add(place.id);
    for (const parentId of place.data.parentPlaceIds ?? []) {
      const parent = placesById.get(parentId);
      if (!parent) throw new Error(`Unknown parent place "${parentId}" for "${place.id}".`);
      checkParents(parent, visiting);
    }
    visiting.delete(place.id);
    checked.add(place.id);
  };
  for (const place of places) checkParents(place, new Set());

  const resolved = texts.map((text) => {
    const place = placesById.get(text.data.placeId);
    if (!place) {
      throw new Error(`Unknown place "${text.data.placeId}" in "${text.id}".`);
    }
    const destination = destinationTexts.find(({ destination, text: destinationText }) =>
      destination.id === place.data.destinationId && destinationText.data.locale === text.data.locale,
    );
    if (!destination) {
      throw new Error(`Missing ${text.data.locale} destination translation for place "${place.id}".`);
    }
    const photoIds = new Set(place.data.photos.map((photo) => photo.id));
    const altIds = Object.keys(text.data.photoAlt);
    if (photoIds.size !== altIds.length || altIds.some((id) => !photoIds.has(id))) {
      throw new Error(`Photo descriptions do not match the photos in "${text.id}".`);
    }
    if (place.data.type === 'accommodation' && !text.data.bookingLinks?.length) {
      throw new Error(`Missing ${text.data.locale} booking links for accommodation "${place.id}".`);
    }

    const translationKey = `${text.data.locale}:${text.data.placeId}`;
    const slugKey = `${text.data.locale}:${text.data.slug}`;
    if (translations.has(translationKey)) {
      throw new Error(`Duplicate translation for "${translationKey}".`);
    }
    if (slugs.has(slugKey)) {
      throw new Error(`Duplicate place slug "${slugKey}".`);
    }
    translations.add(translationKey);
    slugs.add(slugKey);

    return { place, text, destination: destination.destination, destinationText: destination.text };
  });
  for (const entry of resolved) placeParents(entry, resolved);
  return resolved;
}
