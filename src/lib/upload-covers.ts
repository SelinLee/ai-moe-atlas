import evidence from '../../content/upload-cover-links.json';
import type { Locale } from './i18n';
import { navigation } from './navigation';

export const uploadCoverByPublication = new Map(
  [...evidence.covers, ...evidence.bilibiliPostImages, ...evidence.noteCovers, ...evidence.githubCovers, ...evidence.projectExternalPreviews, ...evidence.steamCovers, ...evidence.youtubeCovers, ...evidence.appleMusicCovers, ...evidence.niconicoCovers, ...evidence.musicPageCovers].map(cover => [cover.publication, cover.imageUrl] as const),
);

export const projectCoverSources = new Map(evidence.projectExternalPreviews.map(cover => [cover.publication, cover.sourceUrl] as const));

const coverLabels = new Map<string, 'postAttachment' | 'projectPreview' | 'demoCover' | 'releaseCover'>([
  ...evidence.bilibiliPostImages.map(cover => [cover.publication, 'postAttachment'] as const),
  ...evidence.noteCovers.filter(cover => 'kind' in cover && cover.kind === 'article-figure')
    .map(cover => [cover.publication, 'postAttachment'] as const),
  ...evidence.githubCovers.filter(cover => 'kind' in cover && cover.kind === 'project-preview')
    .map(cover => [cover.publication, 'projectPreview'] as const),
  ...evidence.projectExternalPreviews.map(cover => [cover.publication, cover.sourceKind === 'bilibili-demo' ? 'demoCover' : 'projectPreview'] as const),
  ...[...evidence.appleMusicCovers, ...evidence.musicPageCovers.filter(cover => cover.coverKind === 'release')]
    .map(cover => [cover.publication, 'releaseCover'] as const),
]);

export function uploadCoverLabelFor(publication: string, lang: Locale) {
  const label = coverLabels.get(publication);
  return label && navigation[lang][label];
}

export const musicCoverSourceByPublication = new Map(
  [...evidence.musicPageCovers, ...evidence.youtubeCovers]
    .flatMap(cover => 'documentUrl' in cover && cover.documentUrl && cover.documentUrl !== cover.publication
      ? [[cover.publication, cover.documentUrl] as const]
      : []),
);
