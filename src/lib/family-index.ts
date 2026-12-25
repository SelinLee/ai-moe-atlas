import { baselines } from './baselines';
import { characters } from './data';
import { creatorGalleries } from './creator-galleries';
import { searchText } from './search-text';
import { canUse } from './usage';

// Use structured, reviewed assets only. A design sheet, a front/back pair
// or a mention of a turnaround in a description is not a three-view file.
export const families = baselines.map(baseline => {
  const { entity } = baseline;
  const members = characters.filter(c => c.entity === entity.id);
  const packs = members.filter(c => c.downloadable && c.preview && canUse(c.id, 'featured'));
  const local = packs.flatMap(c => c.assets
    .filter(asset => /(?:^|-)turnaround$/.test(asset.id))
    .map(asset => ({ character: c, id: asset.id, label: asset.label })));
  const external = members.flatMap(c => {
    // A pack takes priority for the same character. Other versions of the
    // family (e.g. ReiYuki's Gemini) retain their own creator and terms.
    if (local.some(item => item.character.id === c.id)) return [];
    const pages: { kind: string; page: number; variant: 'fantasy' | 'tech' }[] = creatorGalleries.get(c.id)?.pages ?? [];
    return pages
      .filter(item => item.kind === 'views')
      .map(item => ({ character: c, page: item.page, variant: item.variant }));
  });
  const keywords = [
    entity.id, entity.name, entity.provider,
    ...members.flatMap(c => [c.id, ...Object.values(c.name), c.author, ...c.attribution.map(a => a.name)]),
  ];
  return {
    ...baseline, members, local, external, keywords: searchText([...new Set(keywords)].join(' ')),
    originalCount: packs.reduce((n, c) => n + c.assets.length, 0),
  };
});
