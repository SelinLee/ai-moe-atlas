import { createHash } from 'node:crypto';
import { expressionKeywords } from './animavn';
import { albumKeywords } from './pixiv-index';
import { avatarCard } from './avatar-excerpts';
import { designByResource } from './artist-editions';
import emotes from '../../public/generated/doodle-emotes-v1/manifest.json';
import projectChannels from '../../content/project-video-channels.json';
import { characters, characterKeywords } from './data';
import { resources, promptKeywords, resourceAction, animationRanks, stickerEntries, rigEntries, rigFormats, comicEntries, categories, type Category } from './resources';
import { chibiCollection } from './chibi';
import { referenceCollection } from './references';
import doodles from '../../public/generated/rough-doodle-v1/manifest.json';
import { characterCoverLinks, projectCoverSources, reviewedExternalCover, uploadCoverByPublication, uploadCoverLabelFor } from './upload-covers';
import songs from '../../content/songs.json';
import categoryArtwork from '../../content/category-preview-artwork.json';
import douyinCovers from '../../content/douyin-work-covers.json';
import { canUse } from './usage';
import { path, repo } from './paths';
import { packDownload } from './pack-downloads';
import { navigation } from './navigation';
import { resourceText } from './resource-text';
import { isProjectDouyinWork } from './project-videos.mjs';
import { t, type Locale } from './i18n';
import { searchText } from './search-text';

type CardImage = { src: string; credit: string; source: string };

export type SearchResult = {
  title: string;
  by: string;
  categories: Category[];
  href: string;
  keywords: string;
  uploadCover?: string;
  uploadCoverLabel?: string;
  uploadCoverSource?: string;
  image?: CardImage;
  avatarDetail?: CardImage & { characterId: string };
  externalCover?: CardImage;
  mediaLabel?: string;
  coverType?: string;
  ranking?: { place: number; count: number; observedAt: string };
  sourceHref: string;
  // Older clients of the public JSON index use this secondary action.
  action: { label: string; href: string; download?: boolean };
};

const portraits = new Map(characters.filter(c => c.preview && canUse(c.id, 'featured')).map(c => [c.id, c]));
const projectImages = new Map(categoryArtwork.assets.map(a => [a.target, a]));
const videoCovers = new Map(douyinCovers.covers.map(cover => [cover.publication, cover.preview.path]));
const artworkById = new Map(categoryArtwork.assets.map(a => [a.id, a]));
const linkedPortraits = new Map<string, { id: string; reference: boolean; assetId?: string }>();
for (const link of categoryArtwork.linkedCovers) {
  if (link.character) linkedPortraits.set(link.target, { id: link.character, reference: Boolean(link.referenceEvidence) });
  const asset = link.asset && artworkById.get(link.asset);
  if (asset) projectImages.set(link.target, asset);
}
for (const link of categoryArtwork.matchedCovers) {
  if (link.character) linkedPortraits.set(link.target, { id: link.character, reference: true, assetId: link.assetId });
  const asset = link.asset && artworkById.get(link.asset);
  if (asset) projectImages.set(link.target, asset);
}

const sourceKey = (url: string) => url.replace(/\/$/, '');
const portraitsByPublication = new Map<string, Set<string>>();
for (const c of portraits.values()) {
  const publications = c.sourceStatus === 'creator-published' ? [c.source, c.originalPublication] : [c.source];
  for (const url of publications) {
    const key = sourceKey(url);
    const ids = portraitsByPublication.get(key) ?? new Set<string>();
    ids.add(c.id);
    portraitsByPublication.set(key, ids);
  }
}
function exactPortrait(url: string) {
  const ids = portraitsByPublication.get(sourceKey(url));
  return ids?.size === 1 ? ids.values().next().value : undefined;
}

function portrait(id: string | undefined, kind: string, lang: Locale, assetId?: string): SearchResult['image'] {
  const c = id ? portraits.get(id) : undefined;
  if (!c?.preview) return;
  return {
    src: path(assetId ? `collected/${c.id}/${assetId}/preview.webp` : c.preview),
    credit: `${kind} · ${c.attribution.map(a => a.name).join(' → ')}`,
    source: path(`${lang}/characters/${c.id}/`),
  };
}

export function resourceCover(resource: {id: string; url: string}, lang: Locale): SearchResult['image'] {
  const n = navigation[lang];
  const videoCover = videoCovers.get(resource.url);
  if (videoCover) return { src: path(videoCover), credit: `${n.projectCover} · ${douyinCovers.publisher}`, source: resource.url };
  const artwork = projectImages.get(resource.id);
  if (artwork) return {
    src: path(artwork.preview.path),
    credit: `${artwork.preview.kind === 'frame' ? n.spriteFrame : n.projectArt} · ${artwork.credit}`,
    source: artwork.terms,
  };
  const linked = linkedPortraits.get(resource.id);
  return linked ? portrait(linked.id, linked.reference ? n.sourceArtwork : n.productionArt, lang, linked.assetId) : portrait(exactPortrait(resource.url), n.artCredit, lang);
}

export function directoryIndex(lang: Locale) {
  const n = navigation[lang];
  const s = t(lang);
  const rs = resourceText[lang];
  const rows: SearchResult[] = characters.map(c => {
    const sourceHref = c.sourceStatus === 'creator-published' && c.originalPublication ? c.originalPublication : c.source;
    const cover = characterCoverLinks(c.id, sourceHref, lang);
    return {
      title: c.name[lang],
      by: c.author,
      categories: ['characters'],
      image: portrait(c.id, n.artCredit, lang),
      avatarDetail: avatarCard(c.id, c.source, lang),
      href: path(`${lang}/characters/${c.id}/`),
      keywords: characterKeywords(c),
      action: c.downloadable
        ? { label: n.pack, href: packDownload(c.id), download: true }
        : { label: s.viewSource, href: c.source },
      sourceHref,
      uploadCover: cover?.href,
      uploadCoverLabel: cover?.label,
      uploadCoverSource: cover?.source,
    };
  });
  for (const song of songs) {
    rows.push({
      title: song.title[lang],
      by: song.original.credit,
      categories: ['songs'],
      href: path(`${lang}/songs/#${song.id}`),
      keywords: [...Object.values(song.title), song.original.url, ...song.versions.map(v => v.id)].join(' '),
      // A song-group illustration may come from a different performance.
      image: song.image && sourceKey(song.image.source) === sourceKey(song.original.url) ? {
        src: path(song.image.path),
        credit: `${rs.songs[song.image.kind as 'productionArt' | 'characterReference']} · ${song.image.credit}`,
        source: song.image.source,
      } : undefined,
      action: {label:rs.songs.original, href:song.original.url},
      sourceHref: song.original.url,
    });
  }
  const series = [
    [chibiCollection, n.chibi, 'chibi', 'a3b0e05ddfb54d91961ee7f3c8ad57578a5332e1'],
    [referenceCollection, n.v5, 'references', 'b9611ab416f0d38aa0d42937aa22fe176aaa2b20'],
    [doodles, n.doodle, 'doodle', '39101acd3ae252359e75d0ad25dc653682a220af'],
  ] as const;
  for (const [collection, label, route, revision] of series) {
    for (const sheet of collection.assets) {
      const canShowSheet = sheet.rights.status === 'upstream-sharealike-statement' && sheet.rights.license === 'CC-BY-NC-SA-4.0';
      const credit = sheet.attribution.map(a => a.name).join(' → ');
      const href = route === 'doodle' ? `${repo}/blob/889e2cc17f5f3da3a064c3dfe627a55c68ac1b05/docs/DOODLE.${lang}.md` : path(`${lang}/${route}/#${sheet.id}`);
      rows.push({
        title: `${sheet.name[lang]} · ${label}`,
        by: 'SelinLee',
        categories: ['references'],
        keywords: ['SelinLee ai-moe-atlas', sheet.id, sheet.characterId, ...Object.values(sheet.name)].join(' '),
        href,
        image: canShowSheet ? {
          src: path(sheet.preview.path),
          credit: `${n.generatedArt} · ${credit}`,
          source: href,
        } : undefined,
        action: {label:n.viewImage, href:path(sheet.original.path)},
        sourceHref: `${repo}/blob/${revision}/public/${sheet.original.path}`,
      });
    }
  }
  for (const character of emotes.characters) {
    const credit = character.attribution.map(a => a.name).join(' → ');
    const href = path(`${lang}/emotes/#${character.id}`);
    const title = `${character.name[lang]} · ${rs.emoteSet}`;
    rows.push({
      title, by: [emotes.creator, credit].filter(Boolean).join(' · '),
      categories: ['references'], href, sourceHref: href,
      keywords: ['ai-moe-atlas', rs.emotes, character.id, ...Object.values(character.name),
        ...character.emotes.flatMap(emote => [emote.id, ...Object.values(emote.name)])].join(' '),
      mediaLabel: rs.emoteCount(character.emotes.length),
      image: character.rights.license === 'CC-BY-NC-SA-4.0' ? {
        src: path(`generated/doodle-emotes-v1/wechat/${character.id}/banner-750x400.jpg`),
        credit: `${n.generatedArt} · ${credit}`, source: href,
      } : undefined,
      action: {label:title, href},
    });
  }
  for (const channel of projectChannels) {
    rows.push({
      title: channel.title[lang],
      by: 'SelinLee · ai-moe-atlas',
      categories: ['references'],
      href: channel.url,
      keywords: [...Object.values(channel.title), channel.url].join(' '),
      action: {label:rs.visit, href:channel.url},
      sourceHref: channel.url,
    });
  }
  for (const r of resources) {
    const image = resourceCover(r, lang);
    const avatarDetail = !image ? avatarCard(r.id, r.url, lang) : undefined;
    const edition = designByResource.get(r.id)?.edition;
    const sticker = stickerEntries.get(r.id);
    const rig = rigEntries.get(r.id);
    const comic = comicEntries.get(r.id);
    const groups: Category[] = [];
    if (sticker) groups.push('stickers');
    if (rig) groups.push('rigs');
    if (comic) groups.push('comics');
    groups.push(r.category);
    if (isProjectDouyinWork(r)) groups.push('references');
    let mediaLabel;
    if (comic) mediaLabel = [comic.sequence && rs.comicSequence(comic.sequence), comic.episode && rs.comicEpisode(comic.episode)].filter(Boolean).join(' · ') || undefined;
    else if (rig) mediaLabel = rigFormats[rig.format as keyof typeof rigFormats];
    else if (r.category === 'animation' && r.subtype) {
      const seconds = r.durationSeconds;
      const duration = seconds ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : '';
      mediaLabel = [rs.types[r.subtype as keyof typeof rs.types], duration].filter(Boolean).join(' · ');
    }
    rows.push({
      title: r.title[lang],
      by: r.publisher,
      categories: groups,
      href: path(`${lang}/resources/?category=${groups[0]}#${r.id}`),
      keywords: [
        ...Object.values(r.title), r.sourceTitle, r.bvid, r.awemeId && '抖音 Douyin', r.id, r.summary[lang], promptKeywords(r), rig?.format, albumKeywords.get(r.id), expressionKeywords.get(r.id),
        ...(edition?.files.flatMap(f => Object.values(f.label)) ?? []),
        comic?.series, comic?.episode && rs.comicEpisode(comic.episode), comic?.sequence && rs.comicSequence(comic.sequence), ...(sticker?.characters ?? []),
        ...(sticker?.tags ?? []).map(tag => rs.stickerTags[tag as keyof typeof rs.stickerTags]),
      ].filter(Boolean).join(' '),
      image,
      avatarDetail,
      externalCover: image || avatarDetail ? undefined : reviewedExternalCover(r.id, r.url, lang),
      mediaLabel,
      coverType: r.subtype,
      ranking: r.likes && animationRanks.has(r.id) ? {
        place: animationRanks.get(r.id)!, count: r.likes.count, observedAt: r.likes.observedAt,
      } : undefined,
      action: {label:resourceAction(r, lang), href:r.url},
      sourceHref: r.url,
    });
  }
  for (const row of rows) {
    row.uploadCover ??= uploadCoverByPublication.get(row.sourceHref);
    row.uploadCoverLabel ??= uploadCoverLabelFor(row.sourceHref, lang);
    row.uploadCoverSource ??= projectCoverSources.get(row.sourceHref);
    const labels = row.categories.map(c => rs.category[c].title);
    row.keywords = searchText([row.title, row.by, row.image?.credit ?? row.avatarDetail?.credit ?? row.externalCover?.credit, row.sourceHref, row.keywords, ...labels].join(' '));
  }
  const comicOrder = (row: SearchResult) => comicEntries.get(row.href.split('#').at(-1) ?? '')?.order ?? Number.MAX_SAFE_INTEGER;
  rows.sort((a, b) => categories.indexOf(a.categories[0]) - categories.indexOf(b.categories[0])
    || (a.categories[0] === 'comics' && b.categories[0] === 'comics'
      ? comicOrder(a) - comicOrder(b) : Number(Boolean(b.image || b.avatarDetail || b.externalCover)) - Number(Boolean(a.image || a.avatarDetail || a.externalCover))));
  // Show one illustrated entry from each available category when browsing everything.
  const highlights = new Set(categories.filter(c => c !== 'comics').map(c => rows.find(row => row.categories[0] === c && row.image)).filter(row => row !== undefined));
  return [...highlights, ...rows.filter(row => !highlights.has(row))];
}

export { directoryPageSize } from './directory-pagination.mjs';
export function directoryRevision(rows: SearchResult[]) {
  return createHash('sha256').update(JSON.stringify(rows)).digest('hex').slice(0, 16);
}

export function directoryIndexURL(lang: Locale, rows: SearchResult[]) {
  return path(`${lang}/collection/index.json?v=${directoryRevision(rows)}`);
}
