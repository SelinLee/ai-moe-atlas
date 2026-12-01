import evidence from '../../content/upload-cover-links.json';

export const uploadCoverByPublication = new Map(
  [...evidence.covers, ...evidence.noteCovers, ...evidence.githubCovers, ...evidence.steamCovers, ...evidence.youtubeCovers, ...evidence.appleMusicCovers, ...evidence.niconicoCovers].map(cover => [cover.publication, cover.imageUrl] as const),
);

export const releaseCoverPublications = new Set(evidence.appleMusicCovers.map(cover => cover.publication));
