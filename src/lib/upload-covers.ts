import evidence from '../../content/upload-cover-links.json';

export const uploadCoverByPublication = new Map(
  [...evidence.covers, ...evidence.noteCovers, ...evidence.githubCovers, ...evidence.steamCovers, ...evidence.youtubeCovers, ...evidence.appleMusicCovers, ...evidence.niconicoCovers, ...evidence.musicPageCovers].map(cover => [cover.publication, cover.imageUrl] as const),
);

export const projectPreviewPublications = new Set(evidence.githubCovers
  .filter(cover => 'kind' in cover && cover.kind === 'project-preview')
  .map(cover => cover.publication));

export const releaseCoverPublications = new Set([
  ...evidence.appleMusicCovers,
  ...evidence.musicPageCovers.filter(cover => cover.coverKind === 'release'),
].map(cover => cover.publication));

export const musicCoverSourceByPublication = new Map(
  [...evidence.musicPageCovers, ...evidence.youtubeCovers]
    .flatMap(cover => 'documentUrl' in cover && cover.documentUrl && cover.documentUrl !== cover.publication
      ? [[cover.publication, cover.documentUrl] as const]
      : []),
);
