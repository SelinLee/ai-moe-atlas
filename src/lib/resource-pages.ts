import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import registry from '../../content/resources.json';
import { latestLikeFailures, readLikeArchive } from '../../scripts/lib/like-archive.mjs';
import { readInteractiveStars, readPendingAnimationCandidates } from '../../scripts/lib/resources.mjs';
import { pagesPackRevision } from './pack-downloads';
import { locales } from './i18n';
import { resourceText } from './resource-text';
import { searchText } from './search-text';
import { quickTerms } from './quick-results.mjs';
import { resourceNames } from './resource-search.mjs';
import { characters, entities } from './data';
import {
  animations, byPublicationDate, byPublicationTime, comicEntries, promptKeywords, resources, rigEntries,
  rigFormats, sourceAnchorAliases, stickerEntries, type Resource,
} from './resources';

// Each page is a standalone, readable HTML document. The interactive view reuses
// the same articles, without shipping their markup or the full-text index up front.
export const pageSize = 24;
export const lookupNames = resourceNames(quickTerms(entities, characters), resources);
export const pageCount = Math.ceil(resources.length / pageSize);
export const pageRoute = (page: number) => page === 1 ? 'resources/' : `resources/pages/${page}/`;

const root = pathToFileURL(process.cwd() + '/');
const recentOrder = new Map([...animations].sort(byPublicationTime).map((r, i) => [r.id, i]));
async function readEvidence() {
  const [archives, starRecords, pending] = await Promise.all([
    readLikeArchive(root), readInteractiveStars(registry, root), readPendingAnimationCandidates(registry, root),
  ]);
  const archiveByPath = new Map(archives.map(a => [a.path, a]));
  const stars: {id: string; stars: number; observedAt: string; sourceUrl: string}[] = starRecords;
  const interactiveRanks = new Map(stars.map((record, i) => [record.id, { ...record, rank: i + 1 }]));
  const refreshFailures = latestLikeFailures(archives);
  // Store common views together. Keep publication order independent of physical
  // pages, since a sticker, comic or rig can also belong to another category.
  const others = resources.filter(r => r.category !== 'animation').sort(byPublicationDate);
  const positions = new Map(others.map((r, i) => [r.id, animations.length + i]));
  const group = (r: Resource) => r.category === 'interactive' ? 0 : r.category === 'personas' ? 1
    : comicEntries.has(r.id) ? 2 : stickerEntries.has(r.id) ? 3 : rigEntries.has(r.id) ? 4 : 5;
  const bySection = (r: Resource) => interactiveRanks.get(r.id)?.rank ?? comicEntries.get(r.id)?.order ?? Number.MAX_SAFE_INTEGER;
  const ordered = [...animations, ...others.sort((a, b) => group(a) - group(b) || bySection(a) - bySection(b))];
  const rows = ordered.map(({ id, category, subtype }) => ({
    id, category, subtype, position: positions.get(id), recent: recentOrder.get(id), star: interactiveRanks.get(id)?.rank,
    sticker: stickerEntries.has(id) || undefined, rig: rigEntries.get(id)?.format,
    comic: comicEntries.get(id)?.order,
    aliases: sourceAnchorAliases.get(id)?.length ? sourceAnchorAliases.get(id) : undefined,
  }));
  const keywords = ordered.map(resourceKeywords);
  const revision = pagesPackRevision || createHash('sha256')
    .update(JSON.stringify([rows, ordered, keywords, stars, archives.map(a => a.sha256)]))
    .digest('hex').slice(0, 16);
  return { archives, archiveByPath, interactiveRanks, refreshFailures, pending, rows, ordered, keywords, revision };
}

// Hundreds of static pages share one verified archive read per build.
let evidence: ReturnType<typeof readEvidence> | undefined;
export const resourceEvidence = () => evidence ??= readEvidence();
export type ResourceRow = Awaited<ReturnType<typeof resourceEvidence>>['rows'][number];

export function resourceKeywords(r: Resource) {
  const sticker = stickerEntries.get(r.id);
  const rig = rigEntries.get(r.id);
  const comic = comicEntries.get(r.id);
  const { episode, sequence } = comic ?? {};
  const terms = [
    ...Object.values(r.title), r.sourceTitle, r.publisher, r.bvid, r.awemeId, r.id, r.url,
    ...Object.values(r.summary), promptKeywords(r), ...(sticker?.characters ?? []), comic?.series,
    rig && rigFormats[rig.format as keyof typeof rigFormats],
    ...locales.flatMap(lang => {
      const s = resourceText[lang];
      return [
        r.subtype && s.types[r.subtype as keyof typeof s.types],
        ...(sticker?.tags.map(tag => s.stickerTags[tag as keyof typeof s.stickerTags]) ?? []),
        episode && s.comicEpisode(episode), sequence && s.comicSequence(sequence),
      ];
    }),
    ...r.relations.map(link => link.title),
  ];
  return searchText([...new Set(terms.filter(Boolean))].join(' '));
}
