import evidence from '../../content/upload-cover-links.json';

export const uploadCoverByPublication = new Map(
  [...evidence.covers, ...evidence.noteCovers, ...evidence.githubCovers, ...evidence.steamCovers, ...evidence.youtubeCovers].map(cover => [cover.publication, cover.imageUrl] as const),
);
