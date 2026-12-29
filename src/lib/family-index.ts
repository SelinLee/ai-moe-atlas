import { byFamily } from './artwork-revisions';
import { artworkKind } from './artwork-kind.mjs';
import { baselines } from './baselines';
import { characters, characterIdentity } from './data';
import { creatorGalleries } from './creator-galleries';
import { designEditions } from './artist-editions';
import { originalReviews } from './creator-originals';
import { portraitSources } from './family-portraits';
import { searchText } from './search-text';
import { canUse } from './usage';

// Use structured, reviewed assets only. A design sheet, a front/back pair
// or a mention of a turnaround in a description is not a three-view file.
export const families = baselines.map(baseline => {
  const { entity } = baseline;
  const members = characters.filter(c => c.entity === entity.id);
  const packs = members.filter(c => c.downloadable && c.preview && canUse(c.id, 'featured'));
  const local = packs.flatMap(c => c.assets
    .filter(asset => artworkKind(asset.id) === 'turnaround')
    .map(asset => ({ character: c, id: asset.id, label: asset.label })));
  const external = members.flatMap(c => {
    // A pack takes priority for the same character. Other versions of the
    // family (e.g. ReiYuki's Gemini) retain their own creator and terms.
    if (local.some(item => item.character.id === c.id)) return [];
    const pages: { kind: string; page: number; variant: string | null }[] =
      designEditions.get(c.id)?.files ?? creatorGalleries.get(c.id)?.pages ?? portraitSources.get(c.id)?.images ?? [];
    return pages
      .flatMap(item => {
        if (item.kind !== 'views') return [];
        const { variant, page } = item;
        if (variant !== 'fantasy' && variant !== 'tech' && variant !== 'leonis' && variant !== 'hoodie' && variant !== 'mbti' && variant !== 'namazu')
          throw new Error('Missing turnaround variant for ' + c.id);
        return [{character:c, page, variant} as const];
      });
  });
  const sourceGroups = members.flatMap(c => {
    const group = portraitSources.get(c.id);
    return group ? [group] : [];
  });
  const revision = byFamily.get(entity.id);
  const linkedCount = members.reduce((n, c) => n + (portraitSources.get(c.id)?.images.length ??
    originalReviews.get(c.id)?.count ?? designEditions.get(c.id)?.files.length ??
    creatorGalleries.get(c.id)?.pages.length ?? 0), 0);
  const identities = members.map(c => ({
    character: c,
    reviewed: baseline.state === 'candidate' ? portraitSources.get(c.id) : undefined,
    words: searchText(characterIdentity(c) +
      (revision?.characterId === c.id ? ' ' + revision.terms.join(' ') : '')),
  }));
  const keywords = searchText([entity.id, entity.name, entity.provider,
    identities.length === 1 ? identities[0].words : ''].join(' '));
  return {
    ...baseline, members: identities, local, external, keywords, revision, linkedCount, sourceGroups,
    originalCount: packs.reduce((n, c) => n + c.assets.length, 0),
  };
});
