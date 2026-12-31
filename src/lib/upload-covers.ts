import evidence from '../../content/upload-cover-links.json';
import displayReviews from '../../content/external-cover-reviews.json';
import type { Locale } from './i18n';
import { navigation } from './navigation';
import { portraitSources } from './family-portraits';

const registeredSourceCovers = new Map(
  [...evidence.covers, ...evidence.githubCovers, ...evidence.projectExternalPreviews].map(cover => [cover.publication, cover] as const),
);
const displayReviewsByTarget = new Map(displayReviews.map(review => [review.target, review]));
const unmodified = { zh: '原图未修改', en: 'Unmodified image', ja: '元画像・改変なし' };

export function reviewedExternalCover(target: string, publication: string, lang: Locale) {
  const review = displayReviewsByTarget.get(target);
  const cover = registeredSourceCovers.get(publication);
  if (review?.publication !== publication || cover?.sha256 !== review.imageSha256) return;
  return {
    src: cover.imageUrl,
    credit: `${review.credit} · ${review.license} · ${unmodified[lang]}`,
    source: review.termsUrl,
  };
}

const linkedSourcePreviews = evidence.linkedSourcePreviews.flatMap(link => {
  const cover = registeredSourceCovers.get(link.referencedPublication);
  if (!cover) return [];
  const sourceUrl = ('sourceUrl' in cover && cover.sourceUrl) || cover.publication;
  const linkUrl = ('linkUrl' in cover && cover.linkUrl) || cover.imageUrl;
  return [{ publication: link.publication, linkUrl, sourceUrl, role: link.relationRole }];
});

// Some artists permit links to the article, with the image kept on that page.
const articleFigureLinks = new Map([...portraitSources.values()].flatMap(gallery => gallery.images
  .filter(file => 'articleOnly' in file && file.articleOnly && file.publication !== file.post)
  .map(file => [file.post, file.publication] as const)));

// A later upload can illustrate a directory entry without filling the earlier upload's own cover slot.
export const alternateUploadPreviews = new Set(linkedSourcePreviews
  .filter(cover => cover.role === 'verified-creator-publication').map(cover => cover.publication));

export const uploadCoverByPublication = new Map(
  [...articleFigureLinks, ...[...evidence.covers, ...evidence.bilibiliFirstFrames, ...evidence.bilibiliPostImages, ...evidence.githubIssueImages, ...evidence.hatenaPostImages, ...evidence.noteCovers, ...evidence.githubCovers, ...evidence.projectExternalPreviews, ...evidence.steamCovers, ...evidence.youtubeCovers, ...evidence.appleMusicCovers, ...evidence.niconicoCovers, ...evidence.musicPageCovers, ...evidence.characterCovers, ...linkedSourcePreviews]
    .map(cover => [cover.publication, 'linkUrl' in cover ? cover.linkUrl : cover.imageUrl] as const)],
);

export const pendingUploadCovers = new Map(evidence.pending.map(row => [row.bvid, row]));

export const projectCoverSources = new Map<string, string>([
  ...evidence.projectExternalPreviews
    .filter(cover => cover.sourceUrl !== cover.publication)
    .map(cover => [cover.publication, cover.sourceUrl] as const),
  ...evidence.githubCovers.flatMap(cover => 'sourceUrl' in cover && cover.sourceUrl
    ? [[cover.publication, cover.sourceUrl] as const] : []),
  ...evidence.bilibiliPostImages.flatMap(cover => 'sourceUrl' in cover && cover.sourceUrl
    ? [[cover.publication, cover.sourceUrl] as const] : []),
  ...evidence.characterCovers.flatMap(cover => 'sourceUrl' in cover && cover.sourceUrl
    ? [[cover.publication, cover.sourceUrl] as const] : []),
  ...linkedSourcePreviews.map(cover => [cover.publication, cover.sourceUrl] as const),
]);

const projectPreviewLabels = {
  'publisher-article-image': 'articleImage',
  'publisher-release-cover': 'releaseCover',
  'line-store-cover': 'releaseCover',
  'langcore-source-artwork': 'sourceArtwork',
  'publisher-model-preview': 'projectPreview',
  'booth-model-listing-image': 'releaseCover',
  'model-card-example': 'generatedArt',
  'pixiv-publisher-preview': 'pixivPreviewFile',
  'archive-publication-image': 'archiveImage',
  'author-index-video-image': 'archiveImage',
  'weekly-editorial-image': 'archiveImage',
  'pinned-gallery-image': 'archiveImage',
  'direct-artwork-file': 'sourceArtwork',
  'pinned-persona-avatar': 'sourceArtwork',
  'creator-video-cover': 'creatorVideoCover',
  'collection-video-cover': 'collectionVideoCover',
  'bilibili-season-cover': 'seasonCover',
  'bilibili-demo': 'demoCover',
  'bilibili-toy-icon': 'projectIcon',
  'official-website': 'projectPreview',
  'itch-page': 'projectCover',
  'itch-artwork-preview': 'sourceArtwork',
  'github-readme-image': 'projectPreview',
  'github-release-image': 'coverFile',
  'creator-published-demo': 'projectPreview',
  'creator-article-cover': 'creatorArticleCover',
  'creator-published-opening-artwork': 'projectPreview',
  'host-published-idle-animation': 'projectPreview',
  'github-linked-theme-preview': 'projectPreview',
  'upstream-model-cover': 'upstreamModelCover',
  'indexed-archive-sticker': 'archiveImage',
  'pinned-project-artwork': 'sourceArtwork',
  'pinned-interactive-artwork': 'sourceArtwork',
  'x-official-post-image': 'postAttachment',
  'generated-project-artwork': 'generatedArt',
} as const;

const characterCoverLabels = {
  'project-sprite-sheet': 'spriteSheet',
  'creator-article-art': 'sourceArtwork',
  'creator-sketch': 'originalSketch',
  'pinned-artist-original': 'sourceArtwork',
  'linked-project-preview': 'projectPreview',
} as const;

type CoverLabel = (typeof projectPreviewLabels)[keyof typeof projectPreviewLabels] |
  (typeof characterCoverLabels)[keyof typeof characterCoverLabels] |
  'videoFirstFrame' | 'postAttachment' | 'releaseCover' | 'projectIcon' | 'characterSheet' | 'sourceArtwork' | 'linkedSourcePreview' | 'alternateUploadCover';

const linkedPreviewLabels = new Map<string, CoverLabel>([
  ['original-video', 'creatorVideoCover'],
  ['verified-creator-publication', 'alternateUploadCover'],
]);

const coverLabels = new Map<string, CoverLabel>([
  ...[...articleFigureLinks.keys()].map(publication => [publication, 'sourceArtwork'] as const),
  ...[...evidence.bilibiliPostImages, ...evidence.githubIssueImages, ...evidence.hatenaPostImages].map(cover => [cover.publication, 'postAttachment'] as const),
  ...evidence.noteCovers.filter(cover => 'kind' in cover && cover.kind === 'article-figure')
    .map(cover => [cover.publication, cover.publication.includes('#') ? 'characterSheet' : 'postAttachment'] as const),
  ...evidence.githubCovers.filter(cover => 'kind' in cover && cover.kind === 'project-preview')
    .map(cover => [cover.publication, 'projectPreview'] as const),
  ...evidence.githubCovers.filter(cover => 'kind' in cover && cover.kind === 'project-icon')
    .map(cover => [cover.publication, 'projectIcon'] as const),
  ...evidence.githubCovers.filter(cover => 'kind' in cover && cover.kind === 'character-sheet')
    .map(cover => [cover.publication, 'characterSheet'] as const),
  ...evidence.githubCovers.filter(cover => 'kind' in cover && cover.kind === 'source-artwork')
    .map(cover => [cover.publication, 'sourceArtwork'] as const),
  ...evidence.projectExternalPreviews.map(cover => [cover.publication, cover.sourceRole === 'historical-character-publication'
    ? 'archiveImage' : projectPreviewLabels[cover.sourceKind as keyof typeof projectPreviewLabels]] as const),
  ...evidence.characterCovers.map(cover => [cover.publication, characterCoverLabels[cover.kind as keyof typeof characterCoverLabels]] as const),
  ...[...evidence.appleMusicCovers, ...evidence.musicPageCovers.filter(cover => cover.coverKind === 'release')]
    .map(cover => [cover.publication, 'releaseCover'] as const),
  ...evidence.bilibiliFirstFrames.map(frame => [frame.publication, 'videoFirstFrame'] as const),
  ...linkedSourcePreviews.map(cover => [cover.publication, linkedPreviewLabels.get(cover.role) ?? 'linkedSourcePreview'] as const),
]);

export function uploadCoverLabelFor(publication: string, lang: Locale) {
  const label = coverLabels.get(publication);
  return label && navigation[lang][label];
}

export function characterCoverLinks(id: string, publication: string, lang: Locale) {
  const href = uploadCoverByPublication.get(publication);
  if (href && href !== articleFigureLinks.get(publication)) {
    return { href, source: projectCoverSources.get(publication), label: uploadCoverLabelFor(publication, lang) };
  }
  const gallery = portraitSources.get(id);
  if (!gallery || gallery.detail) return;
  const original = gallery.images.find(file => file.decision === 'link-only' && file.originalUse === 'link-only');
  if (!original) return;
  if ('articleOnly' in original && original.articleOnly) {
    return { href: original.publication, source: undefined, label: navigation[lang].sourceArtwork };
  }
  return {
    href: original.source,
    source: original.publication === original.source ? original.post : original.publication,
    label: navigation[lang].sourceArtwork,
  };
}

export const musicCoverSourceByPublication = new Map(
  [...evidence.musicPageCovers, ...evidence.youtubeCovers]
    .flatMap(cover => 'documentUrl' in cover && cover.documentUrl && cover.documentUrl !== cover.publication
      ? [[cover.publication, cover.documentUrl] as const]
      : []),
);
