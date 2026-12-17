type Group = {
  id: string;
  anchor?: string;
  title: string;
  description?: string;
  places: { placeId: string; anchor?: string }[];
};

export function guideContentPath(guide: { id: string; data: { locale: string } }) {
  const prefix = `${guide.data.locale}/`;
  if (!guide.id.startsWith(prefix) || guide.id.length === prefix.length) {
    throw new Error(`Guide "${guide.id}" must be in its ${guide.data.locale} locale folder.`);
  }
  return guide.id.slice(prefix.length);
}

export function guideMapScope(guide: { id: string; data: { locale: string } }) {
  return `collection-${guideContentPath(guide).replaceAll('/', '-')}`;
}

export function resolveGuideGroups<P extends { place: { id: string }; text: { data: { locale: string } } }>(
  guide: { data: { locale: string; groups?: Group[] } },
  places: P[],
) {
  const byId = new Map(places.filter(({ text }) => text.data.locale === guide.data.locale).map((entry) => [entry.place.id, entry]));
  const groupIds = new Set<string>();
  const placeIds = new Set<string>();
  const anchors = new Set<string>();
  return (guide.data.groups ?? []).map((group) => {
    if (groupIds.has(group.id)) throw new Error(`Duplicate collection group "${group.id}".`);
    groupIds.add(group.id);
    if (anchors.has(group.id)) throw new Error(`Duplicate collection anchor "${group.id}".`);
    anchors.add(group.id);
    if (group.anchor) {
      if (anchors.has(group.anchor)) throw new Error(`Duplicate collection anchor "${group.anchor}".`);
      anchors.add(group.anchor);
    }
    const entries = group.places.map(({ placeId, anchor }) => {
      const entry = byId.get(placeId);
      if (!entry) throw new Error(`Missing ${guide.data.locale} collection place "${placeId}".`);
      if (placeIds.has(placeId)) throw new Error(`Duplicate collection place "${placeId}".`);
      if (anchor && anchors.has(anchor)) throw new Error(`Duplicate collection anchor "${anchor}".`);
      placeIds.add(placeId);
      if (anchor) anchors.add(anchor);
      return entry;
    });
    return {
      ...group,
      entries,
      anchors: Object.fromEntries(group.places.flatMap(({ placeId, anchor }) => anchor ? [[placeId, anchor]] : [])),
    };
  });
}
