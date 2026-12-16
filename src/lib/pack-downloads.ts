import { path, repo } from './paths';

export const pagesPackRevision = import.meta.env.PUBLIC_ATLAS_PAGES_PACK_REVISION;
const repositoryPath = new URL(repo).pathname;

export function packDownload(id: string) {
  const file = `packs/${id}.zip`;
  return pagesPackRevision
    ? `https://raw.githubusercontent.com${repositoryPath}/${pagesPackRevision}/public/${file}`
    : path(file);
}
