import evidence from '../../content/upload-cover-links.json';

export const uploadCoverByPublication = new Map(
  evidence.covers.map(cover => [cover.publication, cover.imageUrl] as const),
);
